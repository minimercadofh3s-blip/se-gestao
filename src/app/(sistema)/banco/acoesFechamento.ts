"use server";
// Fechamento Caixa: grava o fechamento do dia digitado na tela guiada (no site e na planilha Fluxo, com os comentários).
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { planilhaDoFluxo } from "@/lib/planilhas/sincronizar";
import { espelharFechamento, type CampoNota } from "@/lib/planilhas/espelharFluxo";

export type Existente = { temVenda: boolean } | null;

/** Se o dia já tem fechamento com venda lançada (para avisar antes de substituir). */
export async function fechamentoDoDia(data: string): Promise<Existente> {
  const sessao = await lojaAtual();
  if (!sessao?.loja || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const supabase = await supabaseServidor();
  const { data: f } = await supabase.from("fechamentos").select("venda_sistema").eq("loja_id", sessao.loja.id).eq("data", data).maybeSingle();
  return f ? { temVenda: Number(f.venda_sistema) > 0 } : null;
}

export type Pedido = {
  data: string;
  valores: Record<"dinheiro" | "debito" | "credito" | "alimentacao" | "convenio" | "pix" | "venda_sistema" | "sangria" | "conta_variavel", number>;
  notas: Partial<Record<CampoNota, string>>;
};
export type Salvo = { ok: boolean; erro?: string; aviso?: string };

const ROTULO: Record<CampoNota, string> = {
  venda_sistema: "Venda do sistema", dinheiro: "Dinheiro", debito: "Débito", credito: "Crédito", alimentacao: "Alimentação",
  convenio: "Convênio", pix: "Pix", sangria: "Sangria", conta_variavel: "Conta variável", diferenca: "Diferença",
};

export async function salvarFechamentoCaixa(p: Pedido): Promise<Salvo> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return { ok: false, erro: "Informe a data do fechamento." };
  if (p.data > hojeISO()) return { ok: false, erro: "Não dá para lançar fechamento de um dia que ainda não chegou." };
  for (const v of Object.values(p.valores)) if (!Number.isFinite(v) || v < 0) return { ok: false, erro: "Confira os valores: nenhum pode ser negativo." };
  if (!p.valores.venda_sistema) return { ok: false, erro: "Falta a venda do sistema (total da sessão)." };

  const lojaId = sessao.loja.id;
  const supabase = await supabaseServidor();
  const { data: antes } = await supabase.from("fechamentos").select("compras, custo_fixo").eq("loja_id", lojaId).eq("data", p.data).maybeSingle();
  const observacao = (Object.keys(ROTULO) as CampoNota[]).filter((k) => p.notas[k]?.trim()).map((k) => `【${ROTULO[k]}】 ${p.notas[k]!.trim()}`).join("\n\n");
  const linha = {
    loja_id: lojaId, data: p.data, ...p.valores, compras: Number(antes?.compras ?? 0), custo_fixo: Number(antes?.custo_fixo ?? 0),
    observacao: observacao.slice(0, 8000) || null, origem: "site",
  };
  const { error } = await supabase.from("fechamentos").upsert(linha, { onConflict: "loja_id,data" });
  if (error) return { ok: false, erro: "Não foi possível salvar: " + error.message };

  // Espelho na planilha Fluxo de Caixa (valores + comentário em cada célula)
  let aviso = "";
  const fluxo = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? await planilhaDoFluxo(lojaId).catch(() => null) : null;
  if (fluxo) {
    try {
      const r = await espelharFechamento(fluxo.planilha_id, p.data, p.valores, p.notas);
      aviso = r.msg;
      if (r.planilha)
        await supabase.from("fechamentos").update({ ...r.planilha.valores, hash_planilha: r.planilha.hash }).eq("loja_id", lojaId).eq("data", p.data);
    } catch (e) {
      aviso = "salvo no site, mas a planilha não foi atualizada: " + (e instanceof Error ? e.message : "erro");
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, aviso };
}
