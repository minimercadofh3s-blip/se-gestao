// Lê as planilhas "DRE Santo André" e "Custos Fixos – Empresa do Simples" (valores como aparecem na tela).
import type { Celula } from "./google";
import { normal } from "./lerCompras";

/** Valor de uma célula formatada: número em R$ (parênteses = negativo), percentual (fração) ou texto. */
export type Valor = { n: number | null; pct: boolean; txt: string };
export function valor(v: Celula): Valor {
  const txt = v == null ? "" : String(v).trim();
  if (typeof v === "number") return { n: v, pct: false, txt };
  const neg = /^\(.*\)$/.test(txt) || /^-/.test(txt);
  const pct = txt.endsWith("%");
  const t = txt.replace(/[()R$\s%+]/g, "").replace(/^-/, "");
  if (!t || t === "–" || t === "-") return { n: null, pct, txt };
  if (!/^[\d.]+(,\d+)?$/.test(t)) return { n: null, pct: false, txt };
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return { n: (neg ? -n : n) / (pct ? 100 : 1), pct, txt };
}
const texto = (v: Celula) => (v == null ? "" : String(v).trim());
const MES = /^[A-Za-zç]{3}\/\d{2}$/;

export type LinhaDre = { conta: string; nivel: 0 | 1 | 2; valores: Valor[]; av: Valor[]; ah: Valor[]; acum: Valor; acumAv: Valor };
export type Dre = { meses: string[]; situacao: string[]; linhas: LinhaDre[]; foraDaDre: LinhaDre[]; indicadores: LinhaDre[] };

export function lerDre(linhas: Celula[][]): Dre {
  const h = linhas.findIndex((l) => normal(l[0]) === "CONTA");
  const cab = (linhas[h] ?? []).map(texto);
  const acumCol = cab.findIndex((c) => normal(c).startsWith("ACUMULADO"));
  const fimMeses = acumCol > 0 ? acumCol : cab.length;
  const colsMes = cab.map((c, i) => (i > 0 && i < fimMeses && MES.test(c) ? i : -1)).filter((i) => i > 0);
  const meses = colsMes.map((i) => cab[i]);
  const colApos = (i: number, nome: string) => {
    const prox = [...colsMes, fimMeses].find((c) => c > i) ?? fimMeses;
    for (let k = i + 1; k < prox; k++) if (normal(cab[k]).startsWith(nome)) return k;
    return -1;
  };
  const sit = linhas.find((l) => normal(l[0]).startsWith("SITUACAO"));
  const pega = (l: Celula[], c: number) => (c < 0 ? valor("") : valor(l[c]));
  const linha = (l: Celula[]): LinhaDre => {
    const bruto = String(l[0] ?? "");
    const conta = bruto.trim();
    const nivel = /^\d+\.\s/.test(conta) ? 0 : /^\s{1,4}\d+\.\d+/.test(bruto) ? 1 : 2;
    return {
      conta, nivel,
      valores: colsMes.map((c) => valor(l[c])), av: colsMes.map((c) => pega(l, colApos(c, "AV"))), ah: colsMes.map((c) => pega(l, colApos(c, "AH"))),
      acum: pega(l, acumCol), acumAv: pega(l, acumCol >= 0 && normal(cab[acumCol + 1]).startsWith("AV") ? acumCol + 1 : -1),
    };
  };
  const out: Dre = { meses, situacao: colsMes.map((c) => texto(sit?.[c])), linhas: [], foraDaDre: [], indicadores: [] };
  let alvo: LinhaDre[] = out.linhas;
  for (const l of linhas.slice(h + 1)) {
    const c = normal(l[0]);
    if (!c || c.startsWith("SITUACAO")) continue;
    if (c.startsWith("SAIDAS DE CAIXA")) { alvo = out.foraDaDre; continue; }
    if (c === "INDICADORES") { alvo = out.indicadores; continue; }
    alvo.push(linha(l));
  }
  return out;
}

export type CustoFixo = { categoria: string; custo: string; oQueE: string; periodicidade: string; vencimento: string; valorPago: number | null; porMes: number | null; obs: string };
export function lerCustosFixos(linhas: Celula[][]): { total: number | null; itens: CustoFixo[] } {
  const h = linhas.findIndex((l) => normal(l[0]) === "CATEGORIA");
  const total = valor(linhas.find((l) => normal(l[0]).startsWith("TOTAL DE CUSTOS"))?.[1]).n;
  const itens: CustoFixo[] = [];
  for (const l of h < 0 ? [] : linhas.slice(h + 1)) {
    if (!texto(l[0]) || !texto(l[1])) continue;
    itens.push({ categoria: texto(l[0]), custo: texto(l[1]), oQueE: texto(l[2]), periodicidade: texto(l[3]), vencimento: texto(l[4]), valorPago: valor(l[5]).n, porMes: valor(l[6]).n, obs: texto(l[7]) });
  }
  return { total, itens };
}

export type CustoDoMes = { categoria: string; custo: string; periodicidade: string; vencimento: string; valor: number | null; obs: string };
export type MesDeCustos = { aba: string; titulo: string; total: number | null; itens: CustoDoMes[]; investimentos: CustoDoMes[]; totalInvest: number | null };
export function lerAbaCustosMes(aba: string, linhas: Celula[][]): MesDeCustos {
  const out: MesDeCustos = { aba, titulo: texto(linhas[0]?.[0]), total: valor(linhas.find((l) => normal(l[0]).startsWith("TOTAL DE CUSTOS"))?.[1]).n, itens: [], investimentos: [], totalInvest: null };
  let alvo: CustoDoMes[] | null = null;
  let emInvest = false;
  for (const l of linhas) {
    const c = normal(l[0]);
    if (c === "CATEGORIA") { alvo = emInvest ? out.investimentos : out.itens; continue; }
    if (c.startsWith("INVESTIMENTOS")) { alvo = null; emInvest = true; continue; }
    if (c.startsWith("TOTAL DE INVESTIMENTOS")) { out.totalInvest = valor(l[4]).n; continue; }
    if (!alvo || !texto(l[0]) || !texto(l[1])) continue;
    if (alvo === out.investimentos) alvo.push({ categoria: texto(l[0]), custo: texto(l[1]), periodicidade: texto(l[3]), vencimento: texto(l[2]), valor: valor(l[4]).n, obs: texto(l[5]) });
    else alvo.push({ categoria: texto(l[0]), custo: texto(l[1]), periodicidade: texto(l[2]), vencimento: texto(l[3]), valor: valor(l[4]).n, obs: texto(l[5]) });
  }
  return out;
}

export type Balanco = { meses: string[]; linhas: { nome: string; valores: (number | null)[] }[] };
export function lerBalanco(linhas: Celula[][]): Balanco {
  const h = linhas.findIndex((l) => l.slice(1).some((c) => MES.test(texto(c))));
  const cab = (linhas[h] ?? []).map(texto);
  const cols = cab.map((c, i) => (i > 0 && MES.test(c) ? i : -1)).filter((i) => i > 0);
  const out: Balanco = { meses: cols.map((i) => cab[i]), linhas: [] };
  for (const l of h < 0 ? [] : linhas.slice(h + 1)) {
    const nome = texto(l[0]);
    if (!nome) break;
    out.linhas.push({ nome, valores: cols.map((c) => valor(l[c]).n) });
  }
  return out;
}

export type Funcionario = { nome: string; registrado: boolean; salario: number; horasExtras: number; cesta: number; domingos: number; vr: number; res13: number; resFerias: number; fgts: number; multaFgts: number; total: number; anual: number; obs: string };
export function lerCustoPorFuncionario(linhas: Celula[][]): { pessoas: Funcionario[]; acimaDoSalario: number | null } {
  const h = linhas.findIndex((l) => normal(l[0]) === "FUNCIONARIO");
  const pessoas: Funcionario[] = [];
  const n = (v: Celula) => valor(v).n ?? 0;
  for (const l of h < 0 ? [] : linhas.slice(h + 1)) {
    const nome = texto(l[0]);
    if (!nome || normal(nome) === "TOTAL") break;
    pessoas.push({ nome, registrado: normal(l[1]) === "SIM", salario: n(l[4]), horasExtras: n(l[5]), cesta: n(l[6]), domingos: n(l[7]), vr: n(l[8]), res13: n(l[9]), resFerias: n(l[10]), fgts: n(l[11]), multaFgts: n(l[12]), total: n(l[13]), anual: n(l[14]), obs: texto(l[15]) });
  }
  const acima = linhas.find((l) => normal(l[0]).startsWith("QUANTO A FOLHA"));
  return { pessoas, acimaDoSalario: valor(acima?.[1]).n };
}
