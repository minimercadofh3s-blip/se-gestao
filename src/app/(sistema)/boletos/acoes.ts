"use server";
// Ações de Boletos que gravam no banco. Cada uma confere o login de novo no servidor;
// as regras de acesso do banco garantem que só se altera boleto da própria loja.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { acrescentarBoletoNaPlanilha, marcarPagoNaPlanilha } from "@/lib/planilhas/espelhar";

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
  const observacao = String(form.get("observacao") ?? "").trim();

  if (!fornecedor) return { ok: false, erro: "Informe o fornecedor." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return { ok: false, erro: "Informe a data de vencimento." };
  if (!(valor > 0)) return { ok: false, erro: "Informe um valor maior que zero, por exemplo 1.234,56." };
  if (!FORMAS.includes(forma)) return { ok: false, erro: "Forma de pagamento inválida." };

  const supabase = await supabaseServidor();
  const { error } = await supabase.from("boletos").insert({
    loja_id: sessao.loja.id, fornecedor, documento: documento || null, vencimento, valor, forma, observacao: observacao || null,
  });
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  // Por enquanto, a planilha de Compras continua sendo atualizada junto (BASE DE NOTAS)
  const aviso = await acrescentarBoletoNaPlanilha(sessao.loja.id, { fornecedor, documento: documento || null, valor, vencimento, forma, observacao, hoje: hojeISO() });
  revalidatePath("/boletos");
  return { ok: true, aviso: aviso || undefined };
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
  return { ok: true, aviso: aviso || undefined };
}
