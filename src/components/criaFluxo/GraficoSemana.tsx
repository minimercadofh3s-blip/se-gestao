"use client";
// Evolução semanal: geração de caixa acumulada dia a dia (linha laranja = dias com venda lançada,
// tracejado = projeção) e a meta da semana (ponto no domingo). Uma escala só, com o zero marcado.
import { useEffect, useRef, useState } from "react";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";

export type PontoSemana = { data: string; acumulado: number | null; estimado: boolean };
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dsem = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const curto = (v: number) => (Math.abs(v) < 0.5 ? "0" : Math.abs(v) >= 1000 ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : Math.round(v).toLocaleString("pt-BR"));

export function GraficoSemana({ pontos, meta }: { pontos: PontoSemana[]; meta: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [dica, setDica] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const h = 280, pe = 46, pd = 16, pt = 18, pb = 40;
  const vals = [0, meta, ...pontos.map((p) => p.acumulado ?? 0)];
  let min = Math.min(...vals), max = Math.max(...vals);
  const folga = (max - min) * 0.12 || 500;
  min -= folga; max += folga;
  const x = (i: number) => pe + ((w - pe - pd) * (i + 0.5)) / 7;
  const y = (v: number) => pt + ((max - v) / (max - min)) * (h - pt - pb);
  const passo = Math.pow(10, Math.floor(Math.log10((max - min) / 4 || 1)));
  const marcas: number[] = [];
  const st = [1, 2, 5, 10].map((k) => k * passo).find((s) => (max - min) / s <= 5) ?? passo * 10;
  for (let v = Math.ceil(min / st) * st; v <= max; v += st) marcas.push(v);

  const com = pontos.map((p, i) => ({ ...p, i })).filter((p) => p.acumulado != null);
  const real = com.filter((p) => !p.estimado);
  const ultimoReal = real.at(-1);
  const proj = com.filter((p) => p.estimado);
  const caminho = (l: typeof com) => l.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.acumulado!).toFixed(1)}`).join("");
  const projL = ultimoReal && proj.length ? [ultimoReal, ...proj] : proj;

  return (
    <div className="cf-fig" ref={ref} onMouseLeave={() => setDica(null)}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Geração de caixa acumulada na semana; meta de ${brl(meta)}`}>
        {marcas.map((v) => (
          <g key={v}>
            <line x1={pe} x2={w - pd} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v === 0 ? 1.5 : 1} />
            <text x={pe - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mute)">{curto(v)}</text>
          </g>
        ))}
        {pontos.map((p, i) => (
          <text key={p.data} x={x(i)} y={h - 22} textAnchor="middle" fontSize="11" fill="var(--mute)">
            <tspan x={x(i)} fontWeight="600">{dsem(p.data)}</tspan><tspan x={x(i)} dy="14">{ddmm(p.data)}</tspan>
          </text>
        ))}
        {projL.length > 1 && <path d={caminho(projL)} fill="none" stroke="var(--mute)" strokeWidth="2" strokeDasharray="5 4" />}
        {real.length > 1 && <path d={caminho(real)} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" />}
        {com.map((p) => <circle key={p.data} cx={x(p.i)} cy={y(p.acumulado!)} r="4" fill={p.estimado ? "var(--card)" : "var(--brand)"} stroke={p.estimado ? "var(--mute)" : "var(--card)"} strokeWidth="2" />)}
        <circle cx={x(6)} cy={y(meta)} r="6" fill="var(--ink)" stroke="var(--card)" strokeWidth="2" />
        <text x={x(6) - 10} y={y(meta) - 10} textAnchor="end" fontSize="12" fontWeight="700" fill="var(--ink)">Meta {brl(meta)}</text>
        {pontos.map((p, i) => (
          <rect key={p.data} x={x(i) - (w - pe - pd) / 14} y={pt} width={(w - pe - pd) / 7} height={h - pt - pb} fill="transparent"
            onMouseEnter={() => setDica(i)} onClick={() => setDica(i)} />
        ))}
      </svg>
      {dica != null && pontos[dica] && (
        <div className="cf-dica" style={{ left: x(dica), top: y(pontos[dica].acumulado ?? 0) }}>
          {dsem(pontos[dica].data)} {ddmm(pontos[dica].data)} · {pontos[dica].acumulado == null ? "sem dados" : `${brl(pontos[dica].acumulado!)} ${pontos[dica].estimado ? "(projeção)" : "(venda lançada)"}`}
        </div>
      )}
    </div>
  );
}
