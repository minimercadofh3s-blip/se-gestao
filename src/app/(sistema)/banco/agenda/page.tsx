// Banco › Agenda de pagamentos: boletos em aberto por dia de pagamento (dados reais).
import Link from "next/link";
import { redirect } from "next/navigation";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual, saldoAtual } from "@/lib/dados";
import { ddmm, hojeISO, somarDias } from "@/lib/datas";
import { debitoQueCai } from "@/lib/fluxo";

const SEM = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

export default async function Agenda() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const lojaId = sessao.loja.id;
  const hoje = hojeISO();
  const em7 = somarDias(hoje, 7);
  const [boletos, saldo, recentes] = await Promise.all([
    boletosDaLoja(lojaId, somarDias(hoje, -60), somarDias(hoje, 21)),
    saldoAtual(lojaId),
    fechamentosDaLoja(lojaId, somarDias(hoje, -6), hoje),
  ]);
  const abertos = boletos.filter((b) => !b.pago);
  const atrasados = abertos.filter((b) => b.pagarEm < hoje);
  const deHoje = abertos.filter((b) => b.pagarEm === hoje);
  const prox = abertos.filter((b) => b.pagarEm > hoje && b.pagarEm <= em7);
  const totHoje = soma(deHoje.map((b) => b.valor));
  const debito = debitoQueCai(recentes, hoje);
  const dias = [...new Set(abertos.filter((b) => b.pagarEm >= hoje).map((b) => b.pagarEm))].sort();

  return (
    <div className="grid">
      <Kpi icone="cal" rotulo="Pagar hoje" valor={brl(totHoje)} detalhe={deHoje.length + (deHoje.length === 1 ? " boleto" : " boletos")} cor={totHoje ? "y" : ""} />
      <Kpi icone="wallet" rotulo="Saldo antes dos boletos" valor={saldo ? brl(saldo.saldo) : "—"} detalhe={saldo ? "Itaú em " + ddmm(saldo.data) : <Link href="/#saldo">informar o saldo</Link>} />
      <Kpi icone="alert" rotulo="Resultado do dia" valor={saldo ? brl(saldo.saldo + debito - totHoje) : "—"}
        detalhe={`com o débito que cai hoje (${brl(debito)}); sem Pix e crédito`} cor={saldo && saldo.saldo + debito - totHoje < 0 ? "r" : "g"} />
      <Kpi icone="swap" rotulo="Próximos 7 dias" valor={brl(soma(prox.map((b) => b.valor)))} detalhe={`${prox.length} boletos até ${ddmm(em7)}`} />

      <div className="card c12">
        <div className="ch"><h2>Agenda de débitos</h2><Link className="sub2" href="/boletos">Abrir todos os boletos</Link></div>
        {atrasados.length > 0 && (
          <details className="day" open>
            <summary>
              <span><b>Atrasados</b> <span style={{ color: "var(--mute)" }}>· {atrasados.length} boletos</span> <Pill tipo="p-bad">Atrasado</Pill></span>
              <b>{brl(soma(atrasados.map((b) => b.valor)))}</b>
            </summary>
            <div className="scroll"><table><tbody>
              {atrasados.map((c) => (
                <tr key={c.id}><td><b>{c.fornecedor}</b><span className="s">{c.documento}{c.observacao ? " · " + c.observacao : ""}</span></td><td className="hide-s">era {ddmm(c.pagarEm)} · {c.forma}</td><td className="n">{brl(c.valor)}</td></tr>
              ))}
            </tbody></table></div>
          </details>
        )}
        {dias.map((d) => {
          const l = abertos.filter((b) => b.pagarEm === d);
          return (
            <details className="day" key={d} open={d === hoje}>
              <summary>
                <span><b>{SEM[new Date(d + "T12:00:00Z").getUTCDay()]} {ddmm(d)}</b> <span style={{ color: "var(--mute)" }}>· {l.length} {l.length === 1 ? "boleto" : "boletos"}</span> {d === hoje && <Pill tipo="p-warn">Hoje</Pill>}</span>
                <b>{brl(soma(l.map((c) => c.valor)))}</b>
              </summary>
              <div className="scroll"><table><tbody>
                {l.map((c) => (
                  <tr key={c.id}><td><b>{c.fornecedor}</b><span className="s">{c.documento}{c.observacao ? " · " + c.observacao : ""}</span></td><td className="hide-s">{c.forma}</td><td className="n">{brl(c.valor)}</td></tr>
                ))}
              </tbody></table></div>
            </details>
          );
        })}
        {!dias.length && !atrasados.length && <div className="cb"><p className="sub2">Nenhum boleto em aberto nos próximos 21 dias.</p></div>}
      </div>
    </div>
  );
}
