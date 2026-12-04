// Banco › Conciliação
import { Kpi, Pill } from "@/components/ui";
import { brl } from "@/lib/formato";
import { semConc, pendConc, entNov, saiNov } from "@/lib/dados-exemplo";

export default function Conciliacao() {
  return (
    <div className="grid">
      <Kpi icone="check" rotulo="Semanas conferidas" valor="4 de 4" detalhe={<Pill tipo="p-ok">saldo bateu em todas</Pill>} cor="g" />
      <Kpi icone="up" rotulo="Entradas em novembro" valor={brl(entNov)} detalhe="cartão, Pix e devoluções" cor="g" />
      <Kpi icone="down" rotulo="Saídas em novembro" valor={brl(saiNov)} detalhe="boletos, Pix e despesas" cor="r" />
      <Kpi icone="alert" rotulo="Pendências em aberto" valor="4" detalhe={brl(1596.52) + " a explicar"} cor="y" />

      <div className="card c12">
        <div className="ch"><h2>Fechamento por semana</h2><span className="sub2">Itaú · ag. 6664 · c/c 99096-4</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Semana</th><th className="n">Saldo inicial</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo final</th><th className="n hide-s">Boletos previstos</th><th className="n hide-s">Boletos pagos</th><th>Situação</th></tr></thead>
          <tbody>
            {semConc.map((s) => (
              <tr key={s[0]}>
                <td><b>{s[0]}</b><span className="s">{s[1]}</span></td>
                <td className="n">{brl(s[2])}</td>
                <td className="n" style={{ color: "var(--ok)" }}>+{brl(s[3])}</td>
                <td className="n" style={{ color: "var(--bad)" }}>−{brl(s[4])}</td>
                <td className="n"><b>{brl(s[5])}</b></td>
                <td className="n hide-s">{brl(s[6])}</td>
                <td className="n hide-s">{brl(s[7])}</td>
                <td><Pill tipo="p-ok">Conciliado</Pill></td>
              </tr>
            ))}
            <tr><td><b>30/11</b><span className="s">folha</span></td><td colSpan={4} style={{ color: "var(--mute)" }}>Aguardando extrato</td><td className="hide-s" /><td className="hide-s" /><td><Pill tipo="p-mute">Pendente</Pill></td></tr>
          </tbody>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Itens a explicar</h2><span className="sub2">passam para a próxima conciliação</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Item</th><th className="hide-s">O que fazer</th><th className="n">Valor</th><th>Status</th></tr></thead>
          <tbody>
            {pendConc.map((p) => (
              <tr key={p[1]}>
                <td><b>{p[1]}</b><span className="s">{p[0]}</span></td>
                <td className="hide-s" style={{ color: "var(--ink2)" }}>{p[3]}</td>
                <td className="n">{brl(p[2])}</td>
                <td><Pill tipo={p[4] === "Aberto" ? "p-warn" : "p-ok"}>{p[4]}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
