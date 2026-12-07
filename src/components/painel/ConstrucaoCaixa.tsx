// Painel › Construção do caixa: só números. Meta da semana, quanto vai fechar, planejado × construído e o dia a dia.
import Link from "next/link";
import type { Construcao } from "@/lib/construcaoCaixa";
import { ddmm } from "@/lib/datas";

const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const n = (v: number) => "R$ " + Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const s = (v: number) => (v >= 0 ? "+ " : "− ") + n(v);
const cor = (v: number) => (Math.abs(v) < 1 ? "var(--mute)" : v > 0 ? "var(--ok)" : "var(--bad)");
const dia = (d: string) => `${SEM[new Date(d + "T12:00:00Z").getUTCDay()]} ${ddmm(d)}`;

export function ConstrucaoCaixa({ c }: { c: Construcao }) {
  const bom = c.diferenca >= 0;
  return (
    <div className="card c12 cc luz">
      <div className="ch"><h2>Construção do caixa · semana {ddmm(c.ini)} a {ddmm(c.fim)}</h2><Link className="sub2" href="/cria-fluxo/mensal">plano do mês ›</Link></div>
      <div className="cc-topo">
        <div className="cc-box"><small>Meta da semana</small><b data-conta>{n(c.meta)}</b></div>
        <div className={"cc-box " + (c.vaiFechar >= c.meta ? "cc-bom" : "cc-ruim")}><small>Vai fechar em</small><b data-conta>{c.vaiFechar < 0 ? "− " : ""}{n(c.vaiFechar)}</b></div>
      </div>
      <div className="cc-linhas">
        <div><span>Planejado até hoje</span><b>{s(c.planejado)}</b></div>
        <div><span>Construído até hoje</span><b>{s(c.construido)}</b></div>
        <div className="cc-dif"><span>{bom ? "▲ Acima do planejado" : "▼ Abaixo do planejado"}</span><b style={{ color: cor(c.diferenca) }}>{s(c.diferenca)}</b></div>
        {c.aPagarSemana ? <div><span>Boletos que ainda vencem na semana<small style={{ display: "block", color: "var(--mute)", fontSize: 11.5 }}>já descontados no “Vai fechar em”</small></span><b style={{ color: "var(--bad)" }}>− {n(c.aPagarSemana)}</b></div> : null}
        <p className="sub2">Construído = quanto o saldo do Itaú mudou (extrato) + o dinheiro que ficou na loja (dinheiro das vendas − sangria − compras pagas em dinheiro). Desde a abertura em {ddmm(c.abertura)}.</p>
      </div>
      <div className="cc-dias">
        {c.dias.map((x) => (
          <div key={x.data}>
            <b>{dia(x.data)}</b>
            <div><small>Venda</small>{x.venda != null ? <><b>{n(x.venda)}</b><small style={{ color: cor(x.venda - x.vendaPlan) }}>{Math.abs(x.venda - x.vendaPlan) < 1 ? "igual ao planejado" : `${s(x.venda - x.vendaPlan)} do planejado`}</small></> : <small>planejada {n(x.vendaPlan)}</small>}</div>
            <div className="cc-dir"><small>Caixa do dia</small>{x.caixa != null ? <><b style={{ color: x.caixa < 0 ? "var(--bad)" : "var(--ink)" }}>{s(x.caixa)}</b><small style={{ color: cor(x.caixa - x.caixaPlan) }}>{x.parcial ? "parcial · " : ""}{`${s(x.caixa - x.caixaPlan)} do planejado`}</small></> : <small>aguardando extrato</small>}</div>
          </div>
        ))}
        <p className="sub2">{c.faltam > 0 ? <>Faltam {c.diasQueFaltam} {c.diasQueFaltam === 1 ? "dia" : "dias"}: precisa construir <b style={{ color: "var(--ink)" }}>{n(c.faltam)}</b> para bater a meta da semana{c.aPagarSemana ? " (já contando os boletos)" : ""}.</> : <>Meta da semana já batida ✓</>}
          {" "}Mês: construído <b style={{ color: "var(--ink)" }}>{s(c.mes.construido)}</b> de meta {n(c.mes.meta)} (planejado até agora {n(c.mes.planejado)}).</p>
      </div>
    </div>
  );
}
