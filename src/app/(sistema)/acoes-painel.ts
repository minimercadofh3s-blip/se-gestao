"use server";
// Ações do Painel que gravam no banco.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { RETIRADA, TAXA_ANTECIPACAO } from "@/lib/categorias";

export type Resultado = { ok: boolean; erro?: string };

/** Grava o saldo do banco de um dia (se já existe saldo nesse dia, substitui). */
export async function salvarSaldo(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const data = String(form.get("data") ?? "");
  const textoSaldo = String(form.get("saldo") ?? "").trim();
  const saldo = lerValor(textoSaldo);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: "Informe a data do saldo." };
  if (data > hojeISO()) return { ok: false, erro: "A data do saldo não pode ser depois de hoje." };
  if (!textoSaldo || !Number.isFinite(saldo)) return { ok: false, erro: "Informe o saldo, por exemplo 1.561,00 (use - na frente se estiver negativo)." };

  const supabase = await supabaseServidor();
  const { error } = await supabase
    .from("saldos_banco")
    .upsert({ loja_id: sessao.loja.id, data, saldo }, { onConflict: "loja_id,data" });
  if (error)
    return { ok: false, erro: /saldos_banco/.test(error.message) ? "Falta criar a tabela do saldo no banco de dados (etapa 2)." : "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Antecipação do crédito: grava a antecipação (o líquido entra na conta no dia) e lança a taxa como despesa paga
 *  (Financeiro › Taxas de cartão, forma Cartão: não sai da conta de novo, só vai para a DRE). */
export async function salvarAntecipacao(_antes: (Resultado & { id?: string }) | null, form: FormData): Promise<Resultado & { id?: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const data = String(form.get("data") ?? "");
  const bruto = lerValor(String(form.get("bruto") ?? ""));
  const liquido = lerValor(String(form.get("liquido") ?? ""));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeISO()) return { ok: false, erro: "Informe a data da antecipação (hoje ou antes)." };
  if (!(bruto > 0)) return { ok: false, erro: "Informe o valor bruto antecipado, por exemplo 15.917,90." };
  if (!(liquido > 0) || liquido > bruto) return { ok: false, erro: "Informe quanto caiu no Itaú (menor que o bruto)." };
  const taxa = Math.round((bruto - liquido) * 100) / 100, pct = Math.round((taxa / bruto) * 1e6) / 1e4;
  const supabase = await supabaseServidor();
  let boletoTaxa: string | null = null;
  if (taxa > 0) {
    const { data: b } = await supabase.from("boletos").insert({
      loja_id: sessao.loja.id, fornecedor: TAXA_ANTECIPACAO, documento: null, vencimento: data, valor: taxa, forma: "Cartão",
      pago: true, pago_em: data, categoria: "Financeiro", conta: "Taxas de cartão", competencia: data.slice(0, 7) + "-01",
      observacao: `Taxa da antecipação do crédito: ${pct.toFixed(2).replace(".", ",")}% sobre R$ ${bruto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} (lançada no Painel)`,
    }).select("id").single();
    boletoTaxa = b?.id ? String(b.id) : null;
  }
  const { data: a, error } = await supabase.from("antecipacoes").insert({ loja_id: sessao.loja.id, data, bruto, liquido, taxa_pct: pct, boleto_taxa: boletoTaxa }).select("id").single();
  if (error || !a) {
    if (boletoTaxa) await supabase.from("boletos").delete().eq("id", boletoTaxa).eq("loja_id", sessao.loja.id);
    return { ok: false, erro: error && /antecipacoes/.test(error.message) ? "Falta rodar a etapa 21 do banco de dados no Supabase." : "Não foi possível salvar" + (error ? ": " + error.message : ".") };
  }
  revalidatePath("/", "layout");
  return { ok: true, id: String(a.id) };
}

/** Desfaz uma antecipação lançada (e a taxa que foi para Boletos). */
export async function apagarAntecipacao(id: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { data: a } = await supabase.from("antecipacoes").select("boleto_taxa").eq("id", id).eq("loja_id", sessao.loja.id).maybeSingle();
  const { error } = await supabase.from("antecipacoes").delete().eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: "Não foi possível desfazer: " + error.message };
  if (a?.boleto_taxa) await supabase.from("boletos").delete().eq("id", a.boleto_taxa).eq("loja_id", sessao.loja.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Depósito do dinheiro da loja no Itaú: sai do Dinheiro da loja e entra na Conta da empresa no dia. */
export async function salvarDeposito(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const data = String(form.get("data") ?? "");
  const valor = lerValor(String(form.get("valor") ?? ""));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeISO()) return { ok: false, erro: "Informe a data do depósito (hoje ou antes)." };
  if (!(valor > 0)) return { ok: false, erro: "Informe o valor depositado, por exemplo 1.500,00." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("depositos").insert({ loja_id: sessao.loja.id, data, valor });
  if (error) return { ok: false, erro: /depositos/.test(error.message) ? "Falta rodar a etapa 22 do banco de dados no Supabase." : "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Desfaz um depósito lançado. */
export async function apagarDeposito(id: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("depositos").delete().eq("id", id).eq("loja_id", sessao.loja.id);
  if (error) return { ok: false, erro: "Não foi possível desfazer: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Retirada pessoal / pró-labore: sai da conta da empresa (Pix) ou do dinheiro da loja (forma Dinheiro),
 *  e fica fora da DRE (não é despesa da loja). Aparece em Boletos como "RETIRADA PESSOAL". */
export async function salvarRetirada(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const data = String(form.get("data") ?? "");
  const valor = lerValor(String(form.get("valor") ?? ""));
  const obs = String(form.get("obs") ?? "").trim().slice(0, 200);
  const dinheiro = String(form.get("origem") ?? "") === "dinheiro";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeISO()) return { ok: false, erro: "Informe a data da retirada (hoje ou antes)." };
  if (!(valor > 0)) return { ok: false, erro: "Informe o valor retirado, por exemplo 2.000,00." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("boletos").insert({
    loja_id: sessao.loja.id, fornecedor: RETIRADA, documento: null, vencimento: data, valor, forma: dinheiro ? "Dinheiro" : "Pix",
    pago: true, pago_em: data, categoria: "Outras despesas", conta: "Retirada pessoal", competencia: data.slice(0, 7) + "-01",
    observacao: `Retirada pessoal / pró-labore, ${dinheiro ? "do dinheiro da loja" : "da conta (Pix)"} (lançada no Painel; fora da DRE)` + (obs ? " · " + obs : ""),
  });
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Desfaz uma retirada pessoal lançada. */
export async function apagarRetirada(id: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("boletos").delete().eq("id", id).eq("loja_id", sessao.loja.id).eq("fornecedor", RETIRADA);
  if (error) return { ok: false, erro: "Não foi possível desfazer: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
