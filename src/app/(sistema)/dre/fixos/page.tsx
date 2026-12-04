// Custos fixos do mês.
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { CFIX } from "@/lib/dados-exemplo";

export default function Fixos() {
  const t = soma(CFIX.map((c) => c[3]));
  const pessoal = soma(CFIX.filter((c) => ["Pessoal", "Encargos", "Benefícios"].includes(c[0])).map((c) => c[3]));
  return (
    <div className="grid">
      <Kpi icone="wallet" rotulo="Custos fixos por mês" valor={brl(t)} detalhe={CFIX.length + " itens"} />
      <Kpi icone="pct" rotulo="Sobre o faturamento" valor={pc(t / 127213.79)} detalhe="faturamento de novembro" />
      <Kpi icone="users" rotulo="Pessoal e encargos" valor={brl(pessoal)} detalhe={pc(pessoal / t) + " dos fixos"} />
      <Kpi icone="cal" rotulo="Por semana" valor={brl(t / 4.3)} detalhe="para o teto de compras" />
      <div className="card c12">
        <div className="ch"><h2>Custos fixos do mês</h2><span className="sub2">do maior para o menor</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Custo</th><th className="hide-s">Categoria</th><th className="hide-s">Vencimento</th><th style={{ width: "28%" }} className="hide-m">Peso</th><th className="n">Por mês</th></tr></thead>
          <tbody>
            {CFIX.map((c) => (
              <tr key={c[1]}>
                <td><b>{c[1]}</b></td>
                <td className="hide-s"><Pill tipo="p-mute">{c[0]}</Pill></td>
                <td className="hide-s">{c[2]}</td>
                <td className="hide-m"><Prog pct={(c[3] / CFIX[0][3]) * 100} /></td>
                <td className="n">{brl(c[3])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td className="hide-s" /><td className="hide-m" /><td className="n">{brl(t)}</td></tr></tfoot>
        </table></div>
      </div>
    </div>
  );
}
