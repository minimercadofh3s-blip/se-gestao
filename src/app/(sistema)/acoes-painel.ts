"use server";
// Ações do Painel que gravam no banco.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";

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
