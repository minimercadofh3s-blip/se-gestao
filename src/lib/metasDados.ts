import "server-only";
// Metas do mês e previsão guardada da semana, no Supabase (tabelas da etapa 15).
// Se a tabela ainda não existe, devolve `falta: true` para a tela explicar como criar (nunca quebra a página).
import { supabaseServidor } from "./supabase/servidor";
import type { Metas } from "./metas";
import type { PrevistoGuardado } from "./capacidade";

// Tabela que não existe ou sem permissão (o "grant" para os usuários do site): os dois pedem um passo no Supabase.
const semTabela = (msg: string) => /does not exist|schema cache|permission denied/i.test(msg);

export async function metasDoMes(lojaId: string, mes: string): Promise<{ metas: Metas | null; falta?: boolean }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("metas_mes").select("foco, valores").eq("loja_id", lojaId).eq("mes", mes).maybeSingle();
  if (error) return { metas: null, falta: semTabela(error.message) };
  return { metas: data ? { foco: data.foco ?? "", valores: (data.valores ?? {}) as Metas["valores"] } : null };
}

/** Guarda a previsão da semana na primeira vez que ela é calculada (depois não muda: é o "previsto"). */
export async function guardarPrevisaoSemana(lojaId: string, semana: string, previsto: PrevistoGuardado) {
  const supabase = await supabaseServidor();
  await supabase.from("previsao_semana").upsert({ loja_id: lojaId, semana, previsto }, { onConflict: "loja_id,semana", ignoreDuplicates: true });
}

export async function previsoesGuardadas(lojaId: string, de: string): Promise<Map<string, PrevistoGuardado>> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("previsao_semana").select("semana, previsto").eq("loja_id", lojaId).gte("semana", de);
  return new Map((data ?? []).map((r) => [r.semana as string, r.previsto as PrevistoGuardado]));
}
