// Banco › Recebimentos por forma de pagamento
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { receb } from "@/lib/dados-exemplo";

export default function Recebimentos() {
  const t = soma(receb.map((r) => r[1]));
  const banco = soma(receb.filter((r) => r[3] === "Itaú").map((r) => r[1]));
  return (
    <div className="grid">
      <Kpi icone="card" rotulo="Recebido em dezembro" valor={brl(t)} detalhe="3 dias de venda" />
      <Kpi icone="swap" rotulo="Cai no banco" valor={brl(banco)} detalhe={pc(banco / t) + " das vendas"} />
      <Kpi icone="cash" rotulo="Fica no caixa" valor={brl(2440)} detalhe="dinheiro, usado para fornecedores" />
      <Kpi icone="users" rotulo="Convênio a receber" valor={brl(225.76)} detalhe="fechamento mensal" />
      <div className="card c12">
        <div className="ch"><h2>Recebimentos por forma de pagamento</h2><span className="sub2">prazos de liquidação</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Forma</th><th>Prazo</th><th className="hide-s">Destino</th><th style={{ width: "30%" }} className="hide-s">Participação</th><th className="n">Valor</th></tr></thead>
          <tbody>
            {receb.map((r) => (
              <tr key={r[0]}>
                <td><b>{r[0]}</b></td>
                <td><Pill tipo="p-mute">{r[2]}</Pill></td>
                <td className="hide-s">{r[3]}</td>
                <td className="hide-s"><div style={{ display: "flex", gap: 10, alignItems: "center" }}><Prog pct={(r[1] / t) * 100} style={{ flex: 1 }} /><span style={{ color: "var(--mute)", width: 46, textAlign: "right" }}>{pc(r[1] / t)}</span></div></td>
                <td className="n">{brl(r[1])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td className="hide-s" /><td className="hide-s" /><td className="n">{brl(t)}</td></tr></tfoot>
        </table></div>
      </div>
    </div>
  );
}
