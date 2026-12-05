"use server";
// Notas fiscais (XML): guardar as notas anexadas, marcar se chegaram, dar nome ao fornecedor e lançar as parcelas em Boletos.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { itensDaNfe, lerNfe, soDigitos, type ItemNota } from "@/lib/nfe";
import { hojeISO } from "@/lib/datas";
import { lancarNota } from "@/lib/lancarNota";
import { mesmoFornecedor } from "@/lib/conferirNotas";
import { boletoDoSite, espelharNotas } from "@/lib/planilhas/espelhar";

type Supa = Awaited<ReturnType<typeof supabaseServidor>>;

export type Resposta = { ok: boolean; texto: string };
const MAX = 2 * 1024 * 1024;
const erroTabela = (m: string) => (/notas_fiscais|fornecedores_cnpj|bucket|schema cache|not find|not found/i.test(m) ? "Falta criar as notas fiscais no Supabase (etapa 11)." : m);
/** Espelha na planilha de Compras (BASE DE NOTAS e aba SEMANA) e devolve o texto para juntar à resposta. */
async function espelho(lojaId: string, chaves: string[]): Promise<string> {
  const t = await espelharNotas(await supabaseServidor(), lojaId, chaves);
  return t ? ` · ${t}` : "";
}
const atualizar = () => { revalidatePath("/compras/notas"); revalidatePath("/compras"); revalidatePath("/"); };

async function loja() {
  const s = await lojaAtual();
  return s?.loja ?? null;
}

/** Recebe um ou vários XML de NF-e, confere se são para o CNPJ da loja e guarda. */
export async function enviarXml(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const arquivos = form.getAll("xml").filter((f): f is File => f instanceof File && f.size > 0);
  if (!arquivos.length) return { ok: false, texto: "Escolha os arquivos XML das notas." };
  const supabase = await supabaseServidor();
  const cnpjLoja = soDigitos(l.cnpj ?? "");
  let novas = 0, repetidas = 0;
  const erros: string[] = [];
  for (const f of arquivos) {
    if (f.size > MAX) { erros.push(`${f.name}: passa de 2 MB`); continue; }
    const xml = await f.text();
    const n = lerNfe(xml);
    if (!n) { erros.push(`${f.name}: não é XML de NF-e`); continue; }
    if (cnpjLoja && n.cnpjDestino !== cnpjLoja) { erros.push(`${f.name}: a nota é para outro CNPJ`); continue; }
    const { data: ja } = await supabase.from("notas_fiscais").select("chave").eq("loja_id", l.id).eq("chave", n.chave).maybeSingle();
    const arquivo = `${l.id}/${n.chave}.xml`;
    const up = await supabase.storage.from("notas").upload(arquivo, new Blob([xml], { type: "text/xml" }), { contentType: "text/xml", upsert: true });
    if (up.error) return { ok: false, texto: "Não consegui guardar o XML: " + erroTabela(up.error.message) };
    const { error } = await supabase.from("notas_fiscais").upsert({
      loja_id: l.id, chave: n.chave, numero: n.numero, serie: n.serie, emissao: n.emissao || null, cnpj_emitente: n.cnpjEmitente,
      emitente: n.emitente, fantasia: n.fantasia || null, valor: n.valor, parcelas: n.parcelas, itens: n.itens, formas: n.formas, arquivo,
    }, { onConflict: "loja_id,chave" });
    if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
    if (ja) repetidas++; else novas++;
  }
  atualizar();
  const partes = [novas ? `${novas} nota${novas > 1 ? "s" : ""} nova${novas > 1 ? "s" : ""}` : "", repetidas ? `${repetidas} já estava${repetidas > 1 ? "m" : ""} no site` : ""].filter(Boolean);
  return { ok: !erros.length || novas + repetidas > 0, texto: [partes.join(" · "), ...erros].filter(Boolean).join(" · ") || "Nada foi lido." };
}

export async function marcarSituacao(chave: string, situacao: "pendente" | "chegou" | "nao_recebida", data?: string, lancar = false): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  if (!["pendente", "chegou", "nao_recebida"].includes(situacao)) return { ok: false, texto: "Situação inválida." };
  // "Chegou" com data escolhida: é o dia em que a compra entra em Compras › Semana
  let quando = new Date().toISOString();
  if (situacao === "chegou" && data) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeISO()) return { ok: false, texto: "Escolha uma data até hoje." };
    quando = `${data}T12:00:00-03:00`;
  }
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("notas_fiscais").update({ situacao, conferida_em: situacao === "pendente" ? null : quando }).eq("loja_id", l.id).eq("chave", chave);
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  const quandoTxt = situacao === "chegou" && data ? `Chegou em ${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}` : "Salvo";
  // "Chegou" de nota com boleto (que ainda não aparece lançada): já lança as parcelas em Boletos
  let extra = "";
  if (situacao === "chegou" && lancar) {
    const r = await lancarNota(supabase, l.id, chave);
    extra = "motivo" in r ? ` · ${r.motivo}` : ` · ${r.parcelas} parcela${r.parcelas > 1 ? "s lançadas" : " lançada"} em Boletos`;
    revalidatePath("/boletos");
  }
  const pl = await espelho(l.id, [chave]);
  revalidatePath("/compras");
  atualizar();
  return { ok: true, texto: quandoTxt + extra + pl + "." };
}

/** Nome que a loja usa para o fornecedor desse CNPJ (o site lembra nas próximas notas). */
export async function nomearFornecedor(cnpj: string, nome: string): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const n = nome.trim().toUpperCase();
  if (!/^\d{11,14}$/.test(cnpj) || !n) return { ok: false, texto: "Escreva o nome do fornecedor." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("fornecedores_cnpj").upsert({ loja_id: l.id, cnpj, nome: n }, { onConflict: "loja_id,cnpj" });
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  atualizar();
  return { ok: true, texto: "Nome salvo." };
}

/** Lança as parcelas da nota em Boletos (só se ainda não houver boleto com o número dessa nota). */
export async function lancarEmBoletos(chave: string): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const r = await lancarNota(await supabaseServidor(), l.id, chave);
  if ("motivo" in r) return { ok: false, texto: r.motivo };
  const pl = await espelho(l.id, [chave]);
  revalidatePath("/boletos");
  atualizar();
  return { ok: true, texto: `${r.parcelas} parcela${r.parcelas > 1 ? "s lançadas" : " lançada"} em Boletos${pl}.` };
}

/** Lança de uma vez todas as notas escolhidas (as do mês que ainda não aparecem em Boletos nem na aba SEMANA). */
export async function lancarTodasEmBoletos(chaves: string[]): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const lista = [...new Set(chaves)].filter((c) => /^\d{44}$/.test(c)).slice(0, 300);
  if (!lista.length) return { ok: false, texto: "Nenhuma nota para lançar." };
  const supabase = await supabaseServidor();
  let notas = 0, parcelas = 0, puladas = 0;
  const lancadas: string[] = [];
  for (const c of lista) {
    const r = await lancarNota(supabase, l.id, c);
    if ("motivo" in r) puladas++; else { notas++; parcelas += r.parcelas; lancadas.push(c); }
  }
  const pl = await espelho(l.id, lancadas);
  revalidatePath("/boletos");
  atualizar();
  if (!notas) return { ok: false, texto: "Nenhuma nota foi lançada (já estavam em Boletos ou não têm vencimento)." };
  return { ok: true, texto: `${notas} nota${notas > 1 ? "s" : ""} lançada${notas > 1 ? "s" : ""} em Boletos (${parcelas} parcela${parcelas > 1 ? "s" : ""})${puladas ? ` · ${puladas} pulada${puladas > 1 ? "s" : ""} (já lançada ou sem vencimento)` : ""}${pl}.` };
}

/** Manda para a planilha de Compras (BASE DE NOTAS e aba SEMANA) as notas lançadas no site antes do espelho existir.
 *  Pode rodar de novo sem duplicar: o site troca só o que ele mesmo escreveu e não repete o que já foi lançado à mão. */
export async function enviarParaPlanilha(chaves: string[]): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const lista = [...new Set(chaves)].filter((c) => /^\d{44}$/.test(c)).slice(0, 300);
  if (!lista.length) return { ok: false, texto: "Nenhuma nota para enviar." };
  const t = await espelharNotas(await supabaseServidor(), l.id, lista);
  revalidatePath("/compras");
  atualizar();
  return { ok: !t.startsWith("planilha não"), texto: t ? t[0].toUpperCase() + t.slice(1) + "." : "Nada a enviar: essas notas já estão na planilha." };
}

/** Nota sem vencimento no XML: o gestor escolhe a condição (ex.: 28 dias, 14/28) e o site lança as parcelas. */
export async function lancarComVencimentos(chave: string, vencimentos: string[], valores?: number[]): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  if (!vencimentos.length || vencimentos.length > 12 || vencimentos.some((v) => !/^\d{4}-\d{2}-\d{2}$/.test(v))) return { ok: false, texto: "Escolha as datas de vencimento." };
  if (valores && (valores.length !== vencimentos.length || valores.some((v) => !(v > 0)))) return { ok: false, texto: "Confira o valor de cada parcela." };
  const r = await lancarNota(await supabaseServidor(), l.id, chave, vencimentos, valores);
  if ("motivo" in r) return { ok: false, texto: r.motivo };
  const pl = await espelho(l.id, [chave]);
  revalidatePath("/boletos");
  atualizar();
  return { ok: true, texto: (r.parcelas === 1 ? `Boleto lançado para ${vencimentos[0].slice(8, 10)}/${vencimentos[0].slice(5, 7)}` : `${r.parcelas} parcelas lançadas em Boletos`) + pl + "." };
}

/** O gestor diz que a nota foi paga à vista (dinheiro, Pix...): não pede mais vencimento. */
export async function marcarAVista(chave: string): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("notas_fiscais").update({ formas: ["À vista"] }).eq("loja_id", l.id).eq("chave", chave);
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  const pl = await espelho(l.id, [chave]);
  revalidatePath("/compras");
  atualizar();
  return { ok: true, texto: "Marcada como paga à vista" + pl + "." };
}

/** Ajusta os boletos de uma nota (Compras › Semana): muda vencimento/valor, acrescenta parcelas e tira parcelas. */
export async function ajustarBoletosDaNota(chave: string, mudanca: {
  atualizar: { id: string; vencimento: string; valor: number }[]; novos: { vencimento: string; valor: number }[]; remover: string[];
}): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const datasOk = [...mudanca.atualizar, ...mudanca.novos].every((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.vencimento) && i.valor > 0);
  if (!datasOk) return { ok: false, texto: "Confira as datas e os valores." };
  const supabase = await supabaseServidor();
  const { data: n } = await supabase.from("notas_fiscais").select("numero, cnpj_emitente, fantasia, emitente").eq("loja_id", l.id).eq("chave", chave).maybeSingle();
  if (!n) return { ok: false, texto: "Nota não encontrada." };
  const doc = String(n.numero);
  for (const i of mudanca.atualizar) {
    const { error } = await supabase.from("boletos").update({ vencimento: i.vencimento, valor: Math.round(i.valor * 100) / 100, pagar_em: null })
      .eq("loja_id", l.id).eq("id", i.id).eq("documento", doc).eq("pago", false);
    if (error) return { ok: false, texto: "Não foi possível salvar: " + error.message };
  }
  if (mudanca.remover.length) {
    // Só boletos desta nota e ainda não pagos
    const { error } = await supabase.from("boletos").delete().eq("loja_id", l.id).eq("documento", doc).eq("pago", false).in("id", mudanca.remover);
    if (error) return { ok: false, texto: "Não foi possível tirar a parcela: " + error.message };
  }
  if (mudanca.novos.length) {
    const { data: um } = await supabase.from("boletos").select("fornecedor").eq("loja_id", l.id).eq("documento", doc).limit(1).maybeSingle();
    const { data: nome } = await supabase.from("fornecedores_cnpj").select("nome").eq("loja_id", l.id).eq("cnpj", n.cnpj_emitente).maybeSingle();
    const fornecedor = String(um?.fornecedor ?? nome?.nome ?? n.fantasia ?? n.emitente).toUpperCase();
    const { error } = await supabase.from("boletos").insert(mudanca.novos.map((i) => ({
      loja_id: l.id, fornecedor, documento: doc, vencimento: i.vencimento, valor: Math.round(i.valor * 100) / 100, forma: "Boleto",
      observacao: `NF-e ${doc} (parcela acrescentada no site)`,
    })));
    if (error) return { ok: false, texto: "Não foi possível acrescentar: " + error.message };
  }
  const pl = await espelho(l.id, [chave]);
  revalidatePath("/boletos");
  atualizar();
  return { ok: true, texto: "Boletos ajustados" + pl + "." };
}

/** Tira de Boletos as parcelas em aberto que o site lançou para essa nota (os boletos da planilha não são apagados). */
async function tirarBoletosDoSite(supabase: Supa, lojaId: string, n: { numero: unknown; cnpj_emitente: unknown; fantasia: unknown; emitente: unknown }, chave: string): Promise<number> {
  const { data: nome } = await supabase.from("fornecedores_cnpj").select("nome").eq("loja_id", lojaId).eq("cnpj", n.cnpj_emitente).maybeSingle();
  const conf = { chave, numero: String(n.numero), emissao: "", emitente: String(n.emitente), fantasia: String(n.fantasia ?? ""), nome: nome?.nome ? String(nome.nome) : null, valor: 0, parcelas: [], situacao: "pendente" as const };
  const { data: bs } = await supabase.from("boletos").select("id, fornecedor, observacao").eq("loja_id", lojaId).eq("documento", String(n.numero)).eq("pago", false);
  const ids = (bs ?? []).filter((b) => boletoDoSite(String(b.observacao ?? "")) && mesmoFornecedor(conf, String(b.fornecedor))).map((b) => b.id);
  if (!ids.length) return 0;
  const { error } = await supabase.from("boletos").delete().eq("loja_id", lojaId).in("id", ids);
  revalidatePath("/boletos");
  return error ? 0 : ids.length;
}
const tiradosTxt = (k: number) => (k ? ` · ${k} boleto${k > 1 ? "s tirados" : " tirado"} de Boletos` : "");

/** O gestor dá baixa numa nota cancelada (ou desfaz). Ao cancelar, tira de Boletos as parcelas em aberto que o site lançou dessa nota. */
export async function marcarCancelada(chave: string, cancelar: boolean): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data: n } = await supabase.from("notas_fiscais").select("numero, cnpj_emitente, fantasia, emitente").eq("loja_id", l.id).eq("chave", chave).maybeSingle();
  if (!n) return { ok: false, texto: "Nota não encontrada." };
  const { error } = await supabase.from("notas_fiscais").update({ cancelada: cancelar }).eq("loja_id", l.id).eq("chave", chave);
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  const tirados = cancelar ? await tirarBoletosDoSite(supabase, l.id, n, chave) : 0;
  const pl = await espelho(l.id, [chave]);
  atualizar();
  return { ok: true, texto: (cancelar ? `Nota marcada como cancelada${tiradosTxt(tirados)}` : "Nota voltou a valer") + pl + "." };
}

/** Bonificação (mercadoria grátis): a nota não se paga, sai das pendências e não entra em Boletos nem nas compras. */
export async function marcarBonificacao(chave: string, sim: boolean): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data: n } = await supabase.from("notas_fiscais").select("numero, cnpj_emitente, fantasia, emitente, formas").eq("loja_id", l.id).eq("chave", chave).maybeSingle();
  if (!n) return { ok: false, texto: "Nota não encontrada." };
  // Desfazer tira também a marca de remessa (comodato/vasilhame) que o site pôs sozinho
  // ("Compra" marca que o gestor disse que é compra: o site não põe "Remessa" de novo sozinho)
  const tinhaRemessa = ((n.formas ?? []) as string[]).includes("Remessa");
  const formas = ((n.formas ?? []) as string[]).filter((f) => f !== "Bonificação" && f !== "Compra" && (sim || f !== "Remessa"));
  if (!sim && tinhaRemessa) formas.push("Compra");
  const { error } = await supabase.from("notas_fiscais").update({ formas: sim ? [...formas, "Bonificação"] : formas }).eq("loja_id", l.id).eq("chave", chave);
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  const tirados = sim ? await tirarBoletosDoSite(supabase, l.id, n, chave) : 0;
  const pl = await espelho(l.id, [chave]);
  atualizar();
  return { ok: true, texto: (sim ? `Marcada como bonificação (não se paga)${tiradosTxt(tirados)}` : "Voltou a ser compra") + pl + "." };
}

/** Itens da nota, lidos do XML guardado (só leitura). */
export async function verItensDaNota(chave: string): Promise<{ ok: true; itens: ItemNota[] } | { ok: false; texto: string }> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data: n } = await supabase.from("notas_fiscais").select("arquivo, completa").eq("loja_id", l.id).eq("chave", chave).maybeSingle();
  if (!n) return { ok: false, texto: "Nota não encontrada." };
  if (!n.arquivo || n.completa === false) return { ok: false, texto: "Por enquanto só veio o resumo da Receita: os itens aparecem quando chegar a nota completa." };
  const { data: arq, error } = await supabase.storage.from("notas").download(String(n.arquivo));
  if (error || !arq) return { ok: false, texto: "Não consegui abrir o XML da nota." };
  const itens = itensDaNfe(await arq.text());
  return itens.length ? { ok: true, itens } : { ok: false, texto: "O XML não traz os itens." };
}
