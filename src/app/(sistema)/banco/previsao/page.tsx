// Banco › Previsão de saldo: saldo informado + entradas das vendas − boletos − fixas − outras saídas, dia a dia.
import Link from "next/link";
import { redirect } from "next/navigation";
import { GraficoPrevisao } from "@/components/Graficos";
import { Ico } from "@/components/Icone";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual, saldoAtual } from "@/lib/dados";
import { ddmm, diaUtil, hojeISO, somarDias } from "@/lib/datas";
import { preverSaldo } from "@/lib/previsao";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { saidasForaDosBoletos } from "@/lib/planilhas/lerConciliacao";
import { fixasAEntrar, roteirosDaLoja } from "@/lib/planilhas/teto";

const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const sem = (d: string) => SEM[new Date(d + "T12:00:00Z").getUTCDay()];

export default async function Previsao() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const lojaId = sessao.loja.id;
  const hoje = hojeISO();
  const saldo = await saldoAtual(lojaId);
  if (!saldo) {
    return (
      <div className="card"><div className="soon">
        <h3>Informe o saldo do banco</h3>
        <p>A previsão parte do saldo do Itaú. Informe o saldo no <Link href="/#saldo">Painel</Link> e volte aqui.</p>
      </div></div>
    );
  }
  const ate = somarDias(hoje, 10);
  const [fech, boletos, conc, rot] = await Promise.all([
    fechamentosDaLoja(lojaId, somarDias(saldo.data, -45), hoje),
    boletosDaLoja(lojaId, somarDias(saldo.data, 1), ate),
    conciliacoesDaLoja(sessao.loja.cnpj),
    roteirosDaLoja(sessao.loja.cnpj, hoje),
  ]);

  // Outras saídas por dia útil: média das semanas já conciliadas (despesas, compras fora da planilha, pró-labore).
  const ult = conc?.lista.at(-1);
  let outras = 0, baseOutras = "sem conciliação ligada";
  if (ult) {
    const fechadas = ult.semanas.filter((s) => s.saldoFinal !== null);
    const fimTxt = /(\d{1,2})\/(\d{1,2})\s*$/.exec(fechadas.at(-1)?.semana ?? "");
    const fim = fimTxt ? `${ult.mes.slice(0, 4)}-${fimTxt[2].padStart(2, "0")}-${fimTxt[1].padStart(2, "0")}` : somarDias(ult.mes + "-01", 27);
    let uteis = 0;
    for (let d = ult.mes + "-01"; d <= fim; d = somarDias(d, 1)) if (diaUtil(d)) uteis++;
    outras = uteis ? saidasForaDosBoletos(ult) / uteis : 0;
    baseOutras = `média da conciliação até ${ddmm(fim)} (${uteis} dias úteis)`;
  }
  const fixas = rot ? fixasAEntrar(rot.roteiros, hoje).filter((f) => f.data > saldo.data && f.data <= ate) : [];

  const dias = preverSaldo({ saldo: saldo.saldo, saldoEm: saldo.data, ate, hoje, fechamentos: fech, boletos, outrasPorDiaUtil: outras, fixasAEntrar: fixas });
  const daqui = dias.filter((d) => d.data >= hoje);
  const deHoje = dias.find((d) => d.data === hoje);
  const saldoHoje = deHoje?.saldo ?? saldo.saldo;
  const pior = daqui.reduce((a, b) => (b.saldo < a.saldo ? b : a), daqui[0]);
  const neg = daqui.filter((d) => d.saldo < 0);

  return (
    <div className="grid">
      <Kpi icone="wallet" rotulo={`Saldo previsto hoje (${ddmm(hoje)})`} valor={brl(saldoHoje)} detalhe={<Pill tipo={saldoHoje < 0 ? "p-bad" : "p-ok"}>{saldoHoje < 0 ? "negativo" : "positivo"}</Pill>} cor={saldoHoje < 0 ? "r" : "g"} />
      <Kpi icone="alert" rotulo="Pior dia" valor={pior ? brl(pior.saldo) : "—"} detalhe={pior ? `${sem(pior.data)} ${ddmm(pior.data)}` : ""} cor={pior && pior.saldo < 0 ? "r" : "g"} />
      <Kpi icone="up" rotulo="Entradas previstas" valor={brl(soma(dias.map((d) => d.entradas)))} detalhe={`${ddmm(dias[0]?.data ?? hoje)} a ${ddmm(ate)}`} cor="g" />
      <Kpi icone="down" rotulo="Saídas previstas" valor={brl(soma(dias.map((d) => d.saidas)))} detalhe="boletos + fixas + outras saídas" cor="r" />

      <div className="card c12">
        <div className="ch"><h2>Saldo previsto no Itaú, dia a dia</h2>
          <div className="legend"><span><i style={{ background: "var(--brand)" }} />Saldo positivo</span><span><i style={{ background: "var(--bad)" }} />Saldo negativo</span></div>
        </div>
        <div className="cb"><GraficoPrevisao dados={dias.map((d) => ({ rotulo: ddmm(d.data), saldo: d.saldo }))} /></div>
      </div>

      <div className="card c8">
        <div className="ch"><h2>Entradas e saídas por dia</h2><span className="sub2">saldo inicial {brl(saldo.saldo)} em {ddmm(saldo.data)}</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Dia</th><th className="n hide-s">Débito</th><th className="n hide-s">Crédito + vale</th><th className="n hide-col">Pix</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo</th></tr></thead>
          <tbody>
            {dias.map((r) => (
              <tr key={r.data} className={r.data === hoje ? "hoje" : ""} style={diaUtil(r.data) ? undefined : { opacity: 0.7 }}>
                <td><b>{ddmm(r.data)}</b><span className="s">{sem(r.data)}{r.estimado ? " · estimado" : ""}</span></td>
                <td className="n hide-s">{r.debito ? brl(r.debito) : "—"}</td>
                <td className="n hide-s">{r.creditoVale ? brl(r.creditoVale) : "—"}</td>
                <td className="n hide-col">{r.pix ? brl(r.pix) : "—"}</td>
                <td className="n" style={{ color: "var(--ok)" }}>+{brl(r.entradas)}</td>
                <td className="n" style={{ color: "var(--bad)" }} title={`boletos ${brl(r.boletos)} · fixas ${brl(r.fixas)} · outras ${brl(r.outras)}`}>{r.saidas ? "−" + brl(r.saidas) : "—"}</td>
                <td className="n"><Pill tipo={r.saldo < 0 ? "p-bad" : "p-ok"}>{brl(r.saldo)}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card c4">
        <div className="ch"><h2>Como a previsão é feita</h2></div>
        <div className="cb">
          <div className="kv"><span>Saldo de partida</span><b>{brl(saldo.saldo)} em {ddmm(saldo.data)}</b></div>
          <div className="kv"><span>Débito</span><b>cai em D+1 útil</b></div>
          <div className="kv"><span>Crédito e vale</span><b>cai em D+30</b></div>
          <div className="kv"><span>Pix</span><b>cai na hora</b></div>
          <div className="kv"><span>Dia sem venda lançada</span><b>média do dia da semana</b></div>
          <div className="kv"><span>Boletos (boleto e Pix)</span><b>{brl(soma(dias.map((d) => d.boletos)))}</b></div>
          <div className="kv"><span>Compras fixas a entrar (roteiro)</span><b>{brl(soma(fixas.map((f) => f.valor)))}</b></div>
          <div className="kv"><span>Outras saídas por dia útil</span><b>{brl(outras)}</b></div>
          <p style={{ color: "var(--mute)", fontSize: 12.5, margin: "8px 0 0" }}>Outras saídas = {baseOutras}: despesas da loja, compras fora da planilha e retiradas. Dinheiro, convênio e sangria não passam pelo banco.</p>
        </div>
      </div>

      {neg.length > 0 && pior && (
        <div className="card c12">
          <div className="task" style={{ border: 0 }}>
            <Ico nome="alert" cor="r" />
            <div>
              <b>O saldo fica negativo em {neg.length} dos {daqui.length} dias</b>
              <p>O primeiro é {sem(neg[0].data)} {ddmm(neg[0].data)} e o pior é {sem(pior.data)} {ddmm(pior.data)} ({brl(pior.saldo)}). Vale segurar compras novas com vencimento nesses dias ou negociar prazo maior.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
