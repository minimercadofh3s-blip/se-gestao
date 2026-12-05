"use server";
// Checklist: o gestor marca um bloco como feito (com a resposta) ou desfaz.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";

export type Resultado = { ok: boolean; erro?: string };

export async function responderItem(item: string, feito: boolean, resposta: string): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!/^[a-z]{3,20}$/.test(item)) return { ok: false, erro: "Item inválido." };
  const supabase = await supabaseServidor();
  const dia = hojeISO();
  const { error } = feito
    ? await supabase.from("checklist_respostas").upsert(
      { loja_id: sessao.loja.id, dia, item, feito: true, resposta: resposta.trim().slice(0, 1000), por: sessao.email, em: new Date().toISOString() },
      { onConflict: "loja_id,dia,item" })
    : await supabase.from("checklist_respostas").delete().eq("loja_id", sessao.loja.id).eq("dia", dia).eq("item", item);
  if (error) return { ok: false, erro: /checklist_respostas/.test(error.message) ? "Falta criar a tabela do checklist no banco de dados (etapa 13)." : "Não foi possível salvar: " + error.message };
  revalidatePath("/checklist");
  revalidatePath("/");
  return { ok: true };
}
