"use client";
// DRE em quadros: o mês num cartão, "de cada R$ 100 vendidos" num quadrado de 100 quadradinhos,
// um quadro por grupo da DRE (toque para abrir o detalhe) e a cascata da venda ao lucro.
import { useState } from "react";
import { brl, pc } from "@/lib/formato";
import { normal } from "@/lib/planilhas/lerCompras";
import type { Dre, LinhaDre } from "@/lib/planilhas/lerDre";

type Grupo = { k: string; nome: string; curto: string; cor: string; comeca: string[]; explica: string };
// Cores validadas para daltonismo (ver skill de gráficos). Cinza = mercadoria (a maior fatia, de propósito neutra).
const GRUPOS: Grupo[] = [
  { k: "cmv", nome: "Mercadoria (CMV)", curto: "Mercadoria", cor: "#78716c", comeca: ["4."], explica: "O que a loja pagou pelas mercadorias vendidas." },
  { k: "pes", nome: "Pessoal", curto: "Pessoal", cor: "#ea580c", comeca: ["6.2"], explica: "Salários, horas extras, encargos, provisões de 13º e férias, benefícios." },
  { k: "ocu", nome: "Ocupação e contas", curto: "Ocupação e contas", cor: "#9333ea", comeca: ["6.3", "6.4"], explica: "Aluguel, IPTU, seguro, energia, água, gás, internet e telefone." },
  { k: "out", nome: "Vendas, administração e outras", curto: "Outras despesas", cor: "#ca8a04", comeca: ["2.", "6.1", "6.5", "6.6", "8."], explica: "Imposto (DAS), taxas de cartão, sacolas, contador, sistemas, pró-labore, sobra ou falta de caixa e depreciação." },
  { k: "fin", nome: "Financeiro", curto: "Juros e empréstimo", cor: "#be123c", comeca: ["10."], explica: "Juros, tarifas e parcelas de empréstimo." },
];
const LUCRO = { k: "luc", curto: "Lucro", cor: "#16a34a" };

const ehGrupo = (l: LinhaDre, c: string) => normal(l.conta).startsWith(c.replace(/\.$/, ".")) && (c.endsWith(".") ? l.nivel === 0 : true);
const acha = (ls: LinhaDre[], c: string) => ls.find((l) => ehGrupo(l, c));
/** Linhas de detalhe (nível 2) logo abaixo de uma linha de grupo. */
function filhas(ls: LinhaDre[], c: string): LinhaDre[] {
  const i = ls.findIndex((l) => ehGrupo(l, c));
  if (i < 0) return [];
  const out: LinhaDre[] = [];
  for (const l of ls.slice(i + 1)) { if (l.nivel !== 2) break; out.push(l); }
  return out;
}
const brl0 = (v: number) => (v < 0 ? "−" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const dr = (v: number) => (v < 0 ? "(" + brl(-v) + ")" : brl(v));

/** Reparte 100 quadradinhos pelas fatias (maior resto). */
function quadradinhos(fatias: { k: string; v: number }[]): string[] {
  const pos = fatias.filter((f) => f.v > 0);
  const tot = pos.reduce((a, f) => a + f.v, 0) || 1;
  const base = pos.map((f) => ({ k: f.k, n: Math.floor((f.v / tot) * 100), r: ((f.v / tot) * 100) % 1 }));
  let falta = 100 - base.reduce((a, b) => a + b.n, 0);
  for (const b of [...base].sort((x, y) => y.r - x.r)) { if (falta <= 0) break; b.n++; falta--; }
  return base.flatMap((b) => Array(b.n).fill(b.k));
}

export function DreQuadros({ dre }: { dre: Dre }) {
  const L = dre.linhas;
  const fechados = dre.situacao.map((s, i) => (/fechado/i.test(s) ? i : -1)).filter((i) => i >= 0);
  const [i, setI] = useState(fechados.at(-1) ?? dre.meses.length - 1);
  const [aberto, setAberto] = useState<string | null>(null);
  const v = (l: LinhaDre | undefined, k = i) => l?.valores[k]?.n ?? 0;
  const ant = i > 0 ? i - 1 : null;
  const liq = v(acha(L, "3.")), bruta = v(acha(L, "1.")), lucro = v(acha(L, "13."));
  const lucroAnt = ant != null ? v(acha(L, "13."), ant) : null;
  const parcial = !/fechado/i.test(dre.situacao[i] ?? "");
  const custo = (g: Grupo, k = i) => -g.comeca.reduce((a, c) => a + v(acha(L, c), k), 0);

  const fatias = [...GRUPOS.map((g) => ({ k: g.k, v: custo(g) })), { k: LUCRO.k, v: lucro }];
  const quad = quadradinhos(fatias);
  const cor = (k: string) => (k === LUCRO.k ? LUCRO.cor : GRUPOS.find((g) => g.k === k)!.cor);
  const conta = (k: string) => quad.filter((x) => x === k).length;
  const de100 = (x: number) => (liq ? (x / liq) * 100 : 0);

  // Cascata da venda ao lucro (em % da receita bruta)
  const passos: { nome: string; v: number; tipo: "total" | "sai" | "entra" }[] = [
    { nome: "Vendeu", v: bruta, tipo: "total" },
    { nome: "Mercadoria", v: v(acha(L, "4.")), tipo: "sai" },
    { nome: "Imposto (DAS)", v: v(acha(L, "2.")), tipo: "sai" },
    { nome: "Lucro bruto", v: v(acha(L, "5.")), tipo: "total" },
    { nome: "Despesas da loja", v: v(acha(L, "6.")) + v(acha(L, "8.")), tipo: "sai" },
    { nome: "Financeiro", v: v(acha(L, "10.")), tipo: "sai" },
    { nome: "Lucro líquido", v: lucro, tipo: "total" },
  ];
  let corre = 0;
  const cascata = passos.map((p) => {
    const escala = (x: number) => (bruta ? (x / bruta) * 100 : 0);
    if (p.tipo === "total") { corre = p.v; return { ...p, de: 0, ate: escala(Math.max(0, p.v)) }; }
    const antes = corre; corre += p.v;
    return { ...p, de: escala(Math.min(antes, corre)), ate: escala(Math.max(antes, corre)) };
  });

  return (
    <div className="dq c12">
      <div className="dq-meses" role="tablist" aria-label="Mês da DRE">
        {dre.meses.map((m, k) => (
          <button key={m} type="button" role="tab" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => { setI(k); setAberto(null); }}>
            {m}{!/fechado/i.test(dre.situacao[k] ?? "") && <small>parcial</small>}
          </button>
        ))}
      </div>

      <section className="dq-hero">
        <div className="dq-hero-top">
          <span>Lucro líquido · {dre.meses[i]}</span>
          <span className="dq-tag">{parcial ? dre.situacao[i] || "Mês em andamento" : "Mês fechado"}</span>
        </div>
        <b className={lucro < 0 ? "neg" : ""}>{dr(lucro)}</b>
        <div className="dq-hero-sub">
          <span>{liq ? pc(lucro / liq) : "–"} da receita</span>
          {lucroAnt != null && lucroAnt !== 0 && !parcial && (
            <span className={lucro >= lucroAnt ? "sobe" : "desce"}>{lucro >= lucroAnt ? "▲" : "▼"} {pc(Math.abs(lucro / lucroAnt - 1))} vs {dre.meses[ant!]}</span>
          )}
        </div>
        <div className="dq-hero-mini">
          <div><small>Vendeu</small><b>{brl0(bruta)}</b></div>
          <div><small>Margem bruta</small><b>{liq ? pc(v(acha(L, "5.")) / liq) : "–"}</b></div>
          <div><small>EBITDA</small><b>{brl0(v(acha(L, "7.")))}</b></div>
        </div>
      </section>

      <section className="dq-card">
        <h2>De cada R$ 100 vendidos</h2>
        <p className="dq-sub">Cada quadradinho é R$ 1. A cor mostra para onde ele foi.</p>
        <div className="dq-waffle-wrap">
          <div className="dq-waffle" role="img" aria-label={"De cada R$ 100: " + fatias.map((f) => `${f.k === LUCRO.k ? "lucro" : GRUPOS.find((g) => g.k === f.k)!.curto} R$ ${conta(f.k)}`).join(", ")}>
            {quad.map((k, n) => <span key={n} style={{ background: cor(k) }} className={k === LUCRO.k ? "luc" : ""} />)}
          </div>
          <ul className="dq-leg">
            {[...GRUPOS.map((g) => ({ k: g.k, nome: g.curto, x: custo(g) })), { k: LUCRO.k, nome: LUCRO.curto, x: lucro }].map((f) => (
              <li key={f.k} className={f.k === LUCRO.k ? "luc" : ""}>
                <i style={{ background: cor(f.k) }} />
                <span>{f.nome}</span>
                <b>R$ {de100(f.x).toFixed(0)}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="dq-card">
        <h2>Para onde foi o dinheiro</h2>
        <p className="dq-sub">Toque num quadro para ver o detalhe.</p>
        <div className="dq-grade">
          {GRUPOS.map((g) => {
            const x = custo(g), xa = ant != null ? custo(g, ant) : null;
            const var_ = xa ? x / xa - 1 : null;
            const det = g.comeca.flatMap((c) => filhas(L, c)).filter((l) => (l.valores[i]?.n ?? 0) !== 0);
            const on = aberto === g.k;
            return (
              <button key={g.k} type="button" className={"dq-q" + (on ? " on" : "")} onClick={() => setAberto(on ? null : g.k)} aria-expanded={on} style={{ ["--q" as string]: g.cor }}>
                <span className="dq-q-nome">{g.curto}</span>
                <b className="dq-q-v">{brl(x)}</b>
                <span className="dq-q-pct">{liq ? pc(x / liq) : "–"} da receita</span>
                {var_ != null && !parcial && Math.abs(var_) >= 0.005 && (
                  <span className={"dq-q-var " + (var_ > 0 ? "ruim" : "bom")}>{var_ > 0 ? "▲" : "▼"} {pc(Math.abs(var_))}</span>
                )}
                <span className="dq-q-barra"><i style={{ width: Math.min(100, liq ? (x / liq) * 100 : 0) + "%" }} /></span>
                {on && (
                  <span className="dq-q-det">
                    <span className="dq-q-exp">{g.explica}</span>
                    {det.length ? det.map((l) => (
                      <span key={l.conta} className="dq-q-lin"><span>{l.conta.trim()}</span><b>{dr(l.valores[i]?.n ?? 0)}</b></span>
                    )) : <span className="dq-q-exp">Sem lançamentos neste mês.</span>}
                  </span>
                )}
              </button>
            );
          })}
          <div className="dq-q dq-q-luc" style={{ ["--q" as string]: LUCRO.cor }}>
            <span className="dq-q-nome">Sobrou (lucro)</span>
            <b className="dq-q-v">{dr(lucro)}</b>
            <span className="dq-q-pct">{liq ? pc(lucro / liq) : "–"} da receita</span>
            <span className="dq-q-barra"><i style={{ width: Math.max(0, Math.min(100, liq ? (lucro / liq) * 100 : 0)) + "%" }} /></span>
          </div>
        </div>
      </section>

      <section className="dq-card">
        <h2>Da venda ao lucro</h2>
        <p className="dq-sub">Cada barra começa onde a anterior parou: o que sai vai encolhendo a venda até chegar no lucro.</p>
        <div className="dq-cas">
          {cascata.map((p) => (
            <div key={p.nome} className={"dq-cas-l " + p.tipo}>
              <span className="dq-cas-n">{p.nome}</span>
              <span className="dq-cas-t"><i style={{ left: p.de + "%", width: Math.max(0.6, p.ate - p.de) + "%" }} /></span>
              <b>{p.tipo === "sai" ? "−" + brl(Math.abs(p.v)) : dr(p.v)}</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
