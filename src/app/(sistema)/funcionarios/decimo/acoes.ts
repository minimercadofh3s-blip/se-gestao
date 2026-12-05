"use server";
// 13º salário: grava quanto foi pago na 1ª parcela e as datas de pagamento. Só dono e gerente (LGPD).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";

export type Resposta = { ok: boolean; texto: string };
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function salvarDecimo(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, texto: "Faça login novamente." };
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return { ok: false, texto: "Só o dono e o gerente podem mexer no 13º." };
  const ano = Number(form.get("ano")), nome = String(form.get("nome") ?? "");
  if (!Number.isInteger(ano) || ano < 2020 || ano > 2100 || !nome) return { ok: false, texto: "Ano inválido." };
  const t = String(form.get("primeira") ?? "").trim().replace(/\s/g, "");
  const primeira = t ? Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t) : 0;
  if (!Number.isFinite(primeira) || primeira < 0) return { ok: false, texto: "Valor da 1ª parcela inválido." };
  const data = (k: string) => { const s = String(form.get(k) ?? ""); return DATA.test(s) ? s : null; };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("decimo_terceiro").upsert({
    loja_id: sessao.loja.id, ano, nome, primeira: Math.round(primeira * 100) / 100,
    primeira_paga_em: data("primeira_paga_em"), segunda_paga_em: data("segunda_paga_em"),
  }, { onConflict: "loja_id,ano,nome" });
  if (error) return { ok: false, texto: /decimo_terceiro|not found|schema cache/i.test(error.message) ? "Falta criar o 13º no Supabase (etapa 10)." : "Não foi possível salvar: " + error.message };
  revalidatePath("/funcionarios/decimo");
  revalidatePath("/");
  return { ok: true, texto: "Salvo." };
}
