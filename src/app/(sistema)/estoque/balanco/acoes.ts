"use server";
// Balanço: grava e apaga contagens na planilha do balanço.
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { hojeISO, ddmmaaaa } from "@/lib/datas";
import { acrescentarContagem, apagarContagem, editarContagem, gravarParaSistema, juntarPorProduto, lerBalanco, planilhaDoBalanco, SETORES_BALANCO, UNIDADES_BALANCO } from "@/lib/planilhas/balanco";

export async function salvarContagem(d: { setor: string; codigo: string; produto: string; qtd: number; un: string; quem: string; obs: string }): Promise<{ ok: true } | { erro: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { erro: "Entre no sistema de novo." };
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p) return { erro: "Esta loja ainda não tem planilha de balanço." };
  const codigo = d.codigo.replace(/\s/g, "").slice(0, 40), produto = d.produto.trim().slice(0, 120);
  if (!codigo && !produto) return { erro: "Tire a foto do código, digite o código ou escreva o nome do produto." };
  if (!Number.isFinite(d.qtd) || d.qtd < 0 || d.qtd > 100000) return { erro: "Confira a quantidade." };
  if (!SETORES_BALANCO.includes(d.setor)) return { erro: "Escolha o setor." };
  const un = UNIDADES_BALANCO.includes(d.un) ? d.un : "UN";
  try {
    const hora = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await acrescentarContagem(p.id, { hora, data: ddmmaaaa(hojeISO()), setor: d.setor, codigo, produto, qtd: d.qtd, un, quem: d.quem.trim().slice(0, 40), obs: d.obs.trim().slice(0, 200) });
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui gravar na planilha." };
  }
  revalidatePath("/estoque/balanco");
  return { ok: true };
}

export async function apagarLinhaBalanco(linha: number, codigo: string): Promise<{ ok: true } | { erro: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { erro: "Entre no sistema de novo." };
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p || !Number.isInteger(linha) || linha < 2) return { erro: "Linha inválida." };
  try {
    await apagarContagem(p.id, linha, codigo);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui apagar." };
  }
  revalidatePath("/estoque/balanco");
  return { ok: true };
}

export async function editarLinhaBalanco(linha: number, codigoAntes: string, d: { setor: string; codigo: string; produto: string; qtd: number; un: string; obs: string }): Promise<{ ok: true } | { erro: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { erro: "Entre no sistema de novo." };
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p || !Number.isInteger(linha) || linha < 2) return { erro: "Linha inválida." };
  const codigo = d.codigo.replace(/\s/g, "").slice(0, 40), produto = d.produto.trim().slice(0, 120);
  if (!codigo && !produto) return { erro: "Precisa do código ou do nome do produto." };
  if (!Number.isFinite(d.qtd) || d.qtd < 0 || d.qtd > 100000) return { erro: "Confira a quantidade." };
  if (!SETORES_BALANCO.includes(d.setor)) return { erro: "Escolha o setor." };
  const un = UNIDADES_BALANCO.includes(d.un) ? d.un : "UN";
  try {
    await editarContagem(p.id, linha, codigoAntes, { setor: d.setor, codigo, produto, qtd: d.qtd, un, obs: d.obs.trim().slice(0, 200) });
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui salvar a mudança." };
  }
  revalidatePath("/estoque/balanco");
  return { ok: true };
}

export async function enviarBalancoParaSistema(): Promise<{ ok: true; produtos: number } | { erro: string }> {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return { erro: "Entre no sistema de novo." };
  const p = planilhaDoBalanco(sessao.loja.cnpj);
  if (!p) return { erro: "Esta loja ainda não tem planilha de balanço." };
  try {
    const itens = await lerBalanco(p.id);
    if (!itens.length) return { erro: "Nenhum produto contado ainda." };
    const lista = juntarPorProduto(itens);
    const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
    await gravarParaSistema(p.id, lista, agora);
    revalidatePath("/estoque/balanco");
    return { ok: true, produtos: lista.length };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui preparar o envio." };
  }
}
