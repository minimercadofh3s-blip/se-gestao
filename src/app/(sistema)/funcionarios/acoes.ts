"use server";
// Grava a data de admissão e as férias já tiradas de cada funcionário (só dono e gerente).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";

export type Resposta = { ok: boolean; texto: string };

export async function salvarDatas(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, texto: "Faça login novamente." };
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return { ok: false, texto: "Só o dono e o gerente podem alterar." };
  const nomes = form.getAll("nome").map(String);
  const linhas = [];
  for (let i = 0; i < nomes.length; i++) {
    const admissao = String(form.getAll("admissao")[i] ?? "").trim();
    const ferias = Number(String(form.getAll("ferias")[i] ?? "0").trim() || "0");
    if (admissao && !/^\d{4}-\d{2}-\d{2}$/.test(admissao)) return { ok: false, texto: `Data de admissão de ${nomes[i]} está errada.` };
    if (!Number.isInteger(ferias) || ferias < 0 || ferias > 50) return { ok: false, texto: `Férias tiradas de ${nomes[i]}: use um número inteiro.` };
    linhas.push({ loja_id: sessao.loja.id, nome: nomes[i], admissao: admissao || null, ferias_tiradas: ferias });
  }
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("funcionarios_datas").upsert(linhas, { onConflict: "loja_id,nome" });
  if (error) return { ok: false, texto: /funcionarios_datas|sou_gestor/.test(error.message) ? "Falta criar a tabela no Supabase (etapa 7)." : "Não foi possível salvar: " + error.message };
  revalidatePath("/funcionarios", "layout");
  return { ok: true, texto: "Datas salvas." };
}
