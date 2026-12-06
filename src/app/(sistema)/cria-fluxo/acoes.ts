"use server";
// Cria Fluxo: grava os parâmetros (só dono e gerente; o banco também confere).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";

export type Resultado = { ok: boolean; erro?: string };

function numero(form: FormData, campo: string, nome: string, opcional = false): number | null | string {
  const txt = String(form.get(campo) ?? "").replace("%", "").trim();
  if (!txt) return opcional ? null : `Informe ${nome}.`;
  const n = lerValor(txt);
  if (!Number.isFinite(n)) return `Confira ${nome}.`;
  return n;
}

export async function salvarParametros(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return { ok: false, erro: "Só o dono ou o gerente alteram os parâmetros." };

  const abertura = String(form.get("abertura") ?? "").trim() || null;
  if (abertura && !/^\d{4}-\d{2}-\d{2}$/.test(abertura)) return { ok: false, erro: "Confira a data de abertura." };
  if (abertura && abertura > hojeISO()) return { ok: false, erro: "A data de abertura não pode ser depois de hoje." };
  const vals = {
    saldo: numero(form, "saldo_banco", "o saldo bancário", true),
    caixa: numero(form, "caixa_fisico", "o caixa físico", true),
    pct: numero(form, "pct_meta", "a meta de geração (% da venda)"),
    pro: numero(form, "prolabore_semana", "o pró-labore por semana"),
    rmin: numero(form, "reserva_min", "a reserva mínima"),
    rseg: numero(form, "reserva_seg", "a reserva de segurança"),
  };
  for (const v of Object.values(vals)) if (typeof v === "string") return { ok: false, erro: v };
  const n = vals as Record<keyof typeof vals, number | null>;
  if (n.pct! < 0 || n.pct! > 50) return { ok: false, erro: "A meta de geração deve ficar entre 0% e 50% da venda." };
  if (n.pro! < 0 || n.rmin! < 0 || n.rseg! < 0) return { ok: false, erro: "Pró-labore e reservas não podem ser negativos." };
  if (n.rseg! < n.rmin!) return { ok: false, erro: "A reserva de segurança deve ser maior que a reserva mínima." };
  if (abertura && n.saldo == null) return { ok: false, erro: "Informe o saldo bancário da data de abertura." };

  const supabase = await supabaseServidor();
  const { error } = await supabase.from("cria_fluxo_config").upsert({
    loja_id: sessao.loja.id, abertura, saldo_banco: n.saldo, caixa_fisico: n.caixa,
    pct_meta: n.pct! / 100, prolabore_semana: n.pro, reserva_min: n.rmin, reserva_seg: n.rseg,
    por: sessao.email, atualizado: new Date().toISOString(),
  }, { onConflict: "loja_id" });
  if (error) return { ok: false, erro: /cria_fluxo_config|schema cache/.test(error.message) ? "Falta criar as tabelas do Cria Fluxo no banco de dados (etapa 16). Veja o aviso no topo desta tela." : "Não foi possível salvar: " + error.message };

  // O saldo de abertura também vale como saldo do Itaú daquele dia (a previsão parte dele).
  if (abertura && n.saldo != null) {
    await supabase.from("saldos_banco").upsert({ loja_id: sessao.loja.id, data: abertura, saldo: n.saldo }, { onConflict: "loja_id,data" });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
