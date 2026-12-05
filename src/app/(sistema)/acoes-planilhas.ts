"use server";
// Ações das planilhas do Google: ler agora e ligar a planilha de compras de um mês novo.
import { revalidatePath, updateTag } from "next/cache";
import { TAG_PLANILHAS } from "@/lib/planilhas/google";
import { lojaAtual } from "@/lib/dados";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lerPlanilhas, type ResultadoLeitura } from "@/lib/planilhas/sincronizar";
import { esquecerRoteiro } from "@/lib/planilhas/teto";
import { esquecerConciliacao } from "@/lib/planilhas/conciliacao";
import { esquecerComparativo } from "@/lib/planilhas/comparativo";
import { esquecerPainel } from "@/lib/planilhas/painel";
import { esquecerDre } from "@/lib/planilhas/dre";
import { esquecerInventario } from "@/lib/planilhas/inventario";
import { esquecerSemanas } from "@/lib/planilhas/semanaCompras";

/** Botão "Atualizar das planilhas": lê todas as planilhas ligadas agora. */
export async function atualizarDasPlanilhas(): Promise<ResultadoLeitura> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, mensagem: "Faça login novamente." };
  esquecerRoteiro();
  esquecerConciliacao();
  esquecerComparativo();
  esquecerPainel();
  esquecerDre();
  esquecerInventario();
  esquecerSemanas();
  updateTag(TAG_PLANILHAS);
  const r = await lerPlanilhas(sessao.loja.id);
  revalidatePath("/", "layout");
  return r;
}

/** Liga a planilha "Compras Santo André <mês>" de um mês (cola o link da planilha). */
export async function ligarPlanilhaCompras(_antes: ResultadoLeitura | null, form: FormData): Promise<ResultadoLeitura> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, mensagem: "Faça login novamente." };
  const mes = String(form.get("mes") ?? "");
  const link = String(form.get("link") ?? "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { ok: false, mensagem: "Escolha o mês da planilha." };
  const id = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(link)?.[1] ?? (/^[A-Za-z0-9_-]{25,}$/.test(link) ? link : null);
  if (!id) return { ok: false, mensagem: "Cole o link da planilha (o endereço que aparece no navegador quando ela está aberta)." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("planilhas_loja")
    .upsert({ loja_id: sessao.loja.id, tipo: "compras-" + mes, planilha_id: id }, { onConflict: "loja_id,tipo" });
  if (error) return { ok: false, mensagem: /tipo_check|permission|policy/.test(error.message) ? "Falta rodar no Supabase o arquivo novo do banco de dados." : "Não foi possível ligar: " + error.message };
  const r = await lerPlanilhas(sessao.loja.id);
  revalidatePath("/", "layout");
  return { ok: r.ok, mensagem: "Planilha ligada. " + r.mensagem };
}
