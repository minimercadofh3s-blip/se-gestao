// Tela de Banco › Crédito a receber (só o desenho; os dados vêm de creditoAReceber).
import { Kpi, Pill } from "@/components/ui";
import { AntecipacaoRapida } from "@/components/painel/AntecipacaoRapida";
import { brl } from "@/lib/formato";
import { ddmm, nomeMes, somarDias } from "@/lib/datas";
import type { CreditoAReceber } from "@/lib/contaEmpresa";

const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const sem = (d: string) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];

export function CreditoTela({ c, hoje }: { c: CreditoAReceber; hoje: string }) {
  const semana = c.dias.filter((d) => d.vence <= somarDias(hoje, 7)).reduce((t, d) => t + d.resta, 0);
  const doMes = c.antecipacoes.filter((a) => a.data.slice(0, 7) === hoje.slice(0, 7));
  const liqMes = doMes.reduce((t, a) => t + a.liquido, 0), brutoMes = doMes.reduce((t, a) => t + a.bruto, 0);
  const tot = (k: "credito" | "vale" | "antecipado" | "resta") => c.dias.reduce((t, d) => t + d[k], 0);
  const mes = nomeMes(hoje);
  // Crédito a receber = crédito vendido − antecipações. O voucher fica inteiro.
  const antecipadoTotal = c.antecipacoes.filter((a) => a.data >= somarDias(hoje, -90)).reduce((t, a) => t + a.bruto, 0);
  const credResta = Math.max(0, Math.round((tot("credito") - antecipadoTotal) * 100) / 100);
  const valeResta = Math.round(tot("vale") * 100) / 100;

  return (
    <div className="grid">
      <Kpi icone="card" rotulo="Crédito a receber" valor={brl(credResta)} detalhe={`Vendido ${brl(tot("credito"))} − antecipado ${brl(antecipadoTotal)} (${c.antecipacoes.length})`} />
      <Kpi icone="wallet" rotulo="Voucher a receber" valor={brl(valeResta)} detalhe="Vale-alimentação na Cielo" />
      <Kpi icone="cal" rotulo="Vence nos próximos 7 dias" valor={brl(semana)} detalhe={`Crédito + voucher até ${ddmm(somarDias(hoje, 7))}`} />
      <Kpi icone="swap" rotulo={"Antecipado em " + mes} valor={brl(liqMes)} detalhe={doMes.length ? `Caiu no Itaú · antecipou ${brl(brutoMes)}` : "Nenhuma antecipação"} />

      <div className="card c12">
        <div className="ch"><h2>Antecipar o crédito</h2><span className="sub2">Crédito e vale não caem sozinhos no Itaú</span></div>
        <div className="cb">
          <p className="sub2" style={{ margin: "0 0 10px" }}>
            Quando você antecipa na Cielo, lance aqui o valor que antecipou e o que caiu no Itaú: o que caiu entra no saldo
            do banco no dia e o valor antecipado sai da lista abaixo (primeiro os que vencem antes).
          </p>
          <AntecipacaoRapida hoje={hoje} recentes={c.antecipacoes.filter((a) => a.data >= somarDias(hoje, -30))} />
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Crédito a receber, dia a dia</h2><span className="sub2">Vendas dos últimos 30 dias · vence 30 dias depois da venda (dia útil)</span></div>
        {c.dias.length === 0 ? <div className="cb"><p className="sub2">Nada de crédito ou vale na Cielo agora.</p></div> : (
          <div className="scroll"><table>
            <thead><tr><th>Venda</th><th>Vence</th><th className="n hide-s">Crédito</th><th className="n hide-s">Voucher</th><th className="n">Antecipado</th><th className="n">A receber</th></tr></thead>
            <tbody>
              {c.dias.map((d) => (
                <tr key={d.venda}>
                  <td style={{ whiteSpace: "nowrap" }}>{sem(d.venda)} {ddmm(d.venda)}</td>
                  <td>{ddmm(d.vence)}</td>
                  <td className="n hide-s">{brl(d.credito)}</td>
                  <td className="n hide-s">{brl(d.vale)}</td>
                  <td className="n">{d.antecipado > 0 ? brl(d.antecipado) : "—"}</td>
                  <td className="n">{d.resta > 0 ? <b>{brl(d.resta)}</b> : <Pill tipo="p-ok">Antecipado</Pill>}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={2}>Total</td><td className="n hide-s">{brl(tot("credito"))}</td><td className="n hide-s">{brl(tot("vale"))}</td><td className="n">{brl(tot("antecipado"))}</td><td className="n">{brl(tot("resta"))}</td></tr></tfoot>
          </table></div>
        )}
      </div>

      <div className="card c12">
        <div className="ch"><h2>Antecipações</h2><span className="sub2">Últimos 90 dias</span></div>
        {c.antecipacoes.length === 0 ? <div className="cb"><p className="sub2">Nenhuma antecipação lançada.</p></div> : (
          <div className="scroll"><table>
            <thead><tr><th>Dia</th><th className="n">Antecipou</th><th className="n">Caiu no Itaú</th></tr></thead>
            <tbody>
              {c.antecipacoes.map((a) => (
                <tr key={a.id}>
                  <td>{ddmm(a.data)}</td>
                  <td className="n">{brl(a.bruto)}</td>
                  <td className="n"><b>{brl(a.liquido)}</b></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
