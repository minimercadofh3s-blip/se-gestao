"use server";
// Ações de Boletos que gravam no banco. Cada uma confere o login de novo no servidor;
// as regras de acesso do banco garantem que só se altera boleto da própria loja.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";

export type Resultado = { ok: boolean; erro?: string };

const FORMAS = ["Boleto", "Pix", "Sangria", "Dinheiro"];

/** "1.234,56" ou "1234.56" → 1234.56 */
function lerValor(txt: string): number {
  const t = txt.replace(/[R$\s]/g, "");
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Math.round(n * 100) / 100;
}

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
  revalidatePath("/boletos");
  return { ok: true };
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
    .select("id");
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };
  if (!data?.length) return { ok: false, erro: "Boleto não encontrado." };
  revalidatePath("/boletos");
  return { ok: true };
}
