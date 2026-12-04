// DRE mensal (regime de competência).
import { Ico } from "@/components/Icone";
import { Kpi, Pill } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { DRE } from "@/lib/dados-exemplo";

const av = (v: number, base: number) => (base ? pc(v / base) : "–");

export default function Dre() {
  return (
    <div className="grid">
      <Kpi icone="chart" rotulo="Resultado de novembro" valor={brl(16670.12)} detalhe={<Pill tipo="p-ok">13,1% da receita</Pill>} cor="g" />
      <Kpi icone="pct" rotulo="Margem bruta (nov.)" valor="38,3%" detalhe="CMV 61,7% da receita" />
      <Kpi icone="wallet" rotulo="EBITDA (nov.)" valor={brl(18421.77)} detalhe="14,5% · out. 20,5%" />
      <Kpi icone="alert" rotulo="Resultado nov. × out." valor="−30,0%" detalhe={"despesas subiram " + brl(7450.61)} cor="y" />

      <div className="card c12">
        <div className="ch"><h2>DRE · Minimercado FH Santo André</h2><span className="sub2">regime de competência · dezembro parcial (3 de 31 dias)</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Conta</th><th className="n">Out/26</th><th className="n hide-s">AV %</th><th className="n">Nov/26</th><th className="n hide-s">AV %</th><th className="n hide-m">Dez/26 (parcial)</th></tr></thead>
          <tbody>
            {DRE.map((r) => {
              const linha = r[4] === 0 ? { fontWeight: 700, background: "var(--soft)" } : r[4] === 1 ? { fontWeight: 600 } : {};
              const recuo = r[4] === 3 ? { paddingLeft: 44, color: "var(--ink2)" } : r[4] === 2 ? { paddingLeft: 30 } : {};
              return (
                <tr key={r[0]} style={linha}>
                  <td style={recuo}>{r[0]}</td>
                  <td className="n" style={r[1] < 0 ? { color: "var(--ink2)" } : undefined}>{r[1] ? brl(r[1]) : "–"}</td>
                  <td className="n hide-s" style={{ color: "var(--mute)" }}>{av(r[1], 133338.22)}</td>
                  <td className="n">{r[2] ? brl(r[2]) : "–"}</td>
                  <td className="n hide-s" style={{ color: "var(--mute)" }}>{av(r[2], 127130.7)}</td>
                  <td className="n hide-m">{r[3] ? brl(r[3]) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card c12">
        <div className="task" style={{ border: 0 }}>
          <Ico nome="alert" cor="y" />
          <div>
            <b>Por que o resultado caiu em novembro</b>
            <p>A receita caiu 4,7% e as despesas administrativas subiram por causa do pró-labore ({brl(8037.24)}), que em outubro não foi lançado. Em compensação, energia e água vieram bem menores. Estoque inicial e final ainda não são informados, então o CMV considera só as compras.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
