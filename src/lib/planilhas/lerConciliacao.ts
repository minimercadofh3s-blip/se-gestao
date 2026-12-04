// Lê a aba "Resumo do mês" da planilha Conciliação Bancária Itaú (uma planilha por mês).
import type { Celula } from "./google";
import { normal } from "./lerCompras";

export type SemanaConc = { semana: string; saldoInicial: number | null; entradas: number | null; saidas: number | null; saldoFinal: number | null; bate: string; previstos: number | null; pagos: number | null; abertos: string };
export type GrupoSaida = { grupo: string; tipo: string; total: number };
export type PendenciaConc = { semana: string; item: string; valor: number | null; oQueFazer: string; status: string };
export type Conciliacao = { mes: string; semanas: SemanaConc[]; grupos: GrupoSaida[]; totalSaidas: number; pendencias: PendenciaConc[] };

function numero(v: Celula): number | null {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/R\$|\s/g, "");
  if (!t || t === "-") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Linhas de uma seção: começa no título (que contém `titulo`), pula o cabeçalho e vai até a linha vazia. */
function secao(linhas: Celula[][], titulo: string): Celula[][] {
  const i = linhas.findIndex((l) => normal(l[0]).startsWith(titulo));
  if (i < 0) return [];
  const out: Celula[][] = [];
  for (const l of linhas.slice(i + 2)) {
    if (!l.some((v) => String(v ?? "").trim())) break;
    out.push(l);
  }
  return out;
}

export function lerResumoConciliacao(mes: string, linhas: Celula[][]): Conciliacao {
  const t = (v: Celula) => String(v ?? "").trim();
  const semanas = secao(linhas, "FECHAMENTO POR SEMANA").map((l) => ({
    semana: t(l[0]), saldoInicial: numero(l[1]), entradas: numero(l[2]), saidas: numero(l[3]), saldoFinal: numero(l[4]),
    bate: t(l[5]) || (numero(l[1]) === null ? t(l[1]) : ""), previstos: numero(l[6]), pagos: numero(l[7]), abertos: t(l[8]),
  }));
  const linhasGrupos = secao(linhas, "PARA ONDE FOI O DINHEIRO");
  const grupos = linhasGrupos.filter((l) => !normal(l[0]).startsWith("TOTAL")).map((l) => ({ grupo: t(l[0]), tipo: t(l[1]), total: numero(l[l.length - 1]) ?? 0 }))
    .filter((g) => g.grupo);
  const tot = linhasGrupos.find((l) => normal(l[0]).startsWith("TOTAL"));
  const pendencias = secao(linhas, "PENDENCIAS EM ABERTO").filter((l) => !normal(l[0]).startsWith("TOTAL")).map((l) => ({
    semana: t(l[0]), item: t(l[1]), valor: numero(l[2]), oQueFazer: t(l[3]), status: t(l[4]),
  }));
  return { mes, semanas, grupos, totalSaidas: tot ? numero(tot[tot.length - 1]) ?? 0 : grupos.reduce((s, g) => s + g.total, 0), pendencias };
}

/** Saídas que não aparecem como boleto no site (despesas, compra fora da planilha, pró-labore...). */
export function saidasForaDosBoletos(c: Conciliacao): number {
  return c.grupos.filter((g) => {
    const n = normal(g.grupo);
    return !n.startsWith("BOLETOS") && !(n.includes("LANCADA EM COMPRAS") && !n.includes("NAO LANCADA"));
  }).reduce((s, g) => s + g.total, 0);
}
