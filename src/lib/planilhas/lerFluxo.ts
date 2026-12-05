// Transforma as abas "Fluxo Mmm/aa" da planilha Fluxo de Caixa em fechamentos do dia.
// Usa o título de cada coluna (linha 1), então a ordem das colunas pode mudar sem quebrar.
// Abas no modelo antigo (sem "VENDA DO SISTEMA", ex.: Set/26) são ignoradas.
import type { Celula } from "./google";
import { montarObservacao, type CampoNotaFluxo, type NotasFluxo } from "../fluxo";

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** "Fluxo Dez/26" → "2026-12"; outras abas → null. */
export function mesDaAba(titulo: string): string | null {
  const m = /^fluxo\s+([a-zç]{3})\w*\s*\/\s*(\d{2}|\d{4})$/i.exec(titulo.trim());
  if (!m) return null;
  const i = MESES.indexOf(m[1].toUpperCase());
  if (i < 0) return null;
  const ano = m[2].length === 2 ? "20" + m[2] : m[2];
  return `${ano}-${String(i + 1).padStart(2, "0")}`;
}

const normal = (s: Celula) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

const COLUNAS = {
  compras: ["COMPRAS REALIZADA", "COMPRAS REALIZADAS", "COMPRAS"],
  custo_fixo: ["CUSTO FIXO"],
  conta_variavel: ["CONTA VARIAVEL"],
  dinheiro: ["DINHEIRO"],
  debito: ["DEBITO"],
  credito: ["CREDITO"],
  alimentacao: ["ALIMENTACAO"],
  convenio: ["CONVENIO"],
  pix: ["PIX"],
  venda_sistema: ["VENDA DO SISTEMA"],
  sangria: ["SANGRIA"],
} as const;
export type CampoFluxo = keyof typeof COLUNAS;
export const CAMPOS_FLUXO = Object.keys(COLUNAS) as CampoFluxo[];

/** `observacao`: comentários das células do dia (notas da planilha), quando há algum. */
export type DiaPlanilha = { data: string; valores: Record<CampoFluxo, number>; observacao?: string };

function numero(v: Celula): number {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/R\$|\s/g, "");
  if (!t || t === "-") return 0;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

/** Lê uma aba. Devolve os dias que têm algum valor (dias futuros vazios ficam de fora).
 *  `notas`: notas das células da mesma faixa (a partir de A1), para trazer os comentários de cada valor. */
export function lerAbaFluxo(mes: string, linhas: Celula[][], notas?: string[][]): { dias: DiaPlanilha[]; avisos: string[] } {
  const avisos: string[] = [];
  const cab = (linhas[0] ?? []).map(normal);
  const col = {} as Record<CampoFluxo, number>;
  for (const c of CAMPOS_FLUXO) {
    const i = cab.findIndex((t) => (COLUNAS[c] as readonly string[]).includes(t));
    if (i < 0) return { dias: [], avisos: [] };
    col[c] = i;
  }
  const colData = cab.findIndex((t) => t === "DATA");
  if (colData < 0) return { dias: [], avisos: [] };

  const colDif = cab.findIndex((t) => t.startsWith("DIFERENCA"));
  const dias: DiaPlanilha[] = [];
  for (let r = 1; r < linhas.length; r++) {
    const l = linhas[r];
    const m = /^(\d{1,2})\/(\d{1,2})/.exec(String(l[colData] ?? "").trim());
    if (!m) continue;
    const data = `${mes.slice(0, 4)}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (data.slice(0, 7) !== mes) continue;
    const valores = {} as Record<CampoFluxo, number>;
    let ruim = false;
    for (const c of CAMPOS_FLUXO) {
      const n = numero(l[col[c]]);
      if (!Number.isFinite(n) || n < 0) { ruim = true; break; }
      valores[c] = Math.round(n * 100) / 100;
    }
    if (ruim) { avisos.push(`${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}: valor que não é número ou negativo`); continue; }
    // No domingo a coluna de compras mostra o total da semana: o sistema soma sozinho.
    if (new Date(data + "T12:00:00Z").getUTCDay() === 0) valores.compras = 0;
    if (!CAMPOS_FLUXO.some((c) => valores[c] > 0)) continue;
    const n: NotasFluxo = {};
    if (notas?.[r]) {
      for (const c of CAMPOS_FLUXO) if (notas[r][col[c]]?.trim()) n[c as CampoNotaFluxo] = notas[r][col[c]];
      if (colDif >= 0 && notas[r][colDif]?.trim()) n.diferenca = notas[r][colDif];
    }
    const observacao = montarObservacao(n);
    dias.push(observacao ? { data, valores, observacao } : { data, valores });
  }
  return { dias, avisos };
}

/** Impressão digital do dia: muda quando algum valor muda na planilha. */
export function hashDia(d: DiaPlanilha): string {
  const base = CAMPOS_FLUXO.map((c) => d.valores[c].toFixed(2)).join("|");
  if (!d.observacao) return base;
  let h = 5381;
  for (let i = 0; i < d.observacao.length; i++) h = ((h * 33) ^ d.observacao.charCodeAt(i)) >>> 0;
  return base + "|n" + h.toString(36);
}
