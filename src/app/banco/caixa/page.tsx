// Banco › Caixa da loja
import { Kpi, Pill } from "@/components/ui";
import { brl } from "@/lib/formato";

const MOV: [string, string, number, number, number, string][] = [
  ["01/12", "Ter", 910, 16, 232.47, "—"],
  ["02/12", "Qua", 700, 255.25, -61.38, "Broa de milho " + brl(28)],
  ["03/12", "Qui", 830, 75, 10.6, "Torta " + brl(75)],
];

export default function Caixa() {
  return (
    <div className="grid">
      <Kpi icone="check" rotulo="Diferença acumulada" valor={"+" + brl(181.69)} detalhe={<Pill tipo="p-ok">sobra</Pill>} cor="g" />
      <Kpi icone="cal" rotulo="Dias com falta / sobra" valor="1 / 2" detalhe={"maior falta " + brl(-61.38)} />
      <Kpi icone="cash" rotulo="Sangrias" valor={brl(346.25)} detalhe="em dezembro" />
      <Kpi icone="wallet" rotulo="Dinheiro recebido" valor={brl(2440)} detalhe="18,3% das vendas" />
      <div className="card c12">
        <div className="ch"><h2>Movimento do caixa</h2><span className="sub2">dezembro</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Data</th><th className="n">Dinheiro</th><th className="n">Sangria</th><th className="n">Diferença</th><th className="hide-s">Pagamentos feitos com dinheiro do caixa</th></tr></thead>
          <tbody>
            {MOV.map((m) => (
              <tr key={m[0]}>
                <td><b>{m[0]}</b><span className="s">{m[1]}</span></td>
                <td className="n">{brl(m[2])}</td>
                <td className="n">{brl(m[3])}</td>
                <td className="n"><Pill tipo={m[4] >= 0 ? "p-ok" : "p-bad"}>{(m[4] >= 0 ? "+" : "") + brl(m[4])}</Pill></td>
                <td className="hide-s" style={m[5] === "—" ? { color: "var(--mute)" } : undefined}>{m[5]}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
