import type { ReactNode } from "react";
import { Ico, type NomeIcone } from "./Icone";

/** Cartão de indicador (KPI): ícone, rótulo, valor grande e detalhe. */
/** Texto sempre com inicial maiúscula (padrão dos sistemas profissionais). */
export const cap = <T,>(x: T): T => (typeof x === "string" && x ? ((x[0].toUpperCase() + x.slice(1)) as T) : x);

export function Kpi({
  icone, rotulo, valor, detalhe, cor = "", largura = "c3",
}: { icone: NomeIcone; rotulo: string; valor: ReactNode; detalhe?: ReactNode; cor?: string; largura?: string }) {
  return (
    <div className={"card kpi " + largura}>
      <Ico nome={icone} cor={cor} />
      <div>
        <div className="l">{cap(rotulo)}</div>
        <div className="v">{valor}</div>
        <div className="d">{cap(detalhe)}</div>
      </div>
    </div>
  );
}

/** Etiqueta de status: p-ok (verde), p-warn (amarelo), p-bad (vermelho), p-info (laranja), p-mute (cinza). */
export function Pill({ tipo, children, style }: { tipo: string; children: ReactNode; style?: React.CSSProperties }) {
  return <span className={"pill " + tipo} style={style}>{cap(children)}</span>;
}

/** Barra de progresso. */
export function Prog({ pct, cor, style }: { pct: number; cor?: string; style?: React.CSSProperties }) {
  return (
    <div className="prog" style={style}>
      <i style={{ width: Math.min(100, Math.max(0, pct)) + "%", ...(cor ? { background: cor } : {}) }} />
    </div>
  );
}

/** Título de página com subtítulo. */
export function Titulo({ titulo, sub, extra }: { titulo: string; sub: string; extra?: ReactNode }) {
  return (
    <div className="ph">
      <div><h1>{titulo}</h1><p>{sub}</p></div>
      {extra}
    </div>
  );
}

/** Cabeçalho de cartão. */
export function CardTopo({ titulo, children }: { titulo: ReactNode; children?: ReactNode }) {
  return <div className="ch">{typeof titulo === "string" ? <h2>{titulo}</h2> : titulo}{children}</div>;
}
