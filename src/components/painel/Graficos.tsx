"use client";
// Gráficos do Painel, desenhados em SVG (sem biblioteca), com a largura real da tela
// (as letras ficam sempre do mesmo tamanho, no celular e no computador):
// - Mini: gráfico pequeno dentro do cartão (últimos dias);
// - Colunas: valor por dia, com a marca cinza do mesmo dia da semana anterior (opcional);
// - LinhaSaldo: saldo previsto do banco, com a linha do zero.
// Passando o mouse ou tocando aparece o valor exato.
import { useEffect, useId, useRef, useState } from "react";

export type Coluna = { rotulo: string; sub: string; valor: number | null; ref?: number | null; destaque?: boolean; futuro?: boolean; dica: string[] };
export type PontoSaldo = { rotulo: string; saldo: number; dica: string[] };
export type Mini = { valores: (number | null)[]; tipo: "barras" | "linha"; dicas?: string[]; altura?: number; area?: boolean; claro?: boolean };

function useLargura(inicial = 600): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [l, setL] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new ResizeObserver(([e]) => setL(Math.max(120, Math.round(e.contentRect.width))));
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return [ref, l];
}

const compacto = (v: number) => {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1000) return s + (a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: a >= 10000 ? 0 : 1 }) + " mil";
  return s + a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
};
function escala(min: number, max: number, n = 3): number[] {
  const faixa = Math.max(1, max - min);
  const bruto = faixa / n, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto)!;
  const ini = Math.floor(min / passo) * passo, out: number[] = [];
  for (let v = ini; v <= max + passo * 0.001; v += passo) out.push(Math.round(v));
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + passo);
  return out;
}
const barra = (x0: number, y0: number, larg: number, base: number) => {
  const h = base - y0, r = Math.min(3, Math.abs(h), larg / 2);
  if (h <= 0) return `M${x0},${base} V${y0 - r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + larg - r} Q${x0 + larg},${y0} ${x0 + larg},${y0 - r} V${base} Z`;
  return `M${x0},${base} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + larg - r} Q${x0 + larg},${y0} ${x0 + larg},${y0 + r} V${base} Z`;
};

function Dica({ linhas, x, largura }: { linhas: string[]; x: number; largura: number }) {
  const esq = Math.min(Math.max(x, 70), largura - 70);
  return (
    <div className="gr-dica" style={{ left: esq }} role="status">
      {linhas.map((l, i) => (i === 0 ? <b key={i}>{l}</b> : <span key={i}>{l}</span>))}
    </div>
  );
}

/** Mini gráfico do cartão: o último ponto em laranja forte, o resto em laranja claro; negativos em vermelho. */
export function MiniGrafico({ valores, tipo, dicas, altura = 34, area = true, claro = false }: Mini) {
  const [ref, L] = useLargura(160);
  const [ativo, setAtivo] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const A = altura, n = valores.length;
  const nums = valores.map((v) => v ?? 0);
  const lo = Math.min(0, ...nums), hi = Math.max(0, ...nums) || 1;
  const y = (v: number) => 2 + (A - 4) * (1 - (v - lo) / (hi - lo || 1));
  const slot = L / n;
  return (
    <div className={"mini" + (claro ? " claro" : "")} ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} aria-hidden="true">
        {tipo === "barras" ? valores.map((v, i) => {
          const larg = Math.max(2, Math.min(10, slot * 0.6)), x0 = slot * i + (slot - larg) / 2;
          return v == null || v === 0 ? <rect key={i} x={x0} y={y(0) - 1} width={larg} height={1} className="mini-vazio" />
            : <path key={i} d={barra(x0, y(v), larg, y(0))} className={"mini-b" + (v < 0 ? " neg" : i === n - 1 ? " ult" : "")} />;
        }) : (() => {
          const pts = valores.map((v, i) => (v == null ? null : [slot * i + slot / 2, y(v)] as const));
          const d = pts.filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p![0]},${p![1]}`).join(" ");
          const ok = pts.filter(Boolean), ult = ok.at(-1);
          const fundo = ok.length > 1 ? `${d} L${ok.at(-1)![0]},${A} L${ok[0]![0]},${A} Z` : "";
          return <>
            <defs><linearGradient id={"m" + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mini-g1" /><stop offset="1" className="mini-g2" /></linearGradient></defs>
            {lo < 0 && <line x1={0} x2={L} y1={y(0)} y2={y(0)} className="gr-zero" />}
            {area && fundo && <path d={fundo} fill={`url(#m${id})`} />}
            <path d={d} className="mini-l" />
            {ult && <circle cx={ult[0]} cy={ult[1]} r={3} className="mini-p" />}
          </>;
        })()}
        {dicas && valores.map((_, i) => <rect key={"h" + i} x={slot * i} y={0} width={slot} height={A} fill="transparent" onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)} />)}
      </svg>
      {ativo !== null && dicas?.[ativo] && <Dica linhas={dicas[ativo].split("\n")} x={slot * ativo + slot / 2} largura={L} />}
    </div>
  );
}

const ESQ = 40, DIR = 8, TOPO = 18, BASE = 34;

/** Colunas por dia. `rotularTodas`: valor em cima de cada coluna (poucas colunas, ex.: pagamentos da semana). */
export function Colunas({ colunas, titulo, altura = 170, rotularTodas = false }: { colunas: Coluna[]; titulo: string; altura?: number; rotularTodas?: boolean }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [ref, L] = useLargura();
  const A = altura;
  const vals = colunas.flatMap((c) => [c.valor ?? 0, c.ref ?? 0]);
  const ticks = escala(0, Math.max(1, ...vals));
  const topo = ticks[ticks.length - 1];
  const y = (v: number) => TOPO + (A - TOPO - BASE) * (1 - v / topo);
  const slot = (L - ESQ - DIR) / colunas.length;
  const larg = Math.min(22, slot * 0.6);
  const id = useId().replace(/:/g, "");
  return (
    <div className="gr" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo}>
        <defs>
          <linearGradient id={"c" + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fdba74" /><stop offset="1" stopColor="#fed7aa" /></linearGradient>
          <linearGradient id={"f" + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f97316" /><stop offset="1" stopColor="#c2410c" /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ESQ} x2={L - DIR} y1={y(t)} y2={y(t)} className={t === 0 ? "gr-zero" : "gr-grade"} />
            <text x={ESQ - 6} y={y(t) + 4} textAnchor="end" className="gr-eixo">{compacto(t)}</text>
          </g>
        ))}
        {colunas.map((c, i) => {
          const cx = ESQ + slot * i + slot / 2, v = c.valor ?? 0, x0 = cx - larg / 2;
          return (
            <g key={i} onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)}>
              <rect x={ESQ + slot * i} y={0} width={slot} height={A} fill="transparent" />
              {v ? <path className="gr-col" fill={`url(#${c.destaque ? "f" : "c"}${id})`} style={{ opacity: ativo !== null && ativo !== i ? 0.55 : 1 }} d={barra(x0, y(v), larg, y(0))} />
                : c.futuro ? null : <text x={cx} y={y(0) - 5} textAnchor="middle" className="gr-eixo">—</text>}
              {c.ref ? <line x1={cx - larg / 2 - 3} x2={cx + larg / 2 + 3} y1={y(c.ref)} y2={y(c.ref)} className="gr-ref" /> : null}
              {v && (rotularTodas || c.destaque) ? <text x={cx} y={y(v) - 5} textAnchor="middle" className="gr-rot">{compacto(v)}</text> : null}
              <text x={cx} y={A - BASE + 15} textAnchor="middle" className={"gr-eixo" + (c.destaque ? " forte" : "")}>{c.rotulo}</text>
              <text x={cx} y={A - BASE + 28} textAnchor="middle" className="gr-eixo">{c.sub}</text>
            </g>
          );
        })}
      </svg>
      {ativo !== null && <Dica linhas={colunas[ativo].dica} x={ESQ + slot * ativo + slot / 2} largura={L} />}
    </div>
  );
}

export function LinhaSaldo({ pontos, titulo, altura = 170 }: { pontos: PontoSaldo[]; titulo: string; altura?: number }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const [ref, L] = useLargura();
  if (pontos.length < 2) return <div ref={ref}><p className="sub2" style={{ padding: "8px 20px 18px" }}>Informe o saldo do banco para ver a previsão.</p></div>;
  const A = altura;
  const vals = pontos.map((p) => p.saldo);
  const ticks = escala(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const y = (v: number) => TOPO + (A - TOPO - BASE) * (1 - (v - lo) / (hi - lo || 1));
  const passo = (L - ESQ - DIR - 16) / (pontos.length - 1);
  const x = (i: number) => ESQ + 8 + passo * i;
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.saldo)}`).join(" ");
  const area = `${linha} L${x(pontos.length - 1)},${y(Math.max(lo, 0))} L${x(0)},${y(Math.max(lo, 0))} Z`;
  const iMin = vals.indexOf(Math.min(...vals));
  const curto = passo < 44;
  return (
    <div className="gr" ref={ref} onMouseLeave={() => setAtivo(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ESQ} x2={L - DIR} y1={y(t)} y2={y(t)} className={t === 0 ? "gr-zero" : "gr-grade"} />
            <text x={ESQ - 6} y={y(t) + 4} textAnchor="end" className="gr-eixo">{compacto(t)}</text>
          </g>
        ))}
        <defs><linearGradient id={"s" + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="mini-g1" /><stop offset="1" className="mini-g2" /></linearGradient></defs>
        <path d={area} fill={`url(#s${id})`} />
        <path d={linha} className="gr-linha" />
        {ativo !== null && <line x1={x(ativo)} x2={x(ativo)} y1={TOPO} y2={A - BASE} className="gr-mira" />}
        {pontos.map((p, i) => (
          <g key={i} onMouseEnter={() => setAtivo(i)} onClick={() => setAtivo(ativo === i ? null : i)}>
            <rect x={x(i) - passo / 2} y={0} width={passo} height={A} fill="transparent" />
            <circle cx={x(i)} cy={y(p.saldo)} r={ativo === i || i === iMin ? 4.5 : 3} className={p.saldo < 0 ? "gr-ponto neg" : "gr-ponto"} />
            <text x={x(i)} y={A - BASE + 15} textAnchor="middle" className="gr-eixo">{curto ? p.rotulo.slice(-2) : p.rotulo}</text>
            {curto && <text x={x(i)} y={A - BASE + 28} textAnchor="middle" className="gr-eixo">{p.rotulo.slice(0, 1).toUpperCase()}</text>}
          </g>
        ))}
        <text x={x(iMin)} y={y(vals[iMin]) + (vals[iMin] < 0 ? 16 : -8)} textAnchor="middle" className="gr-rot">{compacto(vals[iMin])}</text>
      </svg>
      {ativo !== null && <Dica linhas={pontos[ativo].dica} x={x(ativo)} largura={L} />}
    </div>
  );
}
