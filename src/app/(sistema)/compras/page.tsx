// Compras › Notas lançadas
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { notas, fixos } from "@/lib/dados-exemplo";

const PROVISAO = 89644.44; // venda prevista do mês × 70% (CMV provisionado)

export default function Notas() {
  const total = soma(notas.map((n) => n[3]));
  return (
    <div className="grid">
      <Kpi icone="cart" rotulo="Compras do mês" valor={brl(total)} detalhe={notas.length + " lançamentos"} />
      <Kpi icone="wallet" rotulo="Provisão do mês" valor={brl(PROVISAO)} detalhe="venda prevista × 70%" />
      <Kpi icone="check" rotulo="Saldo para compras" valor={brl(PROVISAO - total)} detalhe={<><Prog pct={(total / PROVISAO) * 100} style={{ width: "100%" }} />11,2% utilizado</>} cor="g" />
      <Kpi icone="cal" rotulo="Média diária permitida" valor={brl(2871.12)} detalhe="até 31/12" />

      <div className="card c8">
        <div className="ch"><h2>Notas lançadas</h2><Pill tipo="p-warn">1 divergência com o fluxo</Pill></div>
        <div className="scroll"><table>
          <thead><tr><th>Entrada</th><th>Fornecedor</th><th className="hide-s">Documento</th><th>Vencimento</th><th className="n">Valor</th></tr></thead>
          <tbody>
            {notas.map((n, i) => (
              <tr key={i}>
                <td>{n[0]}</td>
                <td><b>{n[1]}</b>{n[2] === "NF 387548" && <span className="s" style={{ color: "var(--warn)" }}>Não lançada no fluxo de caixa</span>}</td>
                <td className="hide-s">{n[2]}</td>
                <td>{n[4]}</td>
                <td className="n">{brl(n[3])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td className="hide-s" /><td /><td className="n">{brl(total)}</td></tr></tfoot>
        </table></div>
      </div>

      <div className="card c4">
        <div className="ch"><h2>Fornecedores fixos</h2><span className="sub2">média semanal</span></div>
        <div className="scroll"><table>
          <tbody>{fixos.map((f) => <tr key={f[0]}><td><b>{f[0]}</b><span className="s">{f[1]}</span></td><td className="n">{brl(f[2])}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td className="n">{brl(soma(fixos.map((f) => f[2])))}</td></tr></tfoot>
        </table></div>
      </div>
    </div>
  );
}
