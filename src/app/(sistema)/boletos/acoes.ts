"use server";
// Ações de Boletos que gravam no banco. Cada uma confere o login de novo no servidor;
// as regras de acesso do banco garantem que só se altera boleto da própria loja.
import { comJuros, ehEmprestimo } from "@/lib/dreContas";
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO, proximoDiaUtil, somarDias } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { codigoDeBarras } from "@/lib/leituraConta";
import { acrescentarBoletoNaPlanilha, acrescentarCompraNaSemana, apagarDaPlanilha, corrigirNaPlanilha, marcarPagoNaPlanilha } from "@/lib/planilhas/espelhar";
import { ehCategoria, ehMercadoria, mesCurto, NAO_PREVISTO } from "@/lib/categorias";
import { itensDoPdf } from "@/lib/pdf";
import { chaveDda, conciliarDda, lerDda, lerDdaTexto, MOTIVOS_EXCLUIR, RESOLVIDAS, SITUACOES_DDA, type BoletoSite, type Conciliacao, type TituloDda } from "@/lib/dda";

export type Resultado = { ok: boolean; erro?: string; aviso?: string; /** id do boleto salvo (o primeiro, se forem vários). */ id?: string };

const FORMAS = ["Boleto", "Pix", "Sangria", "Dinheiro"];

export async function lancarBoleto(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };

  const fornecedor = String(form.get("fornecedor") ?? "").trim();
  const documento = String(form.get("documento") ?? "").trim();
  const vencimento = String(form.get("vencimento") ?? "");
  const valor = lerValor(String(form.get("valor") ?? ""));
  const forma = String(form.get("forma") ?? "Boleto");
  // Pagamento não previsto: já foi pago na data informada e fica marcado para os relatórios separarem do programado.
  // Já pago: despesa normal (ex.: gasolina) que já saiu; entra como paga, sem a marca de "não previsto".
  const naoPrevisto = form.get("nao_previsto") === "1";
  const jaPago = naoPrevisto || form.get("ja_pago") === "1";
  const obsDigitada = String(form.get("observacao") ?? "").trim();
  const jurosTxt = String(form.get("juros") ?? "").trim();
  const jurosLanc = jurosTxt ? lerValor(jurosTxt) : 0;
  if (jurosTxt && !(jurosLanc > 0)) return { ok: false, erro: "Confira o valor dos juros, por exemplo 123,45." };
  const obsBase = naoPrevisto ? [NAO_PREVISTO, obsDigitada].filter(Boolean).join(" · ") : obsDigitada;
  const observacao = jurosLanc > 0 && ehEmprestimo(String(form.get("conta") ?? "")) ? comJuros(obsBase, jurosLanc) : obsBase;
  const categoria = String(form.get("categoria") ?? "Mercadoria");
  const conta = String(form.get("conta") ?? "").trim();
  const codTxt = String(form.get("codigo_barras") ?? "").trim();
  const codigoBarras = codTxt ? codigoDeBarras(codTxt) : null;
  const competencia = String(form.get("competencia") ?? "");
  const arquivo = form.get("anexo");
  // Outros boletos da mesma compra (ex.: Ceasa em várias parcelas): só vencimento e valor; o resto é igual.
  const extraV = form.getAll("extra_vencimento").map(String), extraR = form.getAll("extra_valor").map((x) => lerValor(String(x)));

  if (!fornecedor) return { ok: false, erro: "Informe o fornecedor." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return { ok: false, erro: "Informe a data de vencimento." };
  if (!(valor > 0)) return { ok: false, erro: "Informe um valor maior que zero, por exemplo 1.234,56." };
  if (extraV.some((v) => !/^\d{4}-\d{2}-\d{2}$/.test(v)) || extraR.some((v) => !(v > 0)) || extraV.length !== extraR.length) return { ok: false, erro: "Confira o vencimento e o valor de cada boleto a mais." };
  if (!FORMAS.includes(forma)) return { ok: false, erro: "Forma de pagamento inválida." };
  if (!ehCategoria(categoria)) return { ok: false, erro: "Escolha a categoria." };
  if (competencia && !/^\d{4}-\d{2}$/.test(competencia)) return { ok: false, erro: "Mês de consumo inválido." };
  if (codTxt && !codigoBarras) return { ok: false, erro: "Código de barras inválido: confira os números (44, 47 ou 48 dígitos)." };
  const mercadoria = ehMercadoria(categoria);

  const todos = [{ vencimento, valor, codigo: codigoBarras }, ...extraV.map((v, k) => ({ vencimento: v, valor: extraR[k], codigo: null as string | null }))];
  const n = todos.length;
  const supabase = await supabaseServidor();
  const extra = { categoria, conta: mercadoria ? null : conta || null, competencia: !mercadoria && competencia ? competencia + "-01" : null };
  const avisos: string[] = [];
  let primeiro: string | null = null;
  for (const [k, t] of todos.entries()) {
    const doc = n > 1 ? [documento, `${k + 1}/${n}`].filter(Boolean).join(" · ") : documento;
    const base = { loja_id: sessao.loja.id, fornecedor, documento: doc || null, vencimento: t.vencimento, valor: t.valor, forma, observacao: observacao || null, ...(jaPago ? { pago: true, pago_em: t.vencimento } : {}) };
    let { data, error } = await supabase.from("boletos").insert({ ...base, ...extra, ...(t.codigo ? { codigo_barras: t.codigo } : {}) }).select("id").single();
    const semCodigo = !!error && /codigo_barras/.test(error.message);
    if (semCodigo) ({ data, error } = await supabase.from("boletos").insert({ ...base, ...extra }).select("id").single());
    if (error || !data) {
      const msg = error && /categoria|conta|competencia/.test(error.message) ? "Falta rodar a etapa 14 do banco de dados no Supabase." : "Não foi possível salvar" + (error ? ": " + error.message : ".");
      if (!primeiro) return { ok: false, erro: msg };
      avisos.push(`o boleto ${k + 1}/${n} não foi salvo (${msg})`);
      continue;
    }
    primeiro ??= data.id as string;
    if (semCodigo) avisos.push("o código de barras não foi guardado (falta rodar a etapa 19 do banco de dados no Supabase)");
    // Por enquanto, a planilha de Compras continua sendo atualizada junto (BASE DE NOTAS) — só para mercadoria.
    if (mercadoria) {
      const a = await acrescentarBoletoNaPlanilha(sessao.loja.id, { fornecedor, documento: doc || null, valor: t.valor, vencimento: t.vencimento, forma, observacao, hoje: hojeISO() });
      if (a) avisos.push(a);
      if (jaPago) {
        const p = await marcarPagoNaPlanilha(sessao.loja.id, { fornecedor, documento: doc || null, valor: t.valor, vencimento: t.vencimento }, true);
        if (p) avisos.push(p);
      }
    }
  }
  // Compra de mercadoria lançada à mão (Ceasa, ovos, mercado, Veneza, Canaã…): vai também para a aba SEMANA, no dia
  // da compra (pago na hora: o dia do pagamento; a prazo: hoje), numa linha só com o total das parcelas.
  if (mercadoria && primeiro) {
    const naHora = forma !== "Boleto" && jaPago;
    const dataCompra = naHora ? vencimento : hojeISO();
    const venc = forma === "Boleto" ? todos.map((t) => t.vencimento.slice(8, 10) + "/" + t.vencimento.slice(5, 7)).join(", ") : forma;
    const nome = fornecedor + (documento && !/^ceasa$/i.test(documento) ? ` (${documento})` : "") + (/ceasa/i.test(documento) ? " CEASA" : "");
    const w = await acrescentarCompraNaSemana(sessao.loja.id, { data: dataCompra, fornecedor: nome, forma: venc, valor: Math.round(todos.reduce((t, x) => t + x.valor, 0) * 100) / 100 });
    if (w) avisos.push(w);
  }
  if (arquivo instanceof File && arquivo.size > 0 && primeiro) {
    const r = await guardarAnexo(sessao.loja.id, sessao.email, primeiro, "fatura", arquivo, descricaoDe({ fornecedor, conta, competencia, vencimento }));
    if (!r.ok) avisos.push("o arquivo não foi anexado: " + r.erro);
  }
  revalidatePath("/boletos");
  if (jaPago) revalidatePath("/");
  return { ok: true, id: primeiro ?? undefined, aviso: [...new Set(avisos)].join("; ") || undefined };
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

export type ResultadoDda = Resultado & { leitura?: { emitidoEm: string; qtd: number; total: number }; c?: Conciliacao; marcados?: number; guardados?: number; codigos?: number };

/** Guarda (ou apaga) o código de barras de um boleto já lançado. Aceita código de barras ou linha digitável. */
export async function salvarCodigoBarras(id: string, texto: string): Promise<Resultado & { codigo?: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const t = String(texto ?? "").trim();
  const codigo = t ? codigoDeBarras(t) : null;
  if (t && !codigo) return { ok: false, erro: "Código inválido: confira os números (44, 47 ou 48 dígitos)." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("boletos").update({ codigo_barras: codigo }).eq("id", id).eq("loja_id", sessao.loja.id).select("id");
  if (error) return { ok: false, erro: /codigo_barras/.test(error.message) ? "Falta rodar a etapa 19 do banco de dados no Supabase (arquivo 0019_dda_e_codigo_de_barras.sql)." : "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Boleto não encontrado." };
  revalidatePath("/boletos");
  return { ok: true, codigo: codigo ?? undefined };
}

/** Lê o PDF "Boletos Recebidos (DDA)" do Itaú, concilia com os boletos do site e marca "Consta no DDA" nos que bateram. */
export async function importarDda(_antes: ResultadoDda | null, form: FormData): Promise<ResultadoDda> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const arq = form.get("pdf");
  const texto = String(form.get("texto") ?? "").trim();
  const dataOk = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "");
  const pDe = dataOk(String(form.get("de") ?? "")), pAte = dataOk(String(form.get("ate") ?? ""));
  if (pDe && pAte && pDe > pAte) return { ok: false, erro: "O período está invertido: a data “de” vem depois da “até”." };
  let leitura;
  if (texto) {
    if (texto.length > 300_000) return { ok: false, erro: "A tabela colada é grande demais." };
    leitura = lerDdaTexto(texto);
    if (!leitura.titulos.length) return { ok: false, erro: "Não encontrei boletos no texto colado. Copie a tabela do DDA do Itaú inteira, com o cabeçalho (Beneficiário, CPF/CNPJ, N° doc., Vencimento, A pagar…)." };
  } else {
    if (!(arq instanceof File) || !arq.size) return { ok: false, erro: "Cole a tabela do DDA ou escolha o PDF." };
    if (arq.size > 5 * 1024 * 1024) return { ok: false, erro: "O PDF passa de 5 MB." };
    try { leitura = lerDda(await itensDoPdf(new Uint8Array(await arq.arrayBuffer()))); }
    catch { return { ok: false, erro: "Não foi possível abrir este arquivo. Confira se é o PDF gerado pelo app do Itaú." }; }
    if (!leitura.titulos.length) return { ok: false, erro: "Não encontrei boletos neste PDF. Use a consulta \"Boletos Recebidos (DDA)\" do Itaú, salva em PDF." };
  }
  // Período escolhido (ex.: a semana que vem): só os boletos do DDA pagos nele (vencimento no fim de semana conta no dia útil seguinte)
  if (pDe || pAte) {
    leitura = { ...leitura, titulos: leitura.titulos.filter((t) => { const d = proximoDiaUtil(t.vencimento); return (!pDe || d >= pDe) && (!pAte || d <= pAte); }) };
    if (!leitura.titulos.length) return { ok: false, erro: "Nenhum boleto do DDA vence nesse período." };
  }
  const datas = leitura.titulos.map((t) => t.vencimento).sort();
  const supabase = await supabaseServidor();
  const consulta = (col: string) => supabase.from("boletos").select(col).eq("loja_id", sessao.loja!.id)
    .gte("vencimento", somarDias(datas[0], -40)).lte("vencimento", somarDias(datas[datas.length - 1], 40));
  const COL = "id, fornecedor, documento, valor, vencimento, pago, forma";
  let { data, error } = await consulta(COL + ", dda_em, codigo_barras");
  if (error && /codigo_barras/.test(error.message)) ({ data, error } = await consulta(COL + ", dda_em"));
  const semColuna = !!error && /dda_em/.test(error.message);
  if (semColuna) ({ data, error } = await consulta(COL));
  if (error) return { ok: false, erro: "Não foi possível ler os boletos: " + error.message };
  type L = { id: string; fornecedor: string; documento: string | null; valor: number; vencimento: string; pago: boolean; forma: string; dda_em?: string | null; codigo_barras?: string | null };
  const boletos: BoletoSite[] = ((data ?? []) as unknown as L[]).map((b) => ({ id: b.id, fornecedor: b.fornecedor, documento: b.documento ?? "", valor: Number(b.valor), vencimento: b.vencimento, pago: b.pago, forma: b.forma, dda: !!b.dda_em }));
  const c = conciliarDda(leitura.titulos, boletos, pDe || pAte ? { de: pDe, ate: pAte } : undefined);
  const marcar = c.conciliados.filter((p) => !p.b.dda).map((p) => p.b.id);
  let aviso: string | undefined;
  if (marcar.length) {
    if (semColuna) aviso = "falta rodar a etapa 18 do banco de dados no Supabase para guardar a conciliação";
    else {
      const { error: e2 } = await supabase.from("boletos").update({ dda_em: hojeISO() }).in("id", marcar).eq("loja_id", sessao.loja.id);
      if (e2) aviso = "a conciliação não foi guardada: " + e2.message;
    }
  }
  // O código de barras do DDA completa os boletos lançados sem ele (para copiar e pagar pelo app)
  const linhasL = (data ?? []) as unknown as L[];
  const semCod = new Set(linhasL.filter((b) => "codigo_barras" in b && !b.codigo_barras).map((b) => b.id));
  let codigos = 0;
  for (const p of c.conciliados) {
    if (!semCod.has(p.b.id) || !/^\d{44}$/.test(p.t.codigo)) continue;
    const { error: e4 } = await supabase.from("boletos").update({ codigo_barras: p.t.codigo }).eq("id", p.b.id).eq("loja_id", sessao.loja.id);
    if (!e4) codigos++;
  }
  // Guarda o que está no banco e não no site (para analisar e comentar); o que já bateu sai da lista
  const hoje = hojeISO();
  let guardados: number | undefined;
  const novos = c.semLancamento.map((t) => ({ loja_id: sessao.loja!.id, codigo: chaveDda(t), beneficiario: t.beneficiario.slice(0, 160), cnpj: t.cnpj, vencimento: t.vencimento, valor: t.valor, documento: t.documento || null, tipo: t.tipo || null, proposta: t.proposta, primeiro_em: hoje, visto_em: hoje }));
  const { error: e3 } = novos.length ? await supabase.from("dda_titulos").upsert(novos, { onConflict: "loja_id,codigo", ignoreDuplicates: true }) : { error: null };
  if (e3) aviso = [aviso, /dda_titulos|does not exist|schema cache/i.test(e3.message) ? "falta rodar a etapa 19 do banco de dados no Supabase para guardar os boletos fora do site" : "os boletos fora do site não foram guardados: " + e3.message].filter(Boolean).join("; ");
  else {
    guardados = novos.length;
    if (novos.length) await supabase.from("dda_titulos").update({ visto_em: hoje }).eq("loja_id", sessao.loja.id).in("codigo", novos.map((n) => n.codigo));
    const bateram = c.conciliados.map((p) => chaveDda(p.t));
    if (bateram.length) await supabase.from("dda_titulos").update({ situacao: "lancado" }).eq("loja_id", sessao.loja.id).in("codigo", bateram);
  }
  revalidatePath("/boletos");
  return { ok: true, aviso, c, guardados, codigos, marcados: aviso && /etapa 18|conciliação não/.test(aviso) ? 0 : marcar.length, leitura: { emitidoEm: leitura.emitidoEm, qtd: leitura.titulos.length, total: leitura.titulos.reduce((s, t) => s + t.valor, 0) } };
}

/** Lança no site um boleto que estava no DDA e não tinha sido lançado (já fica como "Consta no DDA"). */
export async function lancarDoDda(t: TituloDda, categoria: string, conta: string): Promise<Resultado> {
  if (!t || typeof t.beneficiario !== "string" || !(Number(t.valor) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.vencimento))) return { ok: false, erro: "Boleto do DDA inválido." };
  // Boleto analisado como cancelado, fraude, não reconhecido ou pago por outro meio não vira conta a pagar
  {
    const s0 = await lojaAtual();
    if (!s0?.loja) return { ok: false, erro: "Faça login novamente." };
    const { data: ja } = await (await supabaseServidor()).from("dda_titulos").select("situacao").eq("loja_id", s0.loja.id).eq("codigo", chaveDda(t)).maybeSingle();
    const sit = (ja as { situacao?: string } | null)?.situacao;
    if (sit && RESOLVIDAS.includes(sit)) return { ok: false, erro: `Este boleto está marcado como “${SITUACOES_DDA.find(([k]) => k === sit)?.[1] ?? sit}”. Para lançar, mude a situação para Pendente ou Em análise e salve.` };
  }
  const f = new FormData();
  f.set("fornecedor", t.beneficiario.slice(0, 120));
  f.set("documento", String(t.documento ?? "").slice(0, 60));
  f.set("vencimento", t.vencimento);
  f.set("valor", Number(t.valor).toFixed(2).replace(".", ","));
  f.set("forma", "Boleto");
  if (/^\d{44}$/.test(String(t.codigo ?? ""))) f.set("codigo_barras", String(t.codigo));
  f.set("categoria", categoria);
  f.set("conta", conta);
  f.set("observacao", ["Lançado pelo DDA", "CNPJ " + String(t.cnpj ?? ""), t.proposta ? "boleto de proposta" : ""].filter(Boolean).join(" · "));
  const r = await lancarBoleto(null, f);
  if (!r.ok) return r;
  const sessao = await lojaAtual();
  const supabase = await supabaseServidor();
  await supabase.from("boletos").update({ dda_em: hojeISO() }).eq("loja_id", sessao!.loja!.id).eq("fornecedor", t.beneficiario.slice(0, 120))
    .eq("valor", Number(t.valor)).eq("vencimento", t.vencimento).is("dda_em", null);
  await supabase.from("dda_titulos").update({ situacao: "lancado" }).eq("loja_id", sessao!.loja!.id).eq("codigo", chaveDda(t));
  revalidatePath("/boletos");
  return r;
}

/** Situação e comentário de um boleto que está no DDA e não no site. */
export async function comentarDda(codigo: string, situacao: string, comentario: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!SITUACOES_DDA.some(([s]) => s === situacao)) return { ok: false, erro: "Situação inválida." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("dda_titulos")
    .update({ situacao, comentario: comentario.trim().slice(0, 1000) || null, comentado_por: sessao.email, comentado_em: new Date().toISOString() })
    .eq("loja_id", sessao.loja.id).eq("codigo", String(codigo)).select("codigo");
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Boleto do DDA não encontrado." };
  revalidatePath("/boletos");
  return { ok: true };
}

// ───────────────────────── Excluir ─────────────────────────

/**
 * Tira do site um boleto em aberto (ex.: cancelado pelo fornecedor depois de lançado).
 * Se veio do DDA, volta para "Boletos no banco e fora do site" com a situação e o comentário.
 */
export async function excluirBoleto(id: string, motivo: string, comentario: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!MOTIVOS_EXCLUIR.some(([k]) => k === motivo)) return { ok: false, erro: "Escolha o motivo." };
  const supabase = await supabaseServidor();
  const { data: b, error: e1 } = await supabase.from("boletos").select("*").eq("id", id).eq("loja_id", sessao.loja.id).maybeSingle();
  if (e1 || !b) return { ok: false, erro: "Boleto não encontrado." };
  if (b.pago) return { ok: false, erro: "Este boleto está marcado como pago. Para excluir, toque antes em “Desfazer” (não pago)." };
  const nomeMotivo = MOTIVOS_EXCLUIR.find(([k]) => k === motivo)![1];
  const obs = String(b.observacao ?? "");
  // Mercadoria: a linha da BASE DE NOTAS sai junto (senão a próxima leitura da planilha traria o boleto de volta).
  const daPlanilha = !!b.chave_planilha;
  const naPlanilha = daPlanilha || ehMercadoria(b.categoria);
  const ap = naPlanilha ? await apagarDaPlanilha(sessao.loja.id, { fornecedor: String(b.fornecedor), documento: b.documento ? String(b.documento) : null, valor: Number(b.valor), vencimento: String(b.vencimento) }) : "nao-achei";
  const travado = daPlanilha && ap !== "";
  if (!travado) {
    const { error } = await supabase.from("boletos").delete().eq("id", id).eq("loja_id", sessao.loja.id);
    if (error) return { ok: false, erro: "Não foi possível excluir: " + error.message };
  }
  if (/Lançado pelo DDA/.test(obs)) {
    const cnpj = obs.match(/CNPJ ([\d./-]+)/)?.[1] ?? "";
    const chaves = [b.codigo_barras, `${cnpj}|${b.vencimento}|${Number(b.valor).toFixed(2)}`].filter(Boolean) as string[];
    await supabase.from("dda_titulos").update({
      situacao: motivo === "engano" ? "pendente" : motivo,
      comentario: [`Boleto excluído do site: ${nomeMotivo.toLowerCase()}.`, comentario.trim()].filter(Boolean).join(" ").slice(0, 1000),
      comentado_por: sessao.email, comentado_em: new Date().toISOString(),
    }).eq("loja_id", sessao.loja.id).in("codigo", chaves);
  }
  revalidatePath("/boletos");
  revalidatePath("/");
  const valorBR = Number(b.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (travado) return { ok: false, erro: `Não consegui apagar a linha deste boleto na planilha de Compras${ap !== "nao-achei" ? ` (${ap.replace(/^planilha não atualizada: /, "")})` : ""}. Apague à mão a linha de ${b.fornecedor} (${valorBR}, vencimento ${String(b.vencimento).split("-").reverse().join("/")}) na aba BASE DE NOTAS e, no fim da página de Boletos, toque em “Atualizar das planilhas”.` + (/Lançado pelo DDA/.test(obs) ? ` No DDA, ele já ficou marcado como “${nomeMotivo}”.` : "") };
  return { ok: true, aviso: naPlanilha && ap !== "" && ap !== "nao-achei" ? ap : undefined };
}

// ───────────────────────── Correção ─────────────────────────
/** Corrige um lançamento (fornecedor, nº da nota, valor, vencimento e forma). Mercadoria: a linha da BASE DE NOTAS muda junto. */
export async function corrigirBoleto(id: string, d: { fornecedor: string; documento: string; valor: string; vencimento: string; forma: string; parcelas?: { vencimento: string; valor: string }[] }): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  // Outras parcelas da mesma nota: este boleto vira a 1ª e as outras entram como boletos novos (igual a "Lançar boleto" com mais de um).
  const extras = (d.parcelas ?? []).map((x) => ({ vencimento: x.vencimento, valor: lerValor(x.valor) }));
  if (extras.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x.vencimento) || !(x.valor > 0))) return { ok: false, erro: "Confira o vencimento e o valor de cada parcela." };
  const n = extras.length + 1, docBase = d.documento.trim().replace(/\s*·\s*\d+\/\d+$/, "");
  const comParcela = (k: number) => [docBase, `${k}/${n}`].filter(Boolean).join(" · ");
  const fornecedor = d.fornecedor.trim(), documento = n > 1 ? comParcela(1) : d.documento.trim(), valor = lerValor(d.valor), vencimento = d.vencimento;
  if (!fornecedor) return { ok: false, erro: "Informe o fornecedor." };
  if (!(valor > 0)) return { ok: false, erro: "Informe um valor maior que zero, por exemplo 1.234,56." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return { ok: false, erro: "Informe a data de vencimento." };
  if (!FORMAS.includes(d.forma)) return { ok: false, erro: "Escolha a forma de pagamento." };
  const supabase = await supabaseServidor();
  const { data: b, error: e1 } = await supabase.from("boletos").select("*").eq("id", id).eq("loja_id", sessao.loja.id).maybeSingle();
  if (e1 || !b) return { ok: false, erro: "Boleto não encontrado." };
  const antes = { fornecedor: String(b.fornecedor), documento: b.documento ? String(b.documento) : null, valor: Number(b.valor), vencimento: String(b.vencimento) };
  const mudouVenc = vencimento !== antes.vencimento;
  const pagarEm = mudouVenc ? null : (b.pagar_em ? String(b.pagar_em) : null);
  // Mercadoria (ou que veio da planilha): a planilha muda primeiro; se ela não deixar, nada muda no site.
  const daPlanilha = !!b.chave_planilha;
  let aviso: string | undefined;
  if (daPlanilha || ehMercadoria(b.categoria)) {
    const r = await corrigirNaPlanilha(sessao.loja.id, antes, { fornecedor, documento: documento || null, valor, vencimento, forma: d.forma, pagarEm });
    if (r === "nao-achei") {
      if (daPlanilha) return { ok: false, erro: `Não achei este boleto na aba BASE DE NOTAS da planilha de Compras. Corrija lá a linha de ${antes.fornecedor} e toque em “Atualizar das planilhas”.` };
    } else if (r) {
      if (daPlanilha) return { ok: false, erro: "Não consegui corrigir a planilha de Compras: " + r.replace(/^planilha não atualizada: /, "") + ". Nada foi mudado." };
      aviso = r;
    }
  }
  // Mudou fornecedor, nota ou valor: a chave da linha na planilha muda. Solto, o boleto é reconhecido de novo na próxima leitura
  // (mesmo fornecedor, valor e vencimento) e continua o mesmo, com categoria e arquivos.
  const mudouChave = fornecedor !== antes.fornecedor || (documento || null) !== antes.documento || Math.abs(valor - antes.valor) > 0.004;
  const { error } = await supabase.from("boletos").update({
    fornecedor, documento: documento || null, valor, vencimento, forma: d.forma,
    ...(mudouVenc ? { pagar_em: null } : {}),
    ...(b.pago && mudouVenc && b.pago_em === b.vencimento ? { pago_em: vencimento } : {}),
    ...(daPlanilha && mudouChave ? { chave_planilha: null, hash_planilha: null } : {}),
  }).eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  const avisos = aviso ? [aviso] : [];
  for (const [k, x] of extras.entries()) {
    const doc = comParcela(k + 2);
    const { error: e2 } = await supabase.from("boletos").insert({
      loja_id: sessao.loja.id, fornecedor, documento: doc, vencimento: x.vencimento, valor: x.valor, forma: d.forma, observacao: b.observacao ?? null,
      categoria: b.categoria ?? "Mercadoria", conta: b.conta ?? null, competencia: b.competencia ?? null,
    });
    if (e2) { avisos.push(`a parcela ${k + 2}/${n} não foi salva (${e2.message})`); continue; }
    if (daPlanilha || ehMercadoria(b.categoria)) {
      const a = await acrescentarBoletoNaPlanilha(sessao.loja.id, { fornecedor, documento: doc, valor: x.valor, vencimento: x.vencimento, forma: d.forma, observacao: String(b.observacao ?? ""), hoje: hojeISO() });
      if (a) avisos.push(a);
    }
  }
  revalidatePath("/boletos");
  revalidatePath("/");
  revalidatePath("/compras");
  revalidatePath("/compras/notas");
  return { ok: true, aviso: [...new Set(avisos)].join("; ") || undefined };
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

/** Parcela de empréstimo: quanto dela é juros (vai para a DRE como despesa financeira; o resto é amortização). */
export async function salvarJuros(id: string, texto: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const juros = texto.trim() ? lerValor(texto) : 0;
  if (!Number.isFinite(juros) || juros < 0) return { ok: false, erro: "Digite os juros, por exemplo 123,45 (ou deixe vazio)." };
  const supabase = await supabaseServidor();
  const { data: b } = await supabase.from("boletos").select("valor, observacao, conta").eq("id", id).eq("loja_id", sessao.loja.id).maybeSingle();
  if (!b) return { ok: false, erro: "Boleto não encontrado." };
  if (!ehEmprestimo(String(b.conta ?? ""))) return { ok: false, erro: "Este boleto não está como parcela de empréstimo." };
  if (juros >= Number(b.valor)) return { ok: false, erro: "Os juros precisam ser menores que a parcela." };
  const { error } = await supabase.from("boletos").update({ observacao: comJuros(String(b.observacao ?? ""), juros) || null }).eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  revalidatePath("/boletos"); revalidatePath("/dre", "layout");
  return { ok: true };
}
