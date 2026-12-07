// Orçado × realizado da DRE, com o porquê de cada diferença. Funções puras (servem no navegador).
// Como o orçado é montado, sem precisar preencher nada a mais:
//   • venda = meta do mês (Metas); sem meta, a média dos meses fechados anteriores;
//   • mercadoria (CMV) = 70% da venda (regra da loja) ou a meta de CMV do mês;
//   • imposto = o mesmo % da venda dos meses anteriores;
//   • cada despesa = a média dos meses fechados anteriores;
//   • mês em andamento: tudo proporcional aos dias já lançados ("parcial: 6 de 31 dias").
import type { Dre, LinhaDre } from "./planilhas/lerDre";

export type MetaDre = { venda?: number; cmv?: number; ticket?: number; clientes?: number };
/** Operação do mês (planilha de Vendas): faturamento e cupons dos dias com venda. */
export type OperacaoMes = { fat: number; cli: number; dias: number };
export type Orcado = { valores: Map<string, number | null>; base: string; temMeta: boolean; fator: number };
export type Porque = { conta: string; nome: string; real: number; orcado: number; dif: number; texto: string };

const CMV_PADRAO = 0.7;
/** "6.1 Despesas com vendas" → "6.1"; "13. (=) LUCRO" → "13". Linha de detalhe → null. */
export const codigo = (l: LinhaDre) => /^(\d+(?:\.\d+)?)\.?\s/.exec(l.conta.trim())?.[1] ?? null;
const fechado = (dre: Dre, k: number) => /fechado/i.test(dre.situacao[k] ?? "");
/** "parcial: 6 de 31 dias" → 6/31. */
export function fatorDoMes(situacao: string): number {
  const m = /(\d+)\s*de\s*(\d+)\s*dias/i.exec(situacao ?? "");
  return m ? Math.min(1, Number(m[1]) / Number(m[2])) : 1;
}

export function orcadoDoMes(dre: Dre, i: number, meta: MetaDre | undefined): Orcado {
  const L = dre.linhas;
  const antes = dre.meses.map((_, k) => k).filter((k) => k < i && fechado(dre, k));
  const fator = fechado(dre, i) ? 1 : fatorDoMes(dre.situacao[i] ?? "");
  const media = (l: LinhaDre | undefined) => (l && antes.length ? antes.reduce((a, k) => a + (l.valores[k]?.n ?? 0), 0) / antes.length : null);
  const porCod = new Map<string, LinhaDre>();
  for (const l of L) { const c = codigo(l); if (c && !porCod.has(c)) porCod.set(c, l); }
  const m = (c: string) => media(porCod.get(c));
  const out = new Map<string, number | null>();
  const temMeta = !!meta?.venda;
  const R = meta?.venda ? meta.venda * fator : (m("1") != null ? m("1")! * fator : null);
  const base = [temMeta ? "venda = meta do mês" : antes.length ? "venda = média dos meses anteriores" : "",
    meta?.cmv ? `mercadoria = meta de CMV (${(meta.cmv * 100).toFixed(0)}%)` : "mercadoria = 70% da venda (regra da loja)",
    antes.length ? `despesas = média de ${antes.map((k) => dre.meses[k]).join(", ")}` : "despesas: ainda sem mês fechado anterior"].filter(Boolean).join(" · ");
  const soma = (...xs: (number | null)[]) => (xs.some((x) => x == null) ? null : xs.reduce((a, x) => a! + x!, 0));
  const desp = (c: string) => { const x = m(c); return x == null ? null : x * fator; };
  const r1 = R;
  const taxaDed = m("1") ? (m("2") ?? 0) / m("1")! : 0;
  const r2 = r1 == null ? null : r1 * taxaDed;
  const r3 = soma(r1, r2);
  const r4 = r1 == null ? null : -(meta?.cmv ?? CMV_PADRAO) * r1;
  const r5 = soma(r3, r4);
  const subs = [...porCod.keys()].filter((c) => /^6\.\d+$/.test(c));
  for (const c of subs) out.set(c, desp(c));
  const r6 = soma(...subs.map((c) => out.get(c) ?? null));
  const r7 = soma(r5, r6), r8 = desp("8"), r9 = soma(r7, r8), r10 = desp("10"), r11 = soma(r9, r10), r12 = desp("12") ?? 0, r13 = soma(r11, r12);
  Object.entries({ "1": r1, "2": r2, "3": r3, "4": r4, "5": r5, "6": r6, "7": r7, "8": r8, "9": r9, "10": r10, "11": r11, "12": r12, "13": r13 }).forEach(([k, v]) => out.set(k, v));
  // Detalhes: média dos meses anteriores (base do porquê); venda e compras seguem o grupo.
  let grupo: string | null = null;
  for (const l of L) {
    const c = codigo(l);
    if (c) { grupo = c; continue; }
    if (grupo === "1" && /venda/i.test(l.conta)) out.set(l.conta.trim(), r1);
    else if (grupo === "4" && /compras/i.test(l.conta)) out.set(l.conta.trim(), r4 == null ? null : -r4);
    else { const x = media(l); out.set(l.conta.trim(), x == null ? null : x * fator); }
  }
  return { valores: out, base, temMeta, fator };
}

const limpo = (s: string) => s.trim().replace(/^\((?:−|-|=|\+)\)\s*/, "");
const reais = (v: number) => "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const pc = (v: number) => (v * 100).toFixed(1).replace(".", ",") + "%";

/** As diferenças que mais pesaram entre o realizado e o orçado, com o motivo (a conta de detalhe que mais puxou). */
export function porqueDoMes(dre: Dre, i: number, orc: Orcado, meta: MetaDre | undefined): Porque[] {
  const L = dre.linhas;
  const real = (l: LinhaDre) => l.valores[i]?.n ?? 0;
  const rec = real(L.find((l) => codigo(l) === "3") ?? L[0]) || 1;
  const limiar = Math.max(200, Math.abs(rec) * 0.005);
  const out: Porque[] = [];
  L.forEach((l, k) => {
    const c = codigo(l);
    if (!c || !(c === "1" || c === "4" || /^6\.\d+$/.test(c) || c === "8" || c === "10")) return;
    const o = orc.valores.get(c);
    if (o == null) return;
    const r = real(l), dif = r - o;
    if (Math.abs(dif) < limiar) return;
    const NOMES: Record<string, string> = { "1": "Venda", "4": "Mercadoria (CMV)", "8": "Depreciação", "10": "Resultado financeiro" };
    const nome = NOMES[c] ?? l.conta.trim().replace(/^\d+(\.\d+)?\.?\s*/, "").replace(/^\((?:−|-|=|\+)\)\s*/, "");
    let texto = "";
    if (c === "1") texto = `Vendeu ${reais(r)} contra ${orc.temMeta ? "a meta de" : "a média de"} ${reais(o)} (${dif > 0 ? "+" : "−"}${pc(Math.abs(dif / o))}).`;
    else if (c === "4") texto = `A mercadoria foi ${pc(Math.abs(r) / Math.abs(real(L.find((x) => codigo(x) === "1")!) || 1))} da venda; o orçado é ${pc(meta?.cmv ?? CMV_PADRAO)}.` + (dif < 0 ? " Comprou acima do limite." : " Comprou abaixo do limite: confira se o estoque não está baixando.");
    else {
      // Detalhe que mais puxou
      const filhas: LinhaDre[] = [];
      for (const x of L.slice(k + 1)) { if (x.nivel !== 2) break; filhas.push(x); }
      const mov = filhas.map((x) => ({ x, d: real(x) - (orc.valores.get(x.conta.trim()) ?? 0), o: orc.valores.get(x.conta.trim()) ?? 0 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      const gastou = dif < 0 ? "Gastou " + reais(dif) + " a mais que a média" : "Gastou " + reais(dif) + " a menos que a média";
      texto = gastou + (mov && Math.abs(mov.d) >= limiar / 2
        ? `, puxado por ${limpo(mov.x.conta)}: ${reais(real(mov.x))}${Math.abs(mov.o) < 1 ? " (não havia nos meses anteriores)" : ` contra ${reais(mov.o)}`}.`
        : ".");
    }
    out.push({ conta: c, nome, real: r, orcado: o, dif, texto });
  });
  return out.sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif)).slice(0, 6);
}
