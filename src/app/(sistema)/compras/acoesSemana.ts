"use server";
// Compras › Semana: muda o dia da compra lançada à mão em Boletos (o dia em que entra na grade da semana).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { esquecerSemanas } from "@/lib/planilhas/semanaCompras";

export async function mudarDiaDaCompra(id: string, data: string): Promise<{ ok: boolean; texto: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, texto: "Faça login novamente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeISO()) return { ok: false, texto: "Escolha uma data até hoje." };
  const supabase = await supabaseServidor();
  // A grade usa o dia do lançamento (criado_em) para compra a prazo lançada à mão: é ele que muda.
  const { data: r, error } = await supabase.from("boletos").update({ criado_em: `${data}T12:00:00-03:00` })
    .eq("loja_id", sessao.loja.id).eq("id", id).select("id");
  if (error || !r?.length) return { ok: false, texto: "Não foi possível salvar" + (error ? ": " + error.message : ".") };
  esquecerSemanas();
  revalidatePath("/compras");
  return { ok: true, texto: `Chegou em ${data.slice(8, 10)}/${data.slice(5, 7)}.` };
}
