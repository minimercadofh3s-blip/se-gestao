// Cria Fluxo › Meta semanal: venda real × previsão (efeito no caixa) e o que fazer até domingo.
import { CardTopo } from "@/components/ui";
import type { Ritmo } from "@/lib/criaFluxoRitmo";
import { ddmm } from "@/lib/datas";
import { pc } from "@/lib/formato";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dsem = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");
const sinal = (v: number) => (v >= 0 ? "+" : "−") + brl0(Math.abs(v));

export function RitmoSemana({ rit, hoje, pctMeta, vendaSemana, guardar, retirada, tetoCompras, meta }: {
  rit: Ritmo; hoje: string; pctMeta: number; vendaSemana: number; guardar: number; retirada: number; tetoCompras: number; meta: number;
}) {
  const gordura = meta - guardar - retirada;
  return (
  <div className="c12 card">
    <CardTopo titulo="Venda real × previsão e o que fazer até domingo"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>atualiza a cada fechamento lançado</span></CardTopo>
    <div className="cb rt-duas">
      <div>
        <p className={"rt-tese " + (rit.ritmo == null ? "" : rit.ritmo >= 0 ? "bom" : "ruim")}>
          {rit.ritmo == null
            ? `Nenhuma venda lançada nesta semana ainda. A previsão é vender ${brl0(rit.previstoSemana)}.`
            : <>Em {rit.lancados} {rit.lancados > 1 ? "dias" : "dia"}, vendeu <b>{brl0(rit.vendido)}</b> contra {brl0(rit.previstoDosLancados)} previstos: <b>{rit.ritmo >= 0 ? "+" : "−"}{pc(Math.abs(rit.ritmo), 1)}</b>.
              {" "}Isso {rit.efeitoNaSemana >= 0 ? "colocou" : "tirou"} <b>{brl0(Math.abs(rit.efeitoNaSemana))}</b> {rit.efeitoNaSemana >= 0 ? "a mais" : ""} no caixa da semana (débito, Pix e dinheiro){Math.abs(rit.efeitoProxima) >= 1 ? <> e {sinal(rit.efeitoProxima)} caem na semana que vem</> : null}.</>}
        </p>
        <div className="scroll"><table className="hf-t">
          <thead><tr><th>Dia</th><th className="n">Previsto</th><th className="n">Vendido</th><th className="n">Diferença</th><th className="n">No caixa</th></tr></thead>
          <tbody>
            {rit.dias.map((d) => (
              <tr key={d.data} className={d.data === hoje ? "rt-hoje" : ""}>
                <th>{dsem(d.data).slice(0, 3)} {ddmm(d.data)}{d.efeitoCaixa != null && <small>débito cai {ddmm(d.debitoCai)}</small>}</th>
                <td className="n">{d.previsto ? brl0(d.previsto) : "fechada"}</td>
                <td className="n">{d.vendido == null ? "—" : brl0(d.vendido)}</td>
                <td className={"n " + (d.diferenca == null ? "" : d.diferenca >= 0 ? "rt-mais" : "rt-menos")}>{d.diferenca == null ? "" : sinal(d.diferenca)}</td>
                <td className={"n " + (d.efeitoCaixa == null ? "" : d.efeitoCaixa >= 0 ? "rt-mais" : "rt-menos")}>{d.efeitoCaixa == null ? "" : sinal(d.efeitoCaixa)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="cf-nota">A coluna “No caixa” é a diferença em débito, Pix e dinheiro, que pagam os boletos. O débito cai no dia útil seguinte e o dinheiro conta no dia seguinte. Crédito e vale ficam fora.</p>
      </div>
      <div>
        <h3 className="hf-h">O que fazer até domingo</h3>
        <div className="kv"><span>Guardar<small>{pc(pctMeta, 0)} da venda da semana ({brl0(vendaSemana)})</small></span><b>{brl0(guardar)}</b></div>
        <div className="kv"><span>Retirada<small>pró-labore da semana</small></span><b>no máximo {brl0(retirada)}</b></div>
        <div className="kv"><span>Compras novas<small>teto: 65% da venda da semana passada</small></span><b>até {brl0(tetoCompras)}</b></div>
        <div className="kv tot"><span>A semana gera de caixa<small>débito + Pix + dinheiro − pagamentos</small></span><b className={meta < 0 ? "ruim" : ""}>{brl0(meta)}</b></div>
        <div className={"rt-veredito " + (gordura >= 0 ? "bom" : "ruim")}>
          {gordura >= 0
            ? <>Dá para guardar {brl0(guardar)} e retirar {brl0(retirada)}, e ainda sobram <b>{brl0(gordura)}</b> de folga. Se quiser reforçar a reserva, guarde a folga também.</>
            : meta >= guardar
              ? <>Faltam <b>{brl0(-gordura)}</b> para guardar {brl0(guardar)} e retirar {brl0(retirada)}. Para manter a meta de guardar, <b>retire no máximo {brl0(meta - guardar)}</b> nesta semana.</>
              : <>A semana gera só {brl0(Math.max(0, meta))}: não dá para guardar {brl0(guardar)} e retirar {brl0(retirada)}. <b>Não retire nesta semana</b>, segure as compras do roteiro que puderem esperar e guarde o que sobrar{meta > 0 ? ` (${brl0(meta)})` : ""}.</>}
        </div>
        <p className="cf-nota">Tudo aqui é recalculado quando o fechamento do dia é lançado: vendeu mais, a folga sobe; vendeu menos, a tela mostra o que cortar.</p>
      </div>
    </div>
  </div>
  );
}
