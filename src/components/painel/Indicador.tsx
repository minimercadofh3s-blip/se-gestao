"use client";
// Cartão de indicador do Painel:
// - número grande + comparação com seta (▲ verde quando é bom, ▼ vermelho quando é ruim);
// - "de onde vem?": mostra a conta e a fonte do número (transparência = confiança);
// - quando falta o dado, diz o que falta em vez de mostrar R$ 0,00.
import Link from "next/link";
import { useState } from "react";
import { Ico, Svg, type NomeIcone } from "../Icone";

export type Delta = { texto: string; sobe: boolean; bom: boolean | null };
export type DadosIndicador = {
  icone: NomeIcone;
  rotulo: string;
  valor: string;
  /** Sem o dado: mostra o aviso no lugar do valor. */
  falta?: { texto: string; link?: { href: string; texto: string } };
  delta?: Delta | null;
  linhas?: { texto: string; tom?: "bom" | "ruim" | "" }[];
  barra?: { pct: number; marca?: number; tom?: "bom" | "ruim" | "" };
  estado?: "ok" | "warn" | "bad" | "";
  origem: string[];
  link?: { href: string; texto: string };
};

const COR = { ok: "g", warn: "y", bad: "r", "": "" } as const;

export function Indicador(d: DadosIndicador) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className={"card ind c3" + (d.estado ? " ind-" + d.estado : "")}>
      <div className="ind-topo">
        <Ico nome={d.icone} cor={COR[d.estado ?? ""]} />
        <span className="ind-rot">{d.rotulo}</span>
        <button type="button" className="ind-info" aria-expanded={aberto} onClick={() => setAberto(!aberto)} title="De onde vem este número?">
          {aberto ? "fechar" : "de onde vem?"}
        </button>
      </div>
      {d.falta ? (
        <div className="ind-falta">
          <span>{d.falta.texto}</span>
          {d.falta.link && <Link href={d.falta.link.href}>{d.falta.link.texto} ›</Link>}
        </div>
      ) : (
        <div className="ind-v">
          <span>{d.valor}</span>
          {d.delta && (
            <span className={"ind-delta " + (d.delta.bom === null ? "" : d.delta.bom ? "bom" : "ruim")}>
              <Svg nome={d.delta.sobe ? "up" : "down"} />{d.delta.texto}
            </span>
          )}
        </div>
      )}
      {d.barra && (
        <div className="ind-barra" aria-hidden="true">
          <i className={d.barra.tom ?? ""} style={{ width: Math.min(100, Math.max(0, d.barra.pct * 100)) + "%" }} />
          {d.barra.marca !== undefined && <b style={{ left: Math.min(100, d.barra.marca * 100) + "%" }} />}
        </div>
      )}
      {d.linhas?.map((l, i) => <div key={i} className={"ind-l " + (l.tom ?? "")}>{l.texto}</div>)}
      {aberto && <div className="ind-origem">{d.origem.map((o, i) => <p key={i}>{o}</p>)}</div>}
      {d.link && <Link className="ind-link" href={d.link.href}>{d.link.texto} ›</Link>}
    </div>
  );
}
