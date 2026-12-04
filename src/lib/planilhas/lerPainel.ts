// Lê a planilha "Relatórios e Painel – Mercado Esperança": Margem Diária, Alertas de Margem, Curva ABC e Estoque Parado.
import type { Celula } from "./google";
import { lerData, normal } from "./lerCompras";
import { numero } from "./lerComparativo";

export type MargemDia = { data: string; venda: number; custo: number | null; margemSistema: number | null; vendaConfiavel: number | null; margemReal: number | null; vendaSemCusto: number | null; custoErrado: number | null; abaixoMeta: number | null; obs: string };
export type Alerta = { data: string; hora: string; id: string; produto: string; custo: number | null; preco: number | null; margem: number | null; tipo: string; status: string };
export type ItemAbc = { pos: number | null; id: string; produto: string; un: string; qtde: number | null; custo: number | null; venda: number | null; pctVenda: number | null; pctAcum: number | null; classe: string; margem: number | null; cadastro: string };
export type ItemParado = { id: string; produto: string; categoria: string; un: string; qtdComprada: number | null; valorComprado: number | null; entradas: number | null; fornecedor: string; qtdVendida: number | null; valorVendido: number | null; estoque: number | null; preco: number | null; situacao: string; parecido: string };
export type Painel = { margem: MargemDia[]; alertas: Alerta[]; abc: ItemAbc[]; abcResto: ItemAbc | null; parado: { titulo: string; resumo: string; itens: ItemParado[] } };

const texto = (v: Celula) => (v == null ? "" : String(v).trim());
/** Percentual: número da planilha já vem em fração (0,152); texto "15,2%" vira 0,152. */
export function fracao(v: Celula): number | null {
  if (typeof v === "string" && v.includes("%")) { const n = numero(v); return n == null ? null : n / 100; }
  return numero(v);
}
const idTxt = (v: Celula) => texto(v).replace(/\./g, "");

export function lerMargemDiaria(linhas: Celula[][]): MargemDia[] {
  const out: MargemDia[] = [];
  for (const l of linhas.slice(1)) {
    const data = lerData(l[0]); const venda = numero(l[1]);
    if (!data || venda == null) continue;
    out.push({ data, venda, custo: numero(l[2]), margemSistema: fracao(l[3]), vendaConfiavel: numero(l[4]), margemReal: fracao(l[5]), vendaSemCusto: numero(l[6]), custoErrado: numero(l[7]), abaixoMeta: numero(l[8]), obs: texto(l[9]) });
  }
  // um registro por dia (o último que aparece na planilha vale)
  return [...new Map(out.map((m) => [m.data, m])).values()].sort((a, b) => (a.data < b.data ? -1 : 1));
}

export function lerAlertas(linhas: Celula[][]): Alerta[] {
  const out: Alerta[] = [];
  for (const l of linhas.slice(1)) {
    const data = lerData(l[0]); const produto = texto(l[3]);
    if (!data || !produto) continue;
    out.push({ data, hora: texto(l[1]), id: idTxt(l[2]), produto, custo: numero(l[4]), preco: numero(l[5]), margem: fracao(l[6]), tipo: texto(l[7]), status: texto(l[8]) });
  }
  return out;
}

export function lerAbc(linhas: Celula[][]): { abc: ItemAbc[]; abcResto: ItemAbc | null } {
  const abc: ItemAbc[] = []; let abcResto: ItemAbc | null = null;
  for (const l of linhas.slice(1)) {
    const produto = texto(l[2]);
    if (!produto) continue;
    const item: ItemAbc = { pos: numero(l[0]), id: idTxt(l[1]), produto, un: texto(l[3]), qtde: numero(l[4]), custo: numero(l[5]), venda: numero(l[6]), pctVenda: fracao(l[7]), pctAcum: fracao(l[8]), classe: texto(l[9]), margem: fracao(l[10]), cadastro: texto(l[11]) };
    if (item.pos == null && normal(produto).startsWith("DEMAIS")) abcResto = item;
    else if (item.pos != null) abc.push(item);
  }
  return { abc, abcResto };
}

export function lerEstoqueParado(linhas: Celula[][]): Painel["parado"] {
  const ini = linhas.findIndex((l) => normal(l[0]) === "ID");
  const itens: ItemParado[] = [];
  for (const l of linhas.slice(ini + 1)) {
    const produto = texto(l[1]);
    if (ini < 0 || !produto) continue;
    itens.push({ id: idTxt(l[0]), produto, categoria: texto(l[2]), un: texto(l[3]), qtdComprada: numero(l[4]), valorComprado: numero(l[5]), entradas: numero(l[6]), fornecedor: texto(l[7]), qtdVendida: numero(l[8]), valorVendido: numero(l[9]), estoque: numero(l[10]), preco: numero(l[11]), situacao: texto(l[12]), parecido: texto(l[13]) });
  }
  return { titulo: texto(linhas[0]?.[0]), resumo: texto(linhas[1]?.[0]), itens };
}
