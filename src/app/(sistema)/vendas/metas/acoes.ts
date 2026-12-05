"use server";
// Grava as metas do mês (só dono e gerente; o banco também confere).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { lerValor } from "@/lib/valor";
import { FOCOS, INFO_META, ORDEM, type ChaveMeta } from "@/lib/metas";

export type Resultado = { ok: boolean; erro?: string };

export async function salvarMetas(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente definem as metas." };
  const mes = String(form.get("mes") ?? "");
  if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, erro: "Mês inválido." };
  const foco = String(form.get("foco") ?? "");
  if (foco && !FOCOS.some((f) => f.id === foco)) return { ok: false, erro: "Escolha o foco do mês." };

  const valores: Partial<Record<ChaveMeta, number>> = {};
  for (const c of ORDEM) {
    const txt = String(form.get(c) ?? "").replace("%", "").trim();
    if (!txt) continue;
    const n = lerValor(txt);
    if (!Number.isFinite(n) || n < 0) return { ok: false, erro: `Confira o valor de "${INFO_META[c].nome}".` };
    valores[c] = INFO_META[c].tipo === "%" ? n / 100 : n;
  }

  const supabase = await supabaseServidor();
  const { error } = await supabase.from("metas_mes").upsert(
    { loja_id: sessao.loja.id, mes, foco, valores, por: sessao.email, atualizado: new Date().toISOString() },
    { onConflict: "loja_id,mes" },
  );
  if (error) return { ok: false, erro: /metas_mes|schema cache/.test(error.message) ? "Falta criar a tabela de metas no banco de dados (etapa 15). Veja o aviso no topo desta tela." : "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
