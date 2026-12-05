"use client";
// Cartão compacto do Painel: um número só, a comparação (▲ verde quando é bom, ▼ vermelho quando é ruim),
// uma linha de apoio e um mini gráfico dos últimos dias.
// "ⓘ" mostra de onde vem o número. Sem o dado, diz o que falta (nunca R$ 0,00 inventado).
import Link from "next/link";
import { useState } from "react";
import { Svg } from "../Icone";
import { MiniGrafico, type Mini } from "./Graficos";

export type Delta = { texto: string; sobe: boolean; bom: boolean | null };
export type DadosIndicador = {
  rotulo: string;
  href: string;
  valor: string;
  falta?: { texto: string; link?: { href: string; texto: string } };
  delta?: Delta | null;
  nota?: { texto: string; tom?: "bom" | "ruim" | "" };
  mini?: Mini;
  estado?: "warn" | "bad" | "";
  origem: string[];
};

export function Indicador(d: DadosIndicador & { largura?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className={"card tile " + (d.largura ?? "c2") + (d.estado ? " tile-" + d.estado : "")}>
      <div className="tile-topo">
        <Link href={d.href}>{d.rotulo}</Link>
        <button type="button" className="tile-info" aria-expanded={aberto} aria-label="De onde vem este número?" title="De onde vem este número?" onClick={() => setAberto(!aberto)}>{aberto ? "×" : "i"}</button>
      </div>
      {d.falta ? (
        <div className="tile-falta">
          {d.falta.texto} {d.falta.link && <Link href={d.falta.link.href}>{d.falta.link.texto} ›</Link>}
        </div>
      ) : (
        <>
          <div className="tile-v">{d.valor}</div>
          <div className="tile-d">
            {d.delta && (
              <span className={"tile-delta " + (d.delta.bom === null ? "" : d.delta.bom ? "bom" : "ruim")}>
                <Svg nome={d.delta.sobe ? "up" : "down"} />{d.delta.texto}
              </span>
            )}
            {d.nota && <span className={"tile-nota " + (d.nota.tom ?? "")}>{d.nota.texto}</span>}
          </div>
        </>
      )}
      {d.mini && <MiniGrafico {...d.mini} />}
      {aberto && <div className="tile-origem">{d.origem.map((o, i) => <p key={i}>{o}</p>)}</div>}
    </div>
  );
}
