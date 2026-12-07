"use server";
// Ações de Boletos que gravam no banco. Cada uma confere o login de novo no servidor;
// as regras de acesso do banco garantem que só se altera boleto da própria loja.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { acrescentarBoletoNaPlanilha, marcarPagoNaPlanilha } from "@/lib/planilhas/espelhar";
import { ehCategoria, ehMercadoria, mesCurto, NAO_PREVISTO } from "@/lib/categorias";
import { itensDoPdf } from "@/lib/pdf";
import { conciliarDda, lerDda, type BoletoSite, type Conciliacao, type TituloDda } from "@/lib/dda";

export type Resultado = { ok: boolean; erro?: string; aviso?: string };

const FORMAS = ["Boleto", "Pix", "Sangria", "Dinheiro"];

export async function lancarBoleto(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };

  const fornecedor = String(form.get("fornecedor") ?? "").trim();
  const documento = String(form.get("documento") ?? "").trim();
  const vencimento = String(form.get("vencimento") ?? "");
  const valor = lerValor(String(form.get("valor") ?? ""));
  const forma = String(form.get("forma") ?? "Boleto");
  // Pagamento não previsto: já foi pago na data informada e fica marcado para os relatórios separarem do programado
  const naoPrevisto = form.get("nao_previsto") === "1";
  const obsDigitada = String(form.get("observacao") ?? "").trim();
  const observacao = naoPrevisto ? [NAO_PREVISTO, obsDigitada].filter(Boolean).join(" · ") : obsDigitada;
  const categoria = String(form.get("categoria") ?? "Mercadoria");
  const conta = String(form.get("conta") ?? "").trim();
  const competencia = String(form.get("competencia") ?? "");
  const arquivo = form.get("anexo");

  if (!fornecedor) return { ok: false, erro: "Informe o fornecedor." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return { ok: false, erro: "Informe a data de vencimento." };
  if (!(valor > 0)) return { ok: false, erro: "Informe um valor maior que zero, por exemplo 1.234,56." };
  if (!FORMAS.includes(forma)) return { ok: false, erro: "Forma de pagamento inválida." };
  if (!ehCategoria(categoria)) return { ok: false, erro: "Escolha a categoria." };
  if (competencia && !/^\d{4}-\d{2}$/.test(competencia)) return { ok: false, erro: "Mês de consumo inválido." };
  const mercadoria = ehMercadoria(categoria);

  const supabase = await supabaseServidor();
  const base = { loja_id: sessao.loja.id, fornecedor, documento: documento || null, vencimento, valor, forma, observacao: observacao || null, ...(naoPrevisto ? { pago: true, pago_em: vencimento } : {}) };
  const extra = { categoria, conta: mercadoria ? null : conta || null, competencia: !mercadoria && competencia ? competencia + "-01" : null };
  const { data, error } = await supabase.from("boletos").insert({ ...base, ...extra }).select("id").single();
  if (error) return { ok: false, erro: /categoria|conta|competencia/.test(error.message) ? "Falta rodar a etapa 14 do banco de dados no Supabase." : "Não foi possível salvar: " + error.message };
  const avisos: string[] = [];
  // Por enquanto, a planilha de Compras continua sendo atualizada junto (BASE DE NOTAS) — só para mercadoria.
  if (mercadoria) {
    const a = await acrescentarBoletoNaPlanilha(sessao.loja.id, { fornecedor, documento: documento || null, valor, vencimento, forma, observacao, hoje: hojeISO() });
    if (a) avisos.push(a);
    if (naoPrevisto) {
      const p = await marcarPagoNaPlanilha(sessao.loja.id, { fornecedor, documento: documento || null, valor, vencimento }, true);
      if (p) avisos.push(p);
    }
  }
  if (arquivo instanceof File && arquivo.size > 0) {
    const r = await guardarAnexo(sessao.loja.id, sessao.email, data.id, "fatura", arquivo, descricaoDe({ fornecedor, conta, competencia, vencimento }));
    if (!r.ok) avisos.push("o arquivo não foi anexado: " + r.erro);
  }
  revalidatePath("/boletos");
  if (naoPrevisto) revalidatePath("/");
  return { ok: true, aviso: avisos.join("; ") || undefined };
}

export async function marcarPago(id: string, pago: boolean): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("boletos")
    .update({ pago, pago_em: pago ? hojeISO() : null })
    .eq("id", id)
    .eq("loja_id", sessao.loja.id)
    .select("fornecedor, documento, valor, vencimento");
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Boleto não encontrado." };
  const b = data[0];
  // Por enquanto, o PAGO? da planilha de Compras (BASE DE NOTAS) acompanha o site
  const aviso = await marcarPagoNaPlanilha(sessao.loja.id, { fornecedor: String(b.fornecedor), documento: b.documento ? String(b.documento) : null, valor: Number(b.valor), vencimento: String(b.vencimento) }, pago);
  revalidatePath("/boletos");
  revalidatePath("/");
  return { ok: true, aviso: aviso || undefined };
}

/** Marca (ou desmarca) vários boletos de uma vez — a seleção por caixinha da lista. */
export async function marcarPagoVarios(ids: string[], pago: boolean): Promise<Resultado & { feitos?: number }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const lista = [...new Set(ids.filter((x) => typeof x === "string" && x))].slice(0, 500);
  if (!lista.length) return { ok: false, erro: "Selecione pelo menos um boleto." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("boletos")
    .update({ pago, pago_em: pago ? hojeISO() : null })
    .in("id", lista)
    .eq("loja_id", sessao.loja.id)
    .select("fornecedor, documento, valor, vencimento");
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Nenhum boleto encontrado." };
  // A planilha de Compras (PAGO? da BASE DE NOTAS) acompanha, um por um, como no botão de cada boleto
  const avisos = new Set<string>();
  for (const b of data) {
    const a = await marcarPagoNaPlanilha(sessao.loja.id, { fornecedor: String(b.fornecedor), documento: b.documento ? String(b.documento) : null, valor: Number(b.valor), vencimento: String(b.vencimento) }, pago);
    if (a) avisos.add(a);
  }
  revalidatePath("/boletos");
  revalidatePath("/");
  return { ok: true, feitos: data.length, aviso: [...avisos].join("; ") || undefined };
}

// ───────────────────────── DDA ─────────────────────────
/** Marca (ou desmarca) que os boletos foram achados na lista do DDA do banco. Só no site: a planilha não muda. */
export async function marcarDda(ids: string[], achado: boolean): Promise<Resultado & { feitos?: number }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const lista = [...new Set(ids.filter((x) => typeof x === "string" && x))].slice(0, 500);
  if (!lista.length) return { ok: false, erro: "Selecione pelo menos um boleto." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("boletos")
    .update({ dda_em: achado ? hojeISO() : null })
    .in("id", lista)
    .eq("loja_id", sessao.loja.id)
    .select("id");
  if (error) return { ok: false, erro: /dda_em/.test(error.message) ? "Falta rodar a etapa 18 do banco de dados no Supabase (arquivo 0018_dda.sql)." : "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Nenhum boleto encontrado." };
  revalidatePath("/boletos");
  return { ok: true, feitos: data.length };
}

export type ResultadoDda = Resultado & { leitura?: { emitidoEm: string; qtd: number; total: number }; c?: Conciliacao; marcados?: number };

/** Lê o PDF "Boletos Recebidos (DDA)" do Itaú, concilia com os boletos do site e marca "Consta no DDA" nos que bateram. */
export async function importarDda(_antes: ResultadoDda | null, form: FormData): Promise<ResultadoDda> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const arq = form.get("pdf");
  if (!(arq instanceof File) || !arq.size) return { ok: false, erro: "Escolha o PDF do DDA." };
  if (arq.size > 5 * 1024 * 1024) return { ok: false, erro: "O PDF passa de 5 MB." };
  let leitura;
  try { leitura = lerDda(await itensDoPdf(new Uint8Array(await arq.arrayBuffer()))); }
  catch { return { ok: false, erro: "Não foi possível abrir este arquivo. Confira se é o PDF gerado pelo app do Itaú." }; }
  if (!leitura.titulos.length) return { ok: false, erro: "Não encontrei boletos neste PDF. Use a consulta \"Boletos Recebidos (DDA)\" do Itaú, salva em PDF." };
  const datas = leitura.titulos.map((t) => t.vencimento).sort();
  const supabase = await supabaseServidor();
  const consulta = (col: string) => supabase.from("boletos").select(col).eq("loja_id", sessao.loja!.id)
    .gte("vencimento", somarDias(datas[0], -40)).lte("vencimento", somarDias(datas[datas.length - 1], 40));
  const COL = "id, fornecedor, documento, valor, vencimento, pago, forma";
  let { data, error } = await consulta(COL + ", dda_em");
  const semColuna = !!error && /dda_em/.test(error.message);
  if (semColuna) ({ data, error } = await consulta(COL));
  if (error) return { ok: false, erro: "Não foi possível ler os boletos: " + error.message };
  type L = { id: string; fornecedor: string; documento: string | null; valor: number; vencimento: string; pago: boolean; forma: string; dda_em?: string | null };
  const boletos: BoletoSite[] = ((data ?? []) as unknown as L[]).map((b) => ({ id: b.id, fornecedor: b.fornecedor, documento: b.documento ?? "", valor: Number(b.valor), vencimento: b.vencimento, pago: b.pago, forma: b.forma, dda: !!b.dda_em }));
  const c = conciliarDda(leitura.titulos, boletos);
  const marcar = c.conciliados.filter((p) => !p.b.dda).map((p) => p.b.id);
  let aviso: string | undefined;
  if (marcar.length) {
    if (semColuna) aviso = "falta rodar a etapa 18 do banco de dados no Supabase para guardar a conciliação";
    else {
      const { error: e2 } = await supabase.from("boletos").update({ dda_em: hojeISO() }).in("id", marcar).eq("loja_id", sessao.loja.id);
      if (e2) aviso = "a conciliação não foi guardada: " + e2.message;
    }
  }
  revalidatePath("/boletos");
  return { ok: true, aviso, c, marcados: aviso ? 0 : marcar.length, leitura: { emitidoEm: leitura.emitidoEm, qtd: leitura.titulos.length, total: leitura.titulos.reduce((s, t) => s + t.valor, 0) } };
}

/** Lança no site um boleto que estava no DDA e não tinha sido lançado (já fica como "Consta no DDA"). */
export async function lancarDoDda(t: TituloDda, categoria: string, conta: string): Promise<Resultado> {
  if (!t || typeof t.beneficiario !== "string" || !(Number(t.valor) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.vencimento))) return { ok: false, erro: "Boleto do DDA inválido." };
  const f = new FormData();
  f.set("fornecedor", t.beneficiario.slice(0, 120));
  f.set("documento", String(t.documento ?? "").slice(0, 60));
  f.set("vencimento", t.vencimento);
  f.set("valor", Number(t.valor).toFixed(2).replace(".", ","));
  f.set("forma", "Boleto");
  f.set("categoria", categoria);
  f.set("conta", conta);
  f.set("observacao", ["Lançado pelo DDA", "CNPJ " + String(t.cnpj ?? ""), t.proposta ? "boleto de proposta" : ""].filter(Boolean).join(" · "));
  const r = await lancarBoleto(null, f);
  if (!r.ok) return r;
  const sessao = await lojaAtual();
  const supabase = await supabaseServidor();
  await supabase.from("boletos").update({ dda_em: hojeISO() }).eq("loja_id", sessao!.loja!.id).eq("fornecedor", t.beneficiario.slice(0, 120))
    .eq("valor", Number(t.valor)).eq("vencimento", t.vencimento).is("dda_em", null);
  return r;
}

// ───────────────────────── Categoria ─────────────────────────
/** Muda a categoria/conta/mês de consumo de um boleto que já existe (ex.: a Enel que veio da planilha). */
export async function classificarBoleto(id: string, categoria: string, conta: string, competencia: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!ehCategoria(categoria)) return { ok: false, erro: "Escolha a categoria." };
  if (competencia && !/^\d{4}-\d{2}$/.test(competencia)) return { ok: false, erro: "Mês de consumo inválido." };
  const mercadoria = ehMercadoria(categoria);
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("boletos")
    .update({ categoria, conta: mercadoria ? null : conta.trim() || null, competencia: !mercadoria && competencia ? competencia + "-01" : null })
    .eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: /categoria|conta|competencia/.test(error.message) ? "Falta rodar a etapa 14 do banco de dados no Supabase." : "Não foi possível salvar: " + error.message };
  revalidatePath("/boletos");
  return { ok: true };
}

// ───────────────────────── Anexos ─────────────────────────
const TIPOS_ARQ = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const TIPOS_ANEXO = ["fatura", "comprovante", "outro"];
export type Anexo = { id: string; tipo: string; nome: string; url: string; criadoEm: string; tamanho: number };

const descricaoDe = (b: { fornecedor: string; conta?: string | null; competencia?: string | null; vencimento: string }) =>
  [b.fornecedor, b.conta, b.competencia ? mesCurto(b.competencia.slice(0, 7)) : "venc. " + b.vencimento.split("-").reverse().join("/")].filter(Boolean).join(" · ");

const erroAnexo = (m: string) => /anexos|bucket|not found/i.test(m) ? "Falta rodar a etapa 14 do banco de dados no Supabase." : m;

async function guardarAnexo(lojaId: string, por: string | null | undefined, boletoId: string, tipo: string, f: File, descricao: string): Promise<{ ok: boolean; erro?: string }> {
  if (!TIPOS_ARQ.includes(f.type)) return { ok: false, erro: "só foto (JPG, PNG) ou PDF" };
  if (f.size > 4 * 1024 * 1024) return { ok: false, erro: "arquivo maior que 4 MB" };
  const supabase = await supabaseServidor();
  const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
  const nome = (f.name || "arquivo").replace(/\.[^.]+$/, "").normalize("NFD").replace(/[^\w-]+/g, "_").slice(0, 60) || "arquivo";
  const caminho = `${lojaId}/${hojeISO().slice(0, 7)}/${crypto.randomUUID()}-${nome}.${ext}`;
  const { error: e1 } = await supabase.storage.from("anexos").upload(caminho, new Uint8Array(await f.arrayBuffer()), { contentType: f.type });
  if (e1) return { ok: false, erro: erroAnexo(e1.message) };
  const { error: e2 } = await supabase.from("anexos").insert({
    loja_id: lojaId, boleto_id: boletoId, tipo, descricao, caminho, nome: f.name || nome + "." + ext, tamanho: f.size, por: por ?? null,
  });
  if (e2) {
    await supabase.storage.from("anexos").remove([caminho]);
    return { ok: false, erro: erroAnexo(e2.message) };
  }
  return { ok: true };
}

/** Anexa um arquivo (foto ou PDF) a um boleto. */
export async function enviarAnexo(form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const boletoId = String(form.get("boleto") ?? "");
  const tipo = String(form.get("tipo") ?? "fatura");
  const f = form.get("arquivo");
  if (!(f instanceof File) || !f.size) return { ok: false, erro: "Escolha a foto ou o arquivo." };
  if (!TIPOS_ANEXO.includes(tipo)) return { ok: false, erro: "Tipo inválido." };
  const supabase = await supabaseServidor();
  const { data: b } = await supabase.from("boletos").select("fornecedor, conta, competencia, vencimento").eq("id", boletoId).eq("loja_id", sessao.loja.id).maybeSingle();
  if (!b) return { ok: false, erro: "Boleto não encontrado." };
  const r = await guardarAnexo(sessao.loja.id, sessao.email, boletoId, tipo, f, descricaoDe(b as { fornecedor: string; conta: string | null; competencia: string | null; vencimento: string }));
  if (!r.ok) return { ok: false, erro: "Não consegui anexar: " + r.erro };
  revalidatePath("/boletos");
  return { ok: true };
}

/** Arquivos de um boleto, com um link que vale 10 minutos. */
export async function anexosDoBoleto(boletoId: string): Promise<{ ok: boolean; erro?: string; anexos: Anexo[] }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente.", anexos: [] };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("anexos").select("id, tipo, nome, caminho, criado_em, tamanho")
    .eq("loja_id", sessao.loja.id).eq("boleto_id", boletoId).order("criado_em");
  if (error) return { ok: false, erro: erroAnexo(error.message), anexos: [] };
  const linhas = (data ?? []) as { id: string; tipo: string; nome: string; caminho: string; criado_em: string; tamanho: number | null }[];
  if (!linhas.length) return { ok: true, anexos: [] };
  const { data: urls } = await supabase.storage.from("anexos").createSignedUrls(linhas.map((l) => l.caminho), 600);
  const porCaminho = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]));
  return { ok: true, anexos: linhas.map((l) => ({ id: l.id, tipo: l.tipo, nome: l.nome, url: porCaminho.get(l.caminho) ?? "", criadoEm: l.criado_em, tamanho: l.tamanho ?? 0 })) };
}

/** Apaga um arquivo anexado. */
export async function apagarAnexo(id: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("anexos").select("caminho").eq("id", id).eq("loja_id", sessao.loja.id).maybeSingle();
  if (!data) return { ok: false, erro: "Arquivo não encontrado." };
  await supabase.storage.from("anexos").remove([data.caminho as string]);
  const { error } = await supabase.from("anexos").delete().eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: "Não consegui apagar: " + error.message };
  revalidatePath("/boletos");
  return { ok: true };
}
