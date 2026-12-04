// Lê a planilha "Inventário Rotativo": abas Cronograma, Contagem e Como contar.
import type { Celula } from "./google";
import { lerData, normal } from "./lerCompras";
import { numero } from "./lerComparativo";

export type SetorInv = { dia: string; data: string | null; setor: string; oQue: string; contados: number; lancados: number; concluido: boolean; obs: string };
export type ItemContado = { data: string | null; setor: string; codigo: string; produto: string; prateleira: number | null; deposito: number | null; total: number | null; un: string; quem: string; lancado: boolean; obs: string };
export type Inventario = { titulo: string; setores: SetorInv[]; itens: ItemContado[]; regras: [string, string][] };

const texto = (v: Celula) => (v == null ? "" : String(v).trim());
const sim = (v: Celula) => v === true || ["TRUE", "SIM", "VERDADEIRO", "X"].includes(normal(v));

export function lerCronograma(linhas: Celula[][]): SetorInv[] {
  const out: SetorInv[] = [];
  for (const l of linhas.slice(1)) {
    const setor = texto(l[2]);
    if (!setor || normal(l[0]) === "TOTAL") continue;
    out.push({ dia: texto(l[0]), data: lerData(l[1]), setor, oQue: texto(l[3]), contados: numero(l[4]) ?? 0, lancados: numero(l[5]) ?? 0, concluido: sim(l[6]), obs: texto(l[7]) });
  }
  return out;
}

export function lerContagem(linhas: Celula[][]): ItemContado[] {
  const out: ItemContado[] = [];
  for (const l of linhas.slice(1)) {
    const produto = texto(l[3]);
    if (!produto) continue;
    const obs = texto(l[10]);
    if (/linha de exemplo/i.test(obs)) continue;
    const pr = numero(l[4]), de = numero(l[5]);
    out.push({ data: lerData(l[0]), setor: texto(l[1]), codigo: texto(l[2]), produto, prateleira: pr, deposito: de, total: numero(l[6]) ?? (pr ?? 0) + (de ?? 0), un: texto(l[7]), quem: texto(l[8]), lancado: sim(l[9]), obs });
  }
  return out;
}

export function lerComoContar(linhas: Celula[][]): [string, string][] {
  return linhas.slice(1).filter((l) => texto(l[0]) && texto(l[1])).map((l) => [texto(l[0]), texto(l[1])]);
}
