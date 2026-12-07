"use client";
// Painel vivo: aurora laranja no fundo (clara) e números que "sobem" ao abrir. Respeita o modo de menos movimento do celular.
import { useEffect } from "react";

const ler = (t: string) => {
  const m = t.match(/(−|-)?\s*R\$\s*([\d.]+,\d{2})/);
  return m ? { neg: !!m[1], v: Number(m[2].replace(/\./g, "").replace(",", ".")), antes: t.slice(0, m.index), depois: t.slice((m.index ?? 0) + m[0].length) } : null;
};
const fmt = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function PainelLuz() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(".painel-vivo [data-conta]"));
    const alvos = els.map((el) => ({ el, txt: el.textContent ?? "", p: ler(el.textContent ?? "") })).filter((a) => a.p);
    const ini = performance.now(), dur = 1500;
    let id = 0;
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - ini) / dur), e = 1 - Math.pow(1 - t, 4);
      for (const a of alvos) a.el.textContent = t >= 1 ? a.txt : `${a.p!.antes}${a.p!.neg ? "− " : ""}${fmt(a.p!.v * e)}${a.p!.depois}`;
      if (t < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(id); for (const a of alvos) a.el.textContent = a.txt; };
  }, []);
  return <div className="painel-aurora" aria-hidden="true" />;
}
