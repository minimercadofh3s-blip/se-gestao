// Tela de Banco › Crédito a receber (só o desenho; os dados vêm de creditoAReceber).
import { Kpi } from "@/components/ui";
import { AntecipacaoRapida } from "@/components/painel/AntecipacaoRapida";
import { brl } from "@/lib/formato";
import { ddmm, nomeMes, somarDias } from "@/lib/datas";
import type { CreditoAReceber } from "@/lib/contaEmpresa";


export function CreditoTela({ c, hoje }: { c: CreditoAReceber; hoje: string }) {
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
      <Kpi icone="card" largura="c4" rotulo="Crédito a receber" valor={brl(credResta)} detalhe={`Vendido ${brl(tot("credito"))} − antecipado ${brl(antecipadoTotal)} (${c.antecipacoes.length})`} />
      <Kpi icone="wallet" largura="c4" rotulo="Voucher a receber" valor={brl(valeResta)} detalhe="Vale-alimentação na Cielo" />
      <Kpi icone="swap" largura="c4" rotulo={"Antecipado em " + mes} valor={brl(liqMes)} detalhe={doMes.length ? `Caiu no Itaú · antecipou ${brl(brutoMes)}` : "Nenhuma antecipação"} />

      <div className="card c12">
        <div className="ch"><h2>Antecipar o crédito</h2><span className="sub2">Crédito e vale não caem sozinhos no Itaú</span></div>
        <div className="cb">
          <p className="sub2" style={{ margin: "0 0 10px" }}>
            Quando você antecipa na Cielo, lance aqui o valor que antecipou e o que caiu no Itaú: o que caiu entra no saldo
            do banco no dia e o valor antecipado é descontado do crédito a receber.
          </p>
          <AntecipacaoRapida hoje={hoje} recentes={c.antecipacoes.filter((a) => a.data >= somarDias(hoje, -30))} />
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>A receber na Cielo</h2><span className="sub2">Vendas dos últimos 30 dias</span></div>
        <div className="cb">
          <div className="kv"><span>Crédito vendido</span><b>{brl(tot("credito"))}</b></div>
          <div className="kv"><span>− Antecipado ({c.antecipacoes.length})</span><b style={{ color: "var(--bad)" }}>− {brl(antecipadoTotal)}</b></div>
          <div className="kv tot"><span>= Crédito a receber</span><b>{brl(credResta)}</b></div>
          <div className="kv" style={{ marginTop: 10 }}><span>Voucher a receber</span><b>{brl(valeResta)}</b></div>
        </div>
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
