// Banco › Previsão de saldo
import { GraficoPrevisao } from "@/components/Graficos";
import { Ico } from "@/components/Icone";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { prevSaldo, SALDO, OUTRAS } from "@/lib/dados-exemplo";

export default function Previsao() {
  const neg = prevSaldo.filter((r) => r[9] < 0);
  const pior = prevSaldo.reduce((a, b) => (b[9] < a[9] ? b : a));
  const ent = soma(prevSaldo.map((r) => r[5]));
  const sai = soma(prevSaldo.map((r) => r[6] + r[7] + r[8]));
  return (
    <div className="grid">
      <Kpi icone="wallet" rotulo="Saldo previsto hoje (04/12)" valor={brl(prevSaldo[0][9])} detalhe={<Pill tipo="p-bad">negativo</Pill>} cor="r" />
      <Kpi icone="alert" rotulo="Pior dia" valor={brl(pior[9])} detalhe={pior[0] + " · " + pior[1]} cor="r" />
      <Kpi icone="up" rotulo="Entradas previstas" valor={brl(ent)} detalhe="04 a 13/12" cor="g" />
      <Kpi icone="down" rotulo="Saídas previstas" valor={brl(sai)} detalhe="boletos + outras saídas" cor="r" />

      <div className="card c12">
        <div className="ch"><h2>Saldo previsto no Itaú, dia a dia</h2>
          <div className="legend"><span><i style={{ background: "var(--brand)" }} />Saldo positivo</span><span><i style={{ background: "var(--bad)" }} />Saldo negativo</span></div>
        </div>
        <div className="cb"><GraficoPrevisao /></div>
      </div>

      <div className="card c8">
        <div className="ch"><h2>Entradas e saídas por dia</h2><span className="sub2">saldo inicial {brl(SALDO)} em 03/12</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Dia</th><th className="n hide-s">Débito</th><th className="n hide-s">Crédito + vale</th><th className="n hide-m">Pix</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo</th></tr></thead>
          <tbody>
            {prevSaldo.map((r) => {
              const sa = r[6] + r[7] + r[8];
              return (
                <tr key={r[0]}>
                  <td><b>{r[0]}</b><span className="s">{r[1]}</span></td>
                  <td className="n hide-s">{r[2] ? brl(r[2]) : "—"}</td>
                  <td className="n hide-s">{r[3] ? brl(r[3]) : "—"}</td>
                  <td className="n hide-m">{brl(r[4])}</td>
                  <td className="n" style={{ color: "var(--ok)" }}>+{brl(r[5])}</td>
                  <td className="n" style={{ color: "var(--bad)" }}>{sa ? "−" + brl(sa) : "—"}</td>
                  <td className="n"><Pill tipo={r[9] < 0 ? "p-bad" : "p-ok"}>{brl(r[9])}</Pill></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card c4">
        <div className="ch"><h2>Como a previsão é feita</h2></div>
        <div className="cb">
          <div className="kv"><span>Débito</span><b>cai em D+1 útil</b></div>
          <div className="kv"><span>Crédito e vale</span><b>cai em D+30</b></div>
          <div className="kv"><span>Pix</span><b>cai na hora</b></div>
          <div className="kv"><span>Venda prevista</span><b>média por dia da semana</b></div>
          <div className="kv"><span>Boletos</span><b>base de notas</b></div>
          <div className="kv"><span>Compras fixas a entrar</span><b>{brl(2596.48)}</b></div>
          <div className="kv"><span>Outras saídas por dia útil</span><b>{brl(OUTRAS)}</b></div>
          <p style={{ color: "var(--mute)", fontSize: 12.5, margin: "8px 0 0" }}>Outras saídas = média de novembro das demais saídas da conta (despesas da loja, compras no Pix e retiradas). Dinheiro e convênio não entram no banco.</p>
        </div>
      </div>

      <div className="card c12">
        <div className="task" style={{ border: 0 }}>
          <Ico nome="alert" cor="r" />
          <div>
            <b>O saldo fica negativo em {neg.length} dos {prevSaldo.length} dias</b>
            <p>Hoje até domingo (06/12) a conta fica no vermelho. Na segunda o débito do fim de semana cobre, mas a partir de quinta (10/12) volta a faltar, e o pior dia é {pior[0]} ({brl(pior[9])}). Vale segurar compras novas com vencimento até 13/12 ou negociar prazo maior.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
