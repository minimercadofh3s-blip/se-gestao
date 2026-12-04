"use server";
// Ações do Banco que gravam no banco de dados: fechamento de caixa do dia.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";

export type Resultado = { ok: boolean; erro?: string; data?: string };

const CAMPOS = ["dinheiro", "debito", "credito", "alimentacao", "convenio", "pix", "venda_sistema", "sangria", "compras", "custo_fixo", "conta_variavel"] as const;

/** Grava o fechamento de um dia (se o dia já tem fechamento, substitui). */
export async function salvarFechamento(_antes: Resultado | null, form: FormData): Promise<Resultado> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const data = String(form.get("data") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: "Informe a data do fechamento." };
  if (data > hojeISO()) return { ok: false, erro: "Não dá para lançar fechamento de um dia que ainda não chegou." };

  const valores: Record<string, number> = {};
  for (const c of CAMPOS) {
    const txt = String(form.get(c) ?? "").trim();
    const v = txt ? lerValor(txt) : 0;
    if (!Number.isFinite(v) || v < 0) return { ok: false, erro: "Confira os valores: use números como 1.234,56." };
    valores[c] = v;
  }
  if (!Object.values(valores).some((v) => v > 0)) return { ok: false, erro: "Preencha pelo menos um valor." };
  const observacao = String(form.get("observacao") ?? "").trim();

  const supabase = await supabaseServidor();
  const linha = { loja_id: sessao.loja.id, data, ...valores, observacao: observacao || null };
  let { error } = await supabase.from("fechamentos").upsert({ ...linha, origem: "site" }, { onConflict: "loja_id,data" });
  // Antes da etapa 5 a coluna "origem" ainda não existe: grava sem ela.
  if (error && /origem/.test(error.message))
    ({ error } = await supabase.from("fechamentos").upsert(linha, { onConflict: "loja_id,data" }));
  if (error)
    return { ok: false, erro: /fechamentos|compras|custo_fixo|conta_variavel|origem/.test(error.message) ? "Falta atualizar o banco de dados (etapas 3, 4 e 5 no Supabase)." : "Não foi possível salvar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true, data };
}
