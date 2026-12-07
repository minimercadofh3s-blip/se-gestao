"use client";
// DRE no padrão dos relatórios de resultado das grandes redes: destaques do mês (4 quadros) e a demonstração
// comparando o mês com o anterior, em R$ mil. Os grupos abrem com um toque para mostrar o detalhe.
import { Fragment, useState } from "react";
import { normal } from "@/lib/planilhas/lerCompras";
import type { Dre, LinhaDre } from "@/lib/planilhas/lerDre";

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

export function DreQuadros({ dre }: { dre: Dre }) {
  const L = dre.linhas;
  const fechado = (k: number) => /fechado/i.test(dre.situacao[k] ?? "");
  const fechados = dre.meses.map((_, k) => k).filter(fechado);
  const [i, setI] = useState(fechados.at(-1) ?? dre.meses.length - 1);
  const [abertos, setAbertos] = useState<string[]>([]);
  const ant = i > 0 ? i - 1 : null;
  const acha = (c: string) => L.find((l) => l.nivel === 0 && normal(l.conta).startsWith(c));
  const v = (l: LinhaDre | undefined, k: number | null) => (l && k != null ? l.valores[k]?.n ?? null : null);
  const liq = v(acha("3."), i) ?? 0, liqAnt = v(acha("3."), ant);
  const parcial = !fechado(i);

  const destaques = [
    { nome: "Receita líquida", l: acha("3."), margem: false },
    { nome: "Lucro bruto", l: acha("5."), margem: true },
    { nome: "EBITDA", l: acha("7."), margem: true },
    { nome: "Lucro líquido", l: acha("13."), margem: true },
  ];

  // Linhas da demonstração: grupos (nível 0 e 1) sempre; detalhes (nível 2) quando o grupo está aberto.
  type Item = { l: LinhaDre; pai: string | null; temFilhas: boolean; chave: string };
  const itens: Item[] = [];
  let pai: string | null = null;
  L.forEach((l, k) => {
    if (l.nivel < 2) { pai = l.conta; itens.push({ l, pai: null, temFilhas: L[k + 1]?.nivel === 2, chave: l.conta }); }
    else itens.push({ l, pai, temFilhas: false, chave: pai + "›" + l.conta });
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
          const x = v(d.l, i), xa = v(d.l, ant);
          const m = x != null && liq ? x / liq : null, ma = xa != null && liqAnt ? xa / liqAnt : null;
          const vr = variacao(x, xa);
          return (
            <div key={d.nome} className="dx-q">
              <span className="dx-q-nome">{d.nome}</span>
              <b className={"dx-q-v" + (x != null && x < 0 ? " neg" : "")}>{x == null ? "–" : reais(x)}</b>
              <span className="dx-q-m">{d.margem ? <>Margem <b>{pcs(m)}</b></> : <>Bruta {reais(v(acha("1."), i) ?? 0)}</>}</span>
              {ant != null && !parcial && (
                <span className="dx-q-var">
                  <span className={vr.bom == null ? "" : vr.bom ? "bom" : "ruim"}>{vr.txt}</span>
                  {d.margem && m != null && ma != null ? <> · {pp(m, ma)}</> : null} <small>vs {dre.meses[ant]}</small>
                </span>
              )}
            </div>
          );
        })}
      </section>

      <section className="dx-dem">
        <div className="dx-dem-cab">
          <h3>Demonstração do resultado</h3>
          <span>Valores em R$ mil · Toque num grupo para ver o detalhe</span>
        </div>
        <div className="dx-scroll">
          <table className="dx-t">
            <thead>
              <tr>
                <th />
                <th className="n">{dre.meses[i]}</th>
                <th className="n">AV%</th>
                {ant != null && <><th className="n dx-ant">{dre.meses[ant]}</th><th className="n">Var.</th></>}
              </tr>
            </thead>
            <tbody>
              {itens.map((it) => {
                const { l } = it;
                if (it.pai && !abertos.includes(it.pai)) return null;
                const x = v(l, i), xa = v(l, ant);
                const vr = variacao(x, xa);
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
                      {ant != null && <><td className="n dx-ant">{mil(xa)}</td><td className={"n dx-var" + (parcial || vr.bom == null ? "" : vr.bom ? " bom" : " ruim")}>{parcial ? "–" : vr.txt}</td></>}
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="dx-nota">Valores entre parênteses são negativos. AV% sobre a receita líquida. Var. em verde melhorou o resultado, em vermelho piorou.{parcial ? " Mês em andamento: a variação só aparece com o mês fechado." : ""}</p>
      </section>
    </div>
  );
}
