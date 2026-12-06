// Lê a aba "Resumo do mês" da planilha Conciliação Bancária Itaú (uma planilha por mês).
import type { Celula } from "./google";
import { normal } from "./lerCompras";

export type SemanaConc = { semana: string; saldoInicial: number | null; entradas: number | null; saidas: number | null; saldoFinal: number | null; bate: string; previstos: number | null; pagos: number | null; abertos: string };
export type GrupoSaida = { grupo: string; tipo: string; total: number };
export type PendenciaConc = { semana: string; item: string; valor: number | null; oQueFazer: string; status: string };
/** Entradas do extrato, somadas das abas das semanas (seção "3. ENTRADAS DA SEMANA"). */
export type EntradasConc = { cartoes: number; vale: number; pix: number; deposito: number; outros: number; total: number; semanas: number;
  /** Só no extrato anexado: a Cielo separa débito (DB) e crédito (CD/VC). */
  debito?: number; credito?: number };
export type Conciliacao = { mes: string; semanas: SemanaConc[]; grupos: GrupoSaida[]; totalSaidas: number; pendencias: PendenciaConc[]; entradas?: EntradasConc;
  /** Saídas que não são boleto, com o que cada uma é (respostas dadas na conciliação de cada semana). */
  respondidas?: { nome: string; oQueE: string }[] };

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

/** Soma as entradas das abas das semanas, separando por tipo (cartões Cielo, vale, PIX das vendas, depósito de dinheiro, outros). */
export function lerEntradasSemanas(abas: Celula[][][]): EntradasConc | undefined {
  const e: EntradasConc = { cartoes: 0, vale: 0, pix: 0, deposito: 0, outros: 0, total: 0, semanas: 0 };
  for (const linhas of abas) {
    const i = linhas.findIndex((l) => /^\d*\.? ?ENTRADAS DA SEMANA/.test(normal(l[0])));
    if (i < 0) continue;
    e.semanas++;
    for (const l of linhas.slice(i + 2)) {
      const n = normal(l[0]);
      if (!n) continue;
      if (n.startsWith("TOTAL")) break;
      const v = l.slice(1).map(numero).filter((x): x is number => x != null).at(-1) ?? 0;
      if (n.includes("VALE")) e.vale += v;
      else if (n.includes("CIELO") || n.includes("CARTAO")) e.cartoes += v;
      else if (n.includes("PIX") && n.includes("VENDA")) e.pix += v;
      else if (n.includes("DEPOSITO")) e.deposito += v;
      else e.outros += v;
      e.total += v;
    }
  }
  return e.semanas ? e : undefined;
}

/** Seção "2. OUTRAS SAÍDAS" de cada aba de semana: para quem foi e o que é (Data, Para quem, Valor, O que é, ...). */
export function lerOutrasSaidas(abas: Celula[][][]): { nome: string; oQueE: string }[] {
  const out: { nome: string; oQueE: string }[] = [];
  for (const linhas of abas) {
    const i = linhas.findIndex((l) => /^\d*\.? ?OUTRAS SAIDAS/.test(normal(l[0])));
    if (i < 0) continue;
    for (const l of linhas.slice(i + 2)) {
      const n = normal(l[0]);
      if (!n) continue;
      if (n.startsWith("TOTAL") || /^\d\. /.test(n)) break;
      const nome = String(l[1] ?? "").trim(), oQueE = String(l[3] ?? "").trim();
      if (nome && oQueE) out.push({ nome, oQueE });
    }
  }
  return out;
}
