"use server";
// Estoque › Itens negativos: guardar a contagem que a loja fez (vai para a planilha; a skill ajusta no retaguarda).
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { hojeISO } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { gravarContagemNegativo } from "@/lib/planilhas/painel";

export async function salvarContagem(idProduto: string, texto: string): Promise<{ ok: boolean; erro?: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { ok: false, erro: "Faça login novamente." };
  const qtd = lerValor(texto.replace(/\s/g, ""));
  if (!Number.isFinite(qtd) || qtd < 0 || !texto.trim()) return { ok: false, erro: "Digite quanto contou (0 se não achou nenhum)." };
  try {
    await gravarContagemNegativo(sessao.loja.cnpj, idProduto, qtd, hojeISO());
  } catch (e) {
    return { ok: false, erro: "Não consegui gravar: " + (e instanceof Error ? e.message : "erro") };
  }
  revalidatePath("/estoque/negativos");
  return { ok: true };
}
