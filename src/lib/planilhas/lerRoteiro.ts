// Lê as abas "Roteiro Compras <Mmm>" da planilha Teto de Gasto.
// Cada semana começa numa linha "Semana N · compras de 30/11 a 05/12 · ..." e termina em "Total da semana N".
import type { Celula } from "./google";
import { normal } from "./lerCompras";

export type ItemRoteiro = {
  quando: string; fornecedor: string; categoria: string; comprarAte: number; prazo: string;
  comoPaga: string; comprei: number | null; observacao: string; tipo: string;
};
export type SemanaRoteiro = { n: number; titulo: string; inicio: string | null; fim: string | null; itens: ItemRoteiro[]; nota: string };
export type Roteiro = { mes: string; regras: string; semanas: SemanaRoteiro[] };

const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** "Roteiro Compras Dez" → "2026-12" (o ano é o mais perto de hoje). */
export function mesDoRoteiro(titulo: string, hoje: string): string | null {
  const m = /^roteiro\s+(de\s+)?compras\s+([a-zç]{3})\w*\s*(?:\/?\s*(\d{2,4}))?$/i.exec(titulo.trim());
  if (!m) return null;
  const i = MESES.indexOf(normal(m[2]).slice(0, 3));
  if (i < 0) return null;
  let ano = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : Number(hoje.slice(0, 4));
  if (!m[3]) {
    const atual = Number(hoje.slice(5, 7)) - 1;
    if (i - atual > 6) ano--;
    if (atual - i > 6) ano++;
  }
  return `${ano}-${String(i + 1).padStart(2, "0")}`;
}

function numero(v: Celula): number | null {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/R\$|\s/g, "");
  if (!t || t === "-") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Datas da semana a partir do título: "compras de 30/11 a 05/12", "compras de 07 a 12/12". */
export function datasDaSemana(titulo: string, mes: string): { inicio: string | null; fim: string | null } {
  const m = /compras de (\d{1,2})(?:\/(\d{1,2}))? a (\d{1,2})\/(\d{1,2})/i.exec(titulo);
  if (!m) return { inicio: null, fim: null };
  const ano = Number(mes.slice(0, 4)), mm = Number(mes.slice(5, 7));
  const data = (d: string, mesTxt: string) => {
    const mi = Number(mesTxt);
    const a = mi === 12 && mm === 1 ? ano - 1 : mi === 1 && mm === 12 ? ano + 1 : ano;
    return `${a}-${String(mi).padStart(2, "0")}-${d.padStart(2, "0")}`;
  };
  return { inicio: data(m[1], m[2] ?? m[4]), fim: data(m[3], m[4]) };
}

export function lerAbaRoteiro(mes: string, linhas: Celula[][]): Roteiro {
  const iCab = linhas.findIndex((l) => l.map(normal).includes("FORNECEDOR"));
  const cab = (linhas[iCab] ?? []).map(normal);
  const col = (n: string) => cab.findIndex((t) => t.startsWith(n));
  const c = {
    quando: col("QUANDO"), forn: col("FORNECEDOR"), cat: col("CATEGORIA"), ate: col("COMPRAR ATE"), prazo: col("PRAZO"),
    paga: col("COMO PAGA"), comprei: col("COMPREI"), obs: col("OBSERVACAO"), tipo: col("TIPO"),
  };
  const regras = String(linhas[1]?.[0] ?? "").trim();
  const semanas: SemanaRoteiro[] = [];
  if (iCab < 0 || c.forn < 0 || c.ate < 0) return { mes, regras, semanas };
  const txt = (l: Celula[], i: number) => (i >= 0 ? String(l[i] ?? "").trim() : "");
  for (const l of linhas.slice(iCab + 1)) {
    const a = txt(l, 0);
    const resto = l.slice(1).some((v) => String(v ?? "").trim() !== "");
    const sm = /^semana\s+(\d+)/i.exec(a);
    if (sm && !resto) {
      semanas.push({ n: Number(sm[1]), titulo: a, ...datasDaSemana(a, mes), itens: [], nota: "" });
      continue;
    }
    const s = semanas.at(-1);
    if (!s) continue;
    if (/^total/i.test(a)) { s.nota = txt(l, c.obs); continue; }
    const fornecedor = txt(l, c.forn);
    const comprarAte = numero(l[c.ate]);
    if (!fornecedor || comprarAte === null) continue;
    s.itens.push({
      quando: a, fornecedor, categoria: txt(l, c.cat), comprarAte, prazo: txt(l, c.prazo), comoPaga: txt(l, c.paga),
      comprei: c.comprei >= 0 ? numero(l[c.comprei]) : null, observacao: txt(l, c.obs), tipo: txt(l, c.tipo),
    });
  }
  return { mes, regras, semanas: semanas.filter((s) => s.itens.length) };
}
