"use client";
// Gráficos do Painel, desenhados em SVG (sem biblioteca):
// - Colunas: venda por dia (o dia em destaque em laranja forte, os outros em laranja claro);
// - LinhaSaldo: saldo previsto do banco, com a linha do zero e os dias negativos em vermelho.
// Passando o mouse ou tocando numa coluna/ponto aparece o valor exato.
import { useEffect, useRef, useState } from "react";

/** Largura real do gráfico na tela: o desenho usa essa largura, então as letras ficam sempre do mesmo tamanho. */
function useLargura(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [l, setL] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new ResizeObserver(([e]) => setL(Math.max(280, Math.round(e.contentRect.width))));
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return [ref, l];
}

export type Coluna = { rotulo: string; sub: string; valor: number | null; destaque?: boolean; dica: string[] };
export type PontoSaldo = { rotulo: string; saldo: number; dica: string[] };

const compacto = (v: number) => {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1000) return s + (a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: a >= 10000 ? 0 : 1 }) + " mil";
  return s + a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
};
/** Marcas "redondas" do eixo (0, 5 mil, 10 mil…). */
function escala(min: number, max: number, n = 3): number[] {
  const faixa = Math.max(1, max - min);
  const bruto = faixa / n, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto)!;
  const ini = Math.floor(min / passo) * passo, out: number[] = [];
  for (let v = ini; v <= max + passo * 0.001; v += passo) out.push(Math.round(v));
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + passo);
  return out;
}

function Dica({ linhas, x, largura }: { linhas: string[]; x: number; largura: number }) {
  const esq = Math.min(Math.max(x / largura, 0.12), 0.88) * 100;
  return (
    <div className="gr-dica" style={{ left: esq + "%" }} role="status">
      {linhas.map((l, i) => (i === 0 ? <b key={i}>{l}</b> : <span key={i}>{l}</span>))}
    </div>
  );
}

const A = 220, ESQ = 44, DIR = 10, TOPO = 18, BASE = 40;

export function Colunas({ colunas, titulo }: { colunas: Coluna[]; titulo: string }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [ref, L] = useLargura();
  const vals = colunas.map((c) => c.valor ?? 0);
  const ticks = escala(0, Math.max(1, ...vals));
  const topo = ticks[ticks.length - 1];
  const y = (v: number) => TOPO + (A - TOPO - BASE) * (1 - v / topo);
  const slot = (L - ESQ - DIR) / colunas.length;
  const larg = Math.min(24, slot * 0.62);
  return (
    <div className="gr" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ESQ} x2={L - DIR} y1={y(t)} y2={y(t)} className="gr-grade" />
            <text x={ESQ - 6} y={y(t) + 4} textAnchor="end" className="gr-eixo">{compacto(t)}</text>
          </g>
        ))}
        {colunas.map((c, i) => {
          const cx = ESQ + slot * i + slot / 2;
          const v = c.valor ?? 0, h = Math.max(0, y(0) - y(v)), r = Math.min(4, h);
          const x0 = cx - larg / 2, y0 = y(v);
          return (
            <g key={i} onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)}>
              <rect x={ESQ + slot * i} y={TOPO} width={slot} height={A - TOPO} fill="transparent" />
              {c.valor ? (
                <path className={c.destaque ? "gr-col forte" : "gr-col"} style={{ opacity: ativo !== null && ativo !== i ? 0.55 : 1 }}
                  d={`M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + larg - r} Q${x0 + larg},${y0} ${x0 + larg},${y0 + r} V${y(0)} Z`} />
              ) : (
                <text x={cx} y={y(0) - 6} textAnchor="middle" className="gr-eixo">—</text>
              )}
              {c.destaque && c.valor ? <text x={cx} y={y0 - 6} textAnchor="middle" className="gr-rot">{compacto(c.valor)}</text> : null}
              <text x={cx} y={A - BASE + 16} textAnchor="middle" className={"gr-eixo" + (c.destaque ? " forte" : "")}>{c.rotulo}</text>
              <text x={cx} y={A - BASE + 30} textAnchor="middle" className="gr-eixo">{c.sub}</text>
            </g>
          );
        })}
        <line x1={ESQ} x2={L - DIR} y1={y(0)} y2={y(0)} className="gr-zero" />
      </svg>
      {ativo !== null && <Dica linhas={colunas[ativo].dica} x={ESQ + slot * ativo + slot / 2} largura={L} />}
    </div>
  );
}

export function LinhaSaldo({ pontos, titulo }: { pontos: PontoSaldo[]; titulo: string }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [ref, L] = useLargura();
  if (pontos.length < 2) return <p className="sub2" style={{ padding: "8px 20px 18px" }}>Informe o saldo do banco para ver a previsão.</p>;
  const vals = pontos.map((p) => p.saldo);
  const ticks = escala(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const y = (v: number) => TOPO + (A - TOPO - BASE) * (1 - (v - lo) / (hi - lo || 1));
  const passo = (L - ESQ - DIR - 20) / (pontos.length - 1);
  const x = (i: number) => ESQ + 10 + passo * i;
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.saldo)}`).join(" ");
  const area = `${linha} L${x(pontos.length - 1)},${y(Math.max(lo, 0))} L${x(0)},${y(Math.max(lo, 0))} Z`;
  const iMin = vals.indexOf(Math.min(...vals));
  return (
    <div className="gr" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ESQ} x2={L - DIR} y1={y(t)} y2={y(t)} className={t === 0 ? "gr-zero" : "gr-grade"} />
            <text x={ESQ - 6} y={y(t) + 4} textAnchor="end" className="gr-eixo">{compacto(t)}</text>
          </g>
        ))}
        <path d={area} className="gr-area" />
        <path d={linha} className="gr-linha" />
        {ativo !== null && <line x1={x(ativo)} x2={x(ativo)} y1={TOPO} y2={A - BASE} className="gr-mira" />}
        {pontos.map((p, i) => (
          <g key={i} onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)}>
            <rect x={x(i) - passo / 2} y={TOPO} width={passo} height={A - TOPO} fill="transparent" />
            <circle cx={x(i)} cy={y(p.saldo)} r={ativo === i || i === iMin || i === pontos.length - 1 ? 5 : 3.5} className={p.saldo < 0 ? "gr-ponto neg" : "gr-ponto"} />
            <text x={x(i)} y={A - BASE + 16} textAnchor="middle" className="gr-eixo">{passo < 44 ? p.rotulo.slice(-2) : p.rotulo}</text>
            {passo < 44 && <text x={x(i)} y={A - BASE + 30} textAnchor="middle" className="gr-eixo">{p.rotulo.slice(0, 1).toUpperCase()}</text>}
          </g>
        ))}
        <text x={x(iMin)} y={y(vals[iMin]) + (vals[iMin] < 0 ? 20 : -10)} textAnchor="middle" className="gr-rot">{compacto(vals[iMin])}</text>
        {iMin !== pontos.length - 1 && <text x={x(pontos.length - 1)} y={y(vals.at(-1)!) - 10} textAnchor="end" className="gr-rot">{compacto(vals.at(-1)!)}</text>}
      </svg>
      {ativo !== null && <Dica linhas={pontos[ativo].dica} x={x(ativo)} largura={L} />}
    </div>
  );
}
