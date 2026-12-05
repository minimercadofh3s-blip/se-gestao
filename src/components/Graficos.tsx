"use client";
// Gráficos simples em SVG, que se ajustam à largura da tela (celular primeiro).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { brl, pc } from "@/lib/formato";

type P = { l: number; r: number; t: number; b: number };

function Figura({ altura = 240, rotulo, desenho }: { altura?: number; rotulo: string; desenho: (w: number, h: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTam([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [w, h] = tam;
  return (
    <div className="fig" ref={ref} style={{ minHeight: altura }}>
      <svg role="img" aria-label={rotulo}>{w > 0 && desenho(w, h)}</svg>
    </div>
  );
}

function Eixo({ W, p, y, valores, fmt }: { W: number; p: P; y: (v: number) => number; valores: number[]; fmt: (v: number) => string }) {
  return (
    <>
      {valores.map((v) => (
        <g key={v}>
          <line x1={p.l} x2={W - p.r} y1={y(v)} y2={y(v)} stroke="var(--line)" />
          <text x={p.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mute)">{fmt(v)}</text>
        </g>
      ))}
    </>
  );
}
const mil = (v: number) => (v / 1000).toLocaleString("pt-BR") + " mil";

export function GraficoMargem({ dados }: { dados: { rotulo: string; valor: number }[] }) {
  return (
    <Figura rotulo="Margem real diária" desenho={(W, H) => {
      if (dados.length < 2) return null;
      const vs = dados.map((d) => d.valor);
      const lo = Math.floor(Math.min(...vs) * 50) / 50;
      const hi = Math.max(lo + 0.02, Math.ceil(Math.max(...vs) * 50) / 50);
      const marcas: number[] = [];
      for (let v = lo; v <= hi + 1e-9; v += 0.02) marcas.push(Math.round(v * 1000) / 1000);
      const p = { l: 42, r: 14, t: 10, b: 26 };
      const x = (i: number) => p.l + (i * (W - p.l - p.r)) / (dados.length - 1);
      const y = (v: number) => p.t + ((hi - v) / (hi - lo)) * (H - p.t - p.b);
      const passo = Math.max(1, Math.ceil(dados.length / (W < 520 ? 5 : 10)));
      const pts = dados.map((m, i) => x(i).toFixed(1) + " " + y(m.valor).toFixed(1));
      return (
        <>
          <Eixo W={W} p={p} y={y} valores={marcas.length > 8 ? marcas.filter((_, i) => i % 2 === 0) : marcas} fmt={(v) => Math.round(v * 100) + "%"} />
          {dados.map((m, i) => (i % passo === 0 || i === dados.length - 1) && (
            <text key={m.rotulo + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--mute)">{m.rotulo}</text>
          ))}
          <defs>
            <linearGradient id="ga" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ea580c" stopOpacity=".22" /><stop offset="1" stopColor="#ea580c" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M${pts.join(" L")} L${x(dados.length - 1)} ${H - p.b} L${p.l} ${H - p.b}Z`} fill="url(#ga)" />
          <path d={`M${pts.join(" L")}`} fill="none" stroke="var(--brand)" strokeWidth="2.2" strokeLinejoin="round" />
          {dados.map((m, i) => (
            <circle key={m.rotulo + i} cx={x(i)} cy={y(m.valor)} r="2.6" fill="var(--card)" stroke="var(--brand)" strokeWidth="1.6"><title>{m.rotulo + ": " + pc(m.valor)}</title></circle>
          ))}
        </>
      );
    }} />
  );
}

export type BarraDia = { rotulo: string; detalhe: string; atual: number | null; anterior: number | null };

export function GraficoVendas({ dados }: { dados: BarraDia[] }) {
  return (
    <Figura rotulo="Faturamento diário" desenho={(W, H) => {
      const maior = Math.max(1, ...dados.flatMap((r) => [r.atual ?? 0, r.anterior ?? 0]));
      const mx = escala(maior), p = { l: 52, r: 10, t: 10, b: 26 };
      const gw = (W - p.l - p.r) / Math.max(1, dados.length), bw = Math.min(26, gw / 3);
      const y = (v: number) => p.t + (1 - v / mx) * (H - p.t - p.b);
      return (
        <>
          <Eixo W={W} p={p} y={y} valores={[0, mx / 4, mx / 2, (mx * 3) / 4, mx]} fmt={mil} />
          {dados.map((r, i) => {
            const cx = p.l + gw * i + gw / 2;
            return (
              <g key={r.rotulo + i}>
                {r.anterior != null && <rect x={cx - bw - 2} y={y(r.anterior)} width={bw} height={y(0) - y(r.anterior)} rx="4" fill="#d6d3d1"><title>{`${r.rotulo} semana anterior: ${brl(r.anterior)}`}</title></rect>}
                {r.atual != null && <rect x={cx + 2} y={y(r.atual)} width={bw} height={y(0) - y(r.atual)} rx="4" fill="var(--brand)"><title>{`${r.rotulo} ${r.detalhe}: ${brl(r.atual)}`}</title></rect>}
                <text x={cx} y={H - 6} textAnchor="middle" fontSize="11.5" fill="var(--mute)">{r.rotulo}</text>
              </g>
            );
          })}
        </>
      );
    }} />
  );
}

/** Escala "redonda" para o eixo: 0, 2.500, 5.000… */
function escala(max: number): number {
  const passos = [1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
  return passos.find((p) => p >= max) ?? Math.ceil(max / 100000) * 100000;
}

export function GraficoSaldoSemanal({ dados }: { dados: { rotulo: string; saldo: number }[] }) {
  return (
    <Figura altura={318} rotulo="Saldo semanal" desenho={(W, H) => {
      const mx = escala(Math.max(1, ...dados.map((d) => d.saldo)));
      const p = { l: 46, r: 8, t: 10, b: 26 }, n = Math.max(1, dados.length);
      const gw = (W - p.l - p.r) / n, bw = Math.min(34, gw * 0.5);
      const y = (v: number) => p.t + (1 - Math.max(0, v) / mx) * (H - p.t - p.b);
      return (
        <>
          <Eixo W={W} p={p} y={y} valores={[0, mx / 2, mx]} fmt={mil} />
          {dados.map((r, i) => {
            const cx = p.l + gw * i + gw / 2;
            return (
              <g key={r.rotulo}>
                <rect x={cx - bw / 2} y={y(r.saldo)} width={bw} height={y(0) - y(r.saldo)} rx="5" fill={r.saldo < 500 ? "var(--bad)" : "var(--brand)"}><title>{`${r.rotulo}: ${brl(r.saldo)}`}</title></rect>
                <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--mute)">Sem {i + 1}</text>
              </g>
            );
          })}
        </>
      );
    }} />
  );
}

export function GraficoPrevisao({ dados }: { dados: { rotulo: string; saldo: number }[] }) {
  return (
    <Figura altura={280} rotulo="Saldo previsto por dia" desenho={(W, H) => {
      const lim = escala(Math.max(1000, ...dados.map((d) => Math.abs(d.saldo))));
      const lo = Math.min(0, ...dados.map((d) => d.saldo)) < 0 ? -lim : 0, hi = lim;
      const p = { l: 56, r: 12, t: 12, b: 28 }, n = Math.max(1, dados.length);
      const x = (i: number) => p.l + ((i + 0.5) * (W - p.l - p.r)) / n;
      const y = (v: number) => p.t + ((hi - v) / (hi - lo)) * (H - p.t - p.b);
      const bw = Math.min(30, ((W - p.l - p.r) / n) * 0.55);
      const marcas = lo < 0 ? [-lim, -lim / 2, 0, lim / 2, lim] : [0, lim / 2, lim];
      const passo = Math.ceil(n / Math.max(1, Math.floor(W / 46)));
      return (
        <>
          <Eixo W={W} p={p} y={y} valores={marcas} fmt={mil} />
          <line x1={p.l} x2={W - p.r} y1={y(0)} y2={y(0)} stroke="var(--ink2)" strokeWidth="1.2" />
          {dados.map((r, i) => {
            const v = r.saldo, cx = x(i), y0 = y(0), yv = y(v);
            return (
              <g key={r.rotulo}>
                <rect x={cx - bw / 2} y={Math.min(y0, yv)} width={bw} height={Math.max(1, Math.abs(yv - y0))} rx="4" fill={v < 0 ? "var(--bad)" : "var(--brand)"}><title>{`${r.rotulo}: ${brl(v)}`}</title></rect>
                {i % passo === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--mute)">{r.rotulo}</text>}
              </g>
            );
          })}
        </>
      );
    }} />
  );
}

/** Custo real da folha mês a mês (barras) com o custo previsto de hoje (linha tracejada). */
export function GraficoFolha({ dados, previsto }: { dados: { rotulo: string; valor: number }[]; previsto: number }) {
  return (
    <Figura altura={260} rotulo="Custo real da folha por mês" desenho={(W, H) => {
      const mx = escala(Math.max(1, previsto, ...dados.map((d) => d.valor)));
      const p = { l: 46, r: 8, t: 10, b: 26 }, n = Math.max(1, dados.length);
      const gw = (W - p.l - p.r) / n, bw = Math.min(34, gw * 0.55);
      const y = (v: number) => p.t + (1 - Math.max(0, v) / mx) * (H - p.t - p.b);
      const passo = Math.max(1, Math.ceil(n / (W < 520 ? 6 : 12)));
      return (
        <>
          <Eixo W={W} p={p} y={y} valores={[0, mx / 2, mx]} fmt={mil} />
          {dados.map((r, i) => {
            const cx = p.l + gw * i + gw / 2;
            return (
              <g key={r.rotulo + i}>
                <rect x={cx - bw / 2} y={y(r.valor)} width={bw} height={y(0) - y(r.valor)} rx="5" fill={previsto && r.valor > previsto * 1.05 ? "var(--bad)" : "var(--brand)"}><title>{`${r.rotulo}: ${brl(r.valor)}`}</title></rect>
                {(i % passo === 0 || i === n - 1) && <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--mute)">{r.rotulo}</text>}
              </g>
            );
          })}
          {previsto > 0 && <line x1={p.l} x2={W - p.r} y1={y(previsto)} y2={y(previsto)} stroke="var(--ink2, #57534e)" strokeDasharray="5 4" strokeWidth="1.5"><title>{"Previsto: " + brl(previsto)}</title></line>}
        </>
      );
    }} />
  );
}
