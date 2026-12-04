// Banco › Agenda de pagamentos
import Link from "next/link";
import { Kpi, Pill } from "@/components/ui";
import { brl, dd, soma } from "@/lib/formato";
import { contas, hoje, proximos, totHoje, SALDO, DEBITO_ONTEM, HOJE } from "@/lib/dados-exemplo";

export default function Agenda() {
  return (
    <div className="grid">
      <Kpi icone="cal" rotulo="Vence hoje" valor={brl(totHoje)} detalhe={hoje.length + " boletos"} cor="y" />
      <Kpi icone="wallet" rotulo="Saldo antes dos boletos" valor={brl(SALDO)} detalhe="Itaú em 03/12" />
      <Kpi icone="alert" rotulo="Resultado do dia" valor={brl(SALDO + DEBITO_ONTEM - totHoje)} detalhe="com o débito de 03/12; sem Pix e crédito" cor="r" />
      <Kpi icone="swap" rotulo="Próximos 7 dias" valor={brl(soma(proximos.map((c) => c[3])))} detalhe={proximos.length + " boletos de 07 a 11/12"} />

      <div className="card c12">
        <div className="ch"><h2>Agenda de débitos</h2><Link className="sub2" href="/boletos">abrir todos os boletos</Link></div>
        {[4, 7, 8, 9, 10, 11, 14, 15, 16].map((d) => {
          const l = contas.filter((c) => !c[5] && c[0] === d);
          if (!l.length) return null;
          return (
            <details className="day" key={d} open={d === HOJE}>
              <summary>
                <span><b>{dd(d)}</b> <span style={{ color: "var(--mute)" }}>· {l.length} boletos</span> {d === HOJE && <Pill tipo="p-warn">Hoje</Pill>}</span>
                <b>{brl(soma(l.map((c) => c[3])))}</b>
              </summary>
              <div className="scroll"><table><tbody>
                {l.map((c, i) => (
                  <tr key={i}>
                    <td><b>{c[1]}</b><span className="s">{c[2]}{c[6] ? " · " + c[6] : ""}</span></td>
                    <td className="hide-s">{c[4]}</td>
                    <td className="n">{brl(c[3])}</td>
                  </tr>
                ))}
              </tbody></table></div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
