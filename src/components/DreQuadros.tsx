"use client";
// DRE no padrão dos relatórios de resultado das grandes redes: destaques do mês (4 quadros) e a demonstração
// comparando o mês com o anterior, em R$ mil. Os grupos abrem com um toque para mostrar o detalhe.
import { Fragment, useState } from "react";
import { normal } from "@/lib/planilhas/lerCompras";
import type { Dre, LinhaDre } from "@/lib/planilhas/lerDre";
import { codigo, orcadoDoMes, porqueDoMes, type MetaDre, type OperacaoMes } from "@/lib/dreOrcado";
import { mesDaDre } from "@/lib/criaFluxoDcc";

const num = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const mil = (v: number | null) => (v == null ? "–" : v === 0 ? "–" : Math.abs(v) < 50 ? (v < 0 ? "(0,0)" : "0,0") : v < 0 ? "(" + num(-v / 1000, 1) + ")" : num(v / 1000, 1));
const reais = (v: number) => (v < 0 ? "(R$ " + num(-v, 0) + ")" : "R$ " + num(v, 0));
const pcs = (v: number | null) => (v == null || !isFinite(v) ? "–" : num(v * 100, 1) + "%");
/** Variação de uma conta. Para custo (negativo), gastar mais é piorar. */
function variacao(a: number | null, b: number | null): { txt: string; bom: boolean | null } {
  if (a == null || b == null || b === 0) return { txt: "–", bom: null };
  const r = a / b - 1;
  if (Math.abs(r) < 0.0005) return { txt: "0,0%", bom: null };
  const melhorou = b < 0 ? Math.abs(a) < Math.abs(b) : a > b;
  return { txt: (r > 0 ? "+" : "−") + num(Math.abs(r) * 100, 1) + "%", bom: melhorou };
}
const pp = (a: number, b: number) => { const d = (a - b) * 100; return (d > 0 ? "+" : d < 0 ? "−" : "") + num(Math.abs(d), 1) + " p.p."; };

export function DreQuadros({ dre, metas = {}, operacao = {} }: { dre: Dre; metas?: Record<string, MetaDre>; operacao?: Record<string, OperacaoMes> }) {
  const L = dre.linhas;
  const fechado = (k: number) => /fechado/i.test(dre.situacao[k] ?? "");
  const fechados = dre.meses.map((_, k) => k).filter(fechado);
  const [i, setI] = useState(fechados.at(-1) ?? dre.meses.length - 1);
  const [abertos, setAbertos] = useState<string[]>([]);
  const [modo, setModo] = useState<"ant" | "orc">("ant");
  const ant = i > 0 ? i - 1 : null;
  const acha = (c: string) => L.find((l) => l.nivel === 0 && normal(l.conta).startsWith(c));
  const v = (l: LinhaDre | undefined, k: number | null) => (l && k != null ? l.valores[k]?.n ?? null : null);
  const liq = v(acha("3."), i) ?? 0, liqAnt = v(acha("3."), ant);
  const parcial = !fechado(i);
  const meta = metas[mesDaDre(dre.meses[i]) ?? ""];
  const orc = orcadoDoMes(dre, i, meta);
  const porque = porqueDoMes(dre, i, orc, meta);
  const vOrc = (l: LinhaDre) => orc.valores.get(codigo(l) ?? l.conta.trim()) ?? null;
  const temOrc = orc.valores.get("13") != null || orc.valores.get("1") != null;
  const vsOrc = modo === "orc";

  const destaques = [
    { nome: "Receita líquida", l: acha("3."), margem: false },
    { nome: "Lucro bruto", l: acha("5."), margem: true },
    { nome: "EBITDA", l: acha("7."), margem: true },
    { nome: "Lucro líquido", l: acha("13."), margem: true },
  ];

  // Linhas da demonstração: grupos (nível 0 e 1) sempre; detalhes (nível 2) quando o grupo está aberto.
  type Item = { l: LinhaDre; pai: string | null; temFilhas: boolean; chave: string; margem?: string };
  // Como nos relatórios das grandes redes: a margem (% da receita líquida) logo abaixo de cada total.
  const MARGENS: Record<string, string> = { "5": "Margem bruta", "6": "Despesas operacionais / receita líquida", "7": "Margem EBITDA", "13": "Margem líquida" };
  const itens: Item[] = [];
  let pai: string | null = null;
  let pendente: { l: LinhaDre; chave: string; margem: string } | null = null;
  L.forEach((l, k) => {
    // A % das despesas operacionais entra depois dos subgrupos 6.x (antes do EBITDA)
    if (pendente && codigo(l) === "7") { itens.push({ ...pendente, pai: null, temFilhas: false }); pendente = null; }
    if (l.nivel < 2) {
      pai = l.conta; itens.push({ l, pai: null, temFilhas: L[k + 1]?.nivel === 2, chave: l.conta });
      const mg = MARGENS[codigo(l) ?? ""];
      if (mg && codigo(l) !== "6") itens.push({ l, pai: null, temFilhas: false, chave: l.conta + "·margem", margem: mg });
      if (mg && codigo(l) === "6") pendente = { l, chave: l.conta + "·margem", margem: mg };
    } else itens.push({ l, pai, temFilhas: false, chave: pai + "›" + l.conta });
  });
  const ehTotal = (l: LinhaDre) => /\(=\)/.test(l.conta);
  const alternar = (c: string) => setAbertos((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));

  return (
    <div className="dx c12">
      <header className="dx-cab">
        <div>
          <span className="dx-sobre">Demonstração do Resultado do Exercício</span>
          <h2>DRE · {dre.meses[i]}</h2>
          <span className="dx-sit">{parcial ? dre.situacao[i] || "Mês em andamento" : "Mês fechado"} · Regime de competência</span>
        </div>
        <div className="dx-meses" role="tablist" aria-label="Mês">
          {dre.meses.map((m, k) => (
            <button key={m} type="button" role="tab" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)}>{m}</button>
          ))}
        </div>
      </header>

      <section className="dx-dest" aria-label="Destaques do mês">
        {destaques.map((d) => {
          const x = v(d.l, i), xa = vsOrc ? (d.l ? vOrc(d.l) : null) : v(d.l, ant);
          const liqB = vsOrc ? orc.valores.get("3") ?? null : liqAnt;
          const m = x != null && liq ? x / liq : null, ma = xa != null && liqB ? xa / liqB : null;
          const vr = variacao(x, xa);
          return (
            <div key={d.nome} className="dx-q">
              <span className="dx-q-nome">{d.nome}</span>
              <b className={"dx-q-v" + (x != null && x < 0 ? " neg" : "")}>{x == null ? "–" : reais(x)}</b>
              <span className="dx-q-m">{d.margem ? <>Margem <b>{pcs(m)}</b></> : <>Bruta {reais(v(acha("1."), i) ?? 0)}</>}</span>
              {(vsOrc ? xa != null : ant != null && !parcial) && (
                <span className="dx-q-var">
                  <span className={vr.bom == null ? "" : vr.bom ? "bom" : "ruim"}>{vr.txt}</span>
                  {d.margem && m != null && ma != null ? <> · {pp(m, ma)}</> : null} <small>{vsOrc ? "vs orçado" : "vs " + dre.meses[ant!]}</small>
                </span>
              )}
            </div>
          );
        })}
      </section>

      {(() => {
        const op = operacao[mesDaDre(dre.meses[i]) ?? ""];
        if (!op) return null;
        const opA = ant != null ? operacao[mesDaDre(dre.meses[ant]) ?? ""] : undefined;
        const ticket = op.fat / op.cli, porDia = op.cli / op.dias;
        // Base de comparação: mês anterior, ou a meta do mês no modo Orçado
        const bTicket = vsOrc ? meta?.ticket ?? null : opA ? opA.fat / opA.cli : null;
        const bDia = vsOrc ? meta?.clientes ?? null : opA ? opA.cli / opA.dias : null;
        const bCli = vsOrc ? (meta?.clientes ? meta.clientes * op.dias : null) : opA && !parcial ? opA.cli : null;
        const cmp = (a: number, b: number | null) => { const vr = variacao(a, b); return vr.txt === "–" ? null : <span className={vr.bom == null ? "" : vr.bom ? "bom" : "ruim"}>{vr.txt}</span>; };
        const rot = vsOrc ? "vs meta" : ant != null ? "vs " + dre.meses[ant] : "";
        const n0 = (x: number) => Math.round(x).toLocaleString("pt-BR");
        return (
          <section className="dx-op" aria-label="Indicadores da operação">
            <div className="dx-op-tit">Indicadores da operação<small>{op.dias} dias com venda · Planilha de Vendas</small></div>
            <div className="dx-op-g">
              <div><span>Clientes no mês</span><b>{n0(op.cli)}</b><small>{cmp(op.cli, bCli) ?? "–"} {bCli != null && rot}</small></div>
              <div><span>Clientes por dia</span><b>{n0(porDia)}</b><small>{cmp(porDia, bDia) ?? "–"} {bDia != null && rot}</small></div>
              <div><span>Ticket médio</span><b>R$ {num(ticket, 2)}</b><small>{cmp(ticket, bTicket) ?? "–"} {bTicket != null && rot}</small></div>
            </div>
            {bTicket != null && bDia != null && opA && !vsOrc && (
              <p className="dx-op-pq">
                {(() => {
                  // Quanto da variação da venda por dia veio de mais/menos clientes e quanto do ticket
                  const vDia = op.fat / op.dias, vDiaA = opA.fat / opA.dias;
                  const pelosClientes = (porDia - bDia) * bTicket, peloTicket = (ticket - bTicket) * porDia;
                  const f = (x: number) => (x >= 0 ? "+" : "−") + "R$ " + n0(Math.abs(x));
                  return `Venda por dia: R$ ${n0(vDia)} contra R$ ${n0(vDiaA)} em ${dre.meses[ant!]} (${f(vDia - vDiaA)}). Pelos clientes: ${f(pelosClientes)} por dia; pelo ticket: ${f(peloTicket)} por dia.`;
                })()}
              </p>
            )}
          </section>
        );
      })()}

      <section className="dx-dem">
        <div className="dx-dem-cab">
          <div>
            <h3>Demonstração do resultado</h3>
            <span>Valores em R$ mil · Toque num grupo para ver o detalhe</span>
          </div>
          {temOrc && (
            <div className="dx-modo" role="tablist" aria-label="Comparar com">
              <span>Comparar com</span>
              <button type="button" role="tab" aria-selected={!vsOrc} className={!vsOrc ? "on" : ""} onClick={() => setModo("ant")}>Mês anterior</button>
              <button type="button" role="tab" aria-selected={vsOrc} className={vsOrc ? "on" : ""} onClick={() => setModo("orc")}>Orçado</button>
            </div>
          )}
        </div>
        <div className="dx-scroll">
          <table className="dx-t">
            <thead>
              <tr>
                <th />
                <th className="n">{dre.meses[i]}</th>
                <th className="n dx-av">AV%</th>
                {vsOrc ? <><th className="n dx-ant">Orçado</th><th className="n">Dif.</th></> : ant != null && <><th className="n dx-ant">{dre.meses[ant]}</th><th className="n">Var.</th></>}
              </tr>
            </thead>
            <tbody>
              {itens.map((it) => {
                const { l } = it;
                if (it.pai && !abertos.includes(it.pai)) return null;
                if (it.margem) {
                  const x = v(l, i), xa = vsOrc ? vOrc(l) : v(l, ant);
                  const liqB = vsOrc ? orc.valores.get("3") ?? null : liqAnt;
                  const m = x != null && liq ? Math.abs(x) / liq : null, ma = xa != null && liqB ? Math.abs(xa) / liqB : null;
                  const custo = codigo(l) === "6";
                  const d = m != null && ma != null ? m - ma : null;
                  const bom = d == null || Math.abs(d) < 0.0005 ? null : custo ? d < 0 : d > 0;
                  return (
                    <tr key={it.chave} className="dx-mg">
                      <th>{it.margem}</th>
                      <td className="n">{pcs(m)}</td>
                      <td className="n dx-av" />
                      {(vsOrc || ant != null) && <><td className="n dx-ant">{pcs(ma)}</td><td className={"n dx-var" + (bom == null || (!vsOrc && parcial) ? "" : bom ? " bom" : " ruim")}>{d == null || (!vsOrc && parcial) ? "–" : pp(m!, ma!)}</td></>}
                    </tr>
                  );
                }
                const x = v(l, i), xa = vsOrc ? vOrc(l) : v(l, ant);
                const vr = variacao(x, xa);
                const dif = x != null && xa != null ? x - xa : null;
                const classe = "dx-n" + l.nivel + (ehTotal(l) ? " dx-tot" : "") + (/^13\./.test(l.conta.trim()) ? " dx-final" : "") + (it.temFilhas ? " dx-abre" : "");
                const aberto = abertos.includes(it.chave);
                return (
                  <Fragment key={it.chave}>
                    <tr className={classe} onClick={it.temFilhas ? () => alternar(it.chave) : undefined} aria-expanded={it.temFilhas ? aberto : undefined}>
                      <th>
                        {it.temFilhas && <i className={"dx-seta" + (aberto ? " on" : "")} aria-hidden>›</i>}
                        {l.conta.trim()}
                      </th>
                      <td className="n">{mil(x)}</td>
                      <td className="n dx-av">{x && liq ? pcs(x / liq) : "–"}</td>
                      {vsOrc
                        ? <><td className="n dx-ant">{mil(xa)}</td><td className={"n dx-var" + (dif == null || Math.abs(dif) < 50 ? "" : dif > 0 ? " bom" : " ruim")}>{dif == null || x == null ? "–" : (dif > 0 ? "+" : "") + mil(dif)}</td></>
                        : ant != null && <><td className="n dx-ant">{mil(xa)}</td><td className={"n dx-var" + (parcial || vr.bom == null ? "" : vr.bom ? " bom" : " ruim")}>{parcial ? "–" : vr.txt}</td></>}
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="dx-nota">
          Valores entre parênteses são negativos. AV% sobre a receita líquida. Em verde melhorou o resultado, em vermelho piorou.
          {vsOrc ? ` Orçado: ${orc.base}${orc.fator < 1 ? ` · proporcional a ${Math.round(orc.fator * 100)}% do mês (dias já lançados)` : ""}.` : parcial ? " Mês em andamento: a variação só aparece com o mês fechado." : ""}
        </p>
      </section>

      {temOrc && (
        <section className="dx-pq">
          <div className="dx-dem-cab">
            <div>
              <h3>Orçado × realizado: por que mudou</h3>
              <span>As diferenças que mais pesaram no lucro de {dre.meses[i]}</span>
            </div>
          </div>
          {porque.length ? (
            <ol className="dx-pq-l">
              {porque.map((p) => (
                <li key={p.conta}>
                  <div className="dx-pq-t"><b>{p.nome}</b><span className={p.dif > 0 ? "bom" : "ruim"}>{p.dif > 0 ? "+" : "−"}R$ {Math.round(Math.abs(p.dif)).toLocaleString("pt-BR")} {p.dif > 0 ? "a favor" : "contra"}</span></div>
                  <p>{p.texto}</p>
                </li>
              ))}
            </ol>
          ) : <p className="dx-nota">Nenhuma diferença relevante: o mês andou como o orçado.</p>}
          {!orc.temMeta && <p className="dx-nota">Dica: defina a meta de venda do mês em Metas para o orçado ficar mais certo.</p>}
        </section>
      )}
    </div>
  );
}
