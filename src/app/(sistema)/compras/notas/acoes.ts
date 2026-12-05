"use server";
// Notas fiscais (XML): guardar as notas anexadas, marcar se chegaram, dar nome ao fornecedor e lançar as parcelas em Boletos.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { lerNfe, soDigitos, type Parcela } from "@/lib/nfe";

export type Resposta = { ok: boolean; texto: string };
const MAX = 2 * 1024 * 1024;
const erroTabela = (m: string) => (/notas_fiscais|fornecedores_cnpj|bucket|schema cache|not find|not found/i.test(m) ? "Falta criar as notas fiscais no Supabase (etapa 11)." : m);
const atualizar = () => { revalidatePath("/compras/notas"); revalidatePath("/"); };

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

export async function marcarSituacao(chave: string, situacao: "pendente" | "chegou" | "nao_recebida"): Promise<Resposta> {
  const l = await loja();
  if (!l) return { ok: false, texto: "Faça login novamente." };
  if (!["pendente", "chegou", "nao_recebida"].includes(situacao)) return { ok: false, texto: "Situação inválida." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("notas_fiscais").update({ situacao, conferida_em: situacao === "pendente" ? null : new Date().toISOString() }).eq("loja_id", l.id).eq("chave", chave);
  if (error) return { ok: false, texto: "Não foi possível salvar: " + erroTabela(error.message) };
  atualizar();
  return { ok: true, texto: "Salvo." };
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
  const supabase = await supabaseServidor();
  const { data: n, error } = await supabase.from("notas_fiscais").select("*").eq("loja_id", l.id).eq("chave", chave).maybeSingle();
  if (error || !n) return { ok: false, texto: error ? erroTabela(error.message) : "Nota não encontrada." };
  const parcelas = (n.parcelas ?? []) as Parcela[];
  if (!parcelas.length) return { ok: false, texto: "Essa nota não traz vencimento: lance em Boletos à mão." };
  const { data: ja } = await supabase.from("boletos").select("id").eq("loja_id", l.id).eq("documento", n.numero).limit(1);
  if (ja?.length) return { ok: false, texto: "Já existe boleto com o número dessa nota." };
  const { data: nome } = await supabase.from("fornecedores_cnpj").select("nome").eq("loja_id", l.id).eq("cnpj", n.cnpj_emitente).maybeSingle();
  const fornecedor = String(nome?.nome ?? n.fantasia ?? n.emitente).toUpperCase();
  const { error: e2 } = await supabase.from("boletos").insert(parcelas.map((p, i) => ({
    loja_id: l.id, fornecedor, documento: n.numero, vencimento: p.vencimento, valor: p.valor, forma: "Boleto",
    observacao: `NF-e ${n.numero}${parcelas.length > 1 ? `, parcela ${i + 1}/${parcelas.length}` : ""} (lançada pelo XML)`,
  })));
  if (e2) return { ok: false, texto: "Não foi possível lançar: " + e2.message };
  await supabase.from("notas_fiscais").update({ situacao: "chegou", conferida_em: new Date().toISOString() }).eq("loja_id", l.id).eq("chave", chave);
  revalidatePath("/boletos");
  atualizar();
  return { ok: true, texto: `${parcelas.length} parcela${parcelas.length > 1 ? "s lançadas" : " lançada"} em Boletos.` };
}
