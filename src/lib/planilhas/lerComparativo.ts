// Lê a planilha "Vendas Mercado Esperança – Comparativo": abas Diário, Mensal e Base de Dados.
import type { Celula } from "./google";
import { lerData, normal } from "./lerCompras";

export type DiaComparado = {
  dia: string; periodo: string; fat: number | null; cli: number | null;
  periodoAnt: string; fatAnt: number | null; cliAnt: number | null;
  cancel: number | null; cancelQtd: number | null; cancelAnt: number | null; cancelAntQtd: number | null; leitura: string;
};
export type LinhaMes = { nome: string; fat: number | null; cli: number | null; cancel: number | null; cancelQtd: number | null };
export type DiaBase = { data: string; periodo: string; fat: number; cli: number; cancel: number; cancelQtd: number; diaTodo: boolean };
export type Comparativo = {
  explicacao: string; dias: DiaComparado[];
  mensalTitulo: string; acumulado: LinhaMes[]; fechados: LinhaMes[]; observacao: string;
  base: DiaBase[];
};

export function numero(v: Celula): number | null {
  if (typeof v === "number") return v;
  const t = String(v ?? "").replace(/R\$|\s|%/g, "");
  if (!t || t === "-" || t === "—") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
const texto = (v: Celula) => (v == null ? "" : String(v).trim());

export function lerDiario(linhas: Celula[][]): { explicacao: string; dias: DiaComparado[] } {
  const ini = linhas.findIndex((l) => normal(l[0]) === "DIA");
  const dias: DiaComparado[] = [];
  if (ini < 0) return { explicacao: texto(linhas[1]?.[0]), dias };
  for (const l of linhas.slice(ini + 1)) {
    const d = texto(l[0]);
    if (!d || normal(d).startsWith("TOTAL")) break;
    dias.push({
      dia: d, periodo: texto(l[1]), fat: numero(l[2]), cli: numero(l[3]),
      periodoAnt: texto(l[5]), fatAnt: numero(l[6]), cliAnt: numero(l[7]),
      cancel: numero(l[12]), cancelQtd: numero(l[13]), cancelAnt: numero(l[14]), cancelAntQtd: numero(l[15]), leitura: texto(l[16]),
    });
  }
  return { explicacao: texto(linhas[1]?.[0]), dias };
}

function secaoMes(linhas: Celula[][], comeco: string): LinhaMes[] {
  const i = linhas.findIndex((l) => normal(l[0]).startsWith(comeco));
  const out: LinhaMes[] = [];
  if (i < 0) return out;
  for (const l of linhas.slice(i + 1)) {
    const nome = texto(l[0]);
    if (!nome || normal(nome).startsWith("OBSERVA")) break;
    const fat = numero(l[1]);
    if (fat == null) continue;
    out.push({ nome: nome[0].toUpperCase() + nome.slice(1), fat, cli: numero(l[2]), cancel: numero(l[4]), cancelQtd: numero(l[5]) });
  }
  return out;
}

export function lerMensal(linhas: Celula[][]) {
  return {
    mensalTitulo: texto(linhas[1]?.[0]),
    acumulado: secaoMes(linhas, "ACUMULADO"),
    fechados: secaoMes(linhas, "MESES FECHADOS"),
    observacao: texto(linhas.find((l) => normal(l[0]).startsWith("OBSERVA"))?.[0]),
  };
}

/** Um registro por dia: o "dia todo" (00:00–23:59) ganha; senão o "fechamento"; senão a parcial maior. */
export function lerBase(linhas: Celula[][]): DiaBase[] {
  const porDia = new Map<string, DiaBase & { peso: number }>();
  for (const l of linhas.slice(1)) {
    const data = lerData(l[0]);
    const fat = numero(l[3]);
    if (!data || fat == null) continue;
    const periodo = texto(l[2]);
    const diaTodo = periodo.includes("23:59");
    const peso = (diaTodo ? 2 : /fechamento/i.test(periodo) ? 1 : 0) * 1e9 + fat;
    const atual = porDia.get(data);
    if (atual && atual.peso >= peso) continue;
    porDia.set(data, { data, periodo, fat, cli: numero(l[4]) ?? 0, cancel: numero(l[6]) ?? 0, cancelQtd: numero(l[7]) ?? 0, diaTodo: diaTodo || /fechamento/i.test(periodo), peso });
  }
  return [...porDia.values()].map(({ peso: _p, ...d }) => d).sort((a, b) => (a.data < b.data ? -1 : 1));
}
