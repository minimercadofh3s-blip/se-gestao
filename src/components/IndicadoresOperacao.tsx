// Indicadores da operação: clientes, clientes por dia e ticket médio, comparados com outro período (ou com a meta),
// e quanto da diferença da venda por dia veio dos clientes e quanto do ticket. Usado na DRE e no Painel.
import type { OperacaoMes } from "@/lib/dreOrcado";

const num = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const n0 = (x: number) => Math.round(x).toLocaleString("pt-BR");
function cmp(a: number, b: number | null) {
  if (b == null || !b) return null;
  const r = a / b - 1;
  if (Math.abs(r) < 0.0005) return <span>0,0%</span>;
  return <span className={r > 0 ? "bom" : "ruim"}>{(r > 0 ? "+" : "−") + num(Math.abs(r) * 100, 1) + "%"}</span>;
}

export function IndicadoresOperacao({ op, base, meta, rotulo, nomeBase, totalComparavel = true, fonte, className = "dx-op" }: {
  op: OperacaoMes;
  /** O período de comparação (mesmo número de dias, de preferência). Sem ele, só a meta. */
  base?: OperacaoMes | null;
  /** Comparar com a meta (ticket e clientes por dia) em vez do período base. */
  meta?: { ticket?: number; clientes?: number } | null;
  rotulo: string; nomeBase: string; totalComparavel?: boolean; fonte?: string; className?: string;
}) {
  const ticket = op.fat / op.cli, porDia = op.cli / op.dias;
  const bTicket = meta ? meta.ticket ?? null : base ? base.fat / base.cli : null;
  const bDia = meta ? meta.clientes ?? null : base ? base.cli / base.dias : null;
  const bCli = meta ? (meta.clientes ? meta.clientes * op.dias : null) : base && totalComparavel ? base.cli : null;
  const vs = meta ? "vs meta" : "vs " + nomeBase;
  const f = (x: number) => (x >= 0 ? "+" : "−") + "R$\u00a0" + n0(Math.abs(x));
  return (
    <section className={className} aria-label="Indicadores da operação">
      <div className="dx-op-tit">{rotulo}<small>{op.dias} {op.dias === 1 ? "dia" : "dias"} com venda{fonte ? " · " + fonte : ""}</small></div>
      <div className="dx-op-g">
        <div><span>Clientes</span><b>{n0(op.cli)}</b><small>{cmp(op.cli, bCli) ?? "–"} {bCli != null && vs}</small></div>
        <div><span>Clientes por dia</span><b>{n0(porDia)}</b><small>{cmp(porDia, bDia) ?? "–"} {bDia != null && vs}</small></div>
        <div><span>Ticket médio</span><b>R$ {num(ticket, 2)}</b><small>{cmp(ticket, bTicket) ?? "–"} {bTicket != null && vs}</small></div>
      </div>
      {!meta && base && (
        <p className="dx-op-pq">
          {(() => {
            const vDia = op.fat / op.dias, vDiaA = base.fat / base.dias;
            const pelosClientes = (porDia - bDia!) * bTicket!, peloTicket = (ticket - bTicket!) * porDia;
            return `Venda por dia: R$\u00a0${n0(vDia)} contra R$\u00a0${n0(vDiaA)} em ${nomeBase} (${f(vDia - vDiaA)}). Pelos clientes: ${f(pelosClientes)} por dia; pelo ticket: ${f(peloTicket)} por dia.`;
          })()}
        </p>
      )}
    </section>
  );
}
