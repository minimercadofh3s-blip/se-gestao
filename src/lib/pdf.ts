import "server-only";
// Lê o texto de um PDF (com a posição de cada pedaço), usando a biblioteca gratuita unpdf.
import { getDocumentProxy } from "unpdf";
import { montarLinhas, type Linha } from "@/lib/holerite";

export async function linhasDoPdf(bytes: Uint8Array, primeiraPagina = 1): Promise<{ linhas: Linha[]; paginas: number }> {
  const pdf = await getDocumentProxy(bytes);
  const itens: { pagina: number; x: number; y: number; texto: string }[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const pag = await pdf.getPage(p);
    const conteudo = await pag.getTextContent();
    for (const it of conteudo.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      itens.push({ pagina: primeiraPagina + p - 1, x: it.transform[4], y: it.transform[5], texto: it.str });
    }
  }
  return { linhas: montarLinhas(itens), paginas: pdf.numPages };
}

/** Os pedaços de texto do PDF com a posição (x, y) de cada um, sem juntar em linhas. Usado para ler tabelas (DDA). */
export async function itensDoPdf(bytes: Uint8Array): Promise<{ pagina: number; x: number; y: number; texto: string }[]> {
  const pdf = await getDocumentProxy(bytes);
  const itens: { pagina: number; x: number; y: number; texto: string }[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const conteudo = await (await pdf.getPage(p)).getTextContent();
    for (const it of conteudo.items) if ("str" in it && it.str.trim()) itens.push({ pagina: p, x: it.transform[4], y: it.transform[5], texto: it.str.trim() });
  }
  return itens;
}
