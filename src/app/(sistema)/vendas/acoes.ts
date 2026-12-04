"use server";
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { lerPlanilhaFluxo, type ResultadoLeitura } from "@/lib/planilhas/sincronizar";

/** Botão "Atualizar da planilha": lê a planilha Fluxo de Caixa agora. */
export async function atualizarDaPlanilha(): Promise<ResultadoLeitura> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, mensagem: "Faça login novamente." };
  const r = await lerPlanilhaFluxo(sessao.loja.id);
  revalidatePath("/", "layout");
  return r;
}
