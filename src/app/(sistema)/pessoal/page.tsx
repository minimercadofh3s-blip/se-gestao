// Pessoal: gastos pessoais pagos pela conta da empresa. Fica SEPARADO e nunca entra nos números da empresa.
import { Kpi, Pill, Titulo } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { retSem, retDet } from "@/lib/dados-exemplo";

export default function Pessoal() {
  const t = soma(retSem.map((r) => r[2]));
  return (
    <>
      <Titulo titulo="Pessoal" sub="Gastos pessoais pagos pela conta da empresa" extra={<Pill tipo="p-mute">Separado: não entra nos números da empresa</Pill>} />
      <div className="grid">
        <Kpi icone="lock" rotulo="Retiradas em novembro" valor={brl(t)} detalhe="conta Itaú da loja" />
        <Kpi icone="pct" rotulo="Parte das saídas da conta" valor="8,9%" detalhe={"de " + brl(80975.71)} />
        <Kpi icone="cal" rotulo="Média por semana" valor={brl(t / 4)} detalhe="4 semanas" />
        <Kpi icone="alert" rotulo="A descobrir" valor={brl(104.54)} detalhe="PagueVeloz, 04/11" cor="y" />
        <div className="card c6">
          <div className="ch"><h2>Retiradas por semana</h2><span className="sub2">novembro</span></div>
          <div className="scroll"><table>
            <tbody>{retSem.map((r) => <tr key={r[0]}><td><b>{r[0]}</b><span className="s">{r[1]}</span></td><td className="n">{brl(r[2])}</td></tr>)}</tbody>
            <tfoot><tr><td>Total</td><td className="n">{brl(t)}</td></tr></tfoot>
          </table></div>
        </div>
        <div className="card c6">
          <div className="ch"><h2>Detalhe da semana 4</h2><span className="sub2">confirmado em 30/11</span></div>
          <div className="scroll"><table>
            <tbody>{retDet.map((r, i) => <tr key={i}><td>{r[0]}</td><td className="n">{brl(r[1])}</td></tr>)}</tbody>
            <tfoot><tr><td>Total</td><td className="n">{brl(soma(retDet.map((r) => r[1])))}</td></tr></tfoot>
          </table></div>
        </div>
      </div>
    </>
  );
}
