// Compras › Teto e provisão. Em cima, o Teto da semana; embaixo, o mês e a provisão (CMV).
// Teto da semana = venda da semana anterior × 65% (CMV 70% − 5% de reserva).
// Venda e compras vêm do Fluxo de Caixa; plano das fixas, do Roteiro de compras; pagamentos, dos Boletos.
import { redirect } from "next/navigation";
import { MesProvisao } from "@/components/compras/MesProvisao";
import { Kpi, Pill, Prog } from "@/components/ui";
import { brl, pc, soma } from "@/lib/formato";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { ddmm, hojeISO, somarDias } from "@/lib/datas";
import { roteirosDaLoja, semanaDeHoje } from "@/lib/planilhas/teto";
import { chaveFornecedor } from "@/lib/planilhas/lerCompras";

const PARTE_COMPRAS = 0.65;
const LIMITE_PAGAMENTOS = 15500;
const LIMITE_VARIAVEIS = 5000;

export default async function Teto() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const lojaId = sessao.loja.id;
  const hoje = hojeISO();
  const seg = somarDias(hoje, -((new Date(hoje + "T12:00:00Z").getUTCDay() + 6) % 7));
  const dom = somarDias(seg, 6);
  const segAnt = somarDias(seg, -7), domAnt = somarDias(seg, -1);

  const [fech, boletos, r] = await Promise.all([
    fechamentosDaLoja(lojaId, segAnt, dom),
    boletosDaLoja(lojaId, seg, somarDias(dom, 7)),
    roteirosDaLoja(sessao.loja.cnpj, hoje),
  ]);
  const anterior = fech.filter((f) => f.data >= segAnt && f.data <= domAnt);
  const vendaAnt = soma(anterior.map((f) => f.vendaSistema));
  const teto = vendaAnt * PARTE_COMPRAS;
  const comprasSemana = soma(fech.filter((f) => f.data >= seg).map((f) => f.compras));

  const qual = r ? semanaDeHoje(r.roteiros, hoje) : null;
  const semana = qual ? r!.roteiros.find((x) => x.mes === qual.mes)?.semanas.find((s) => s.n === qual.n) : undefined;
  const fixasMap = new Map<string, { plano: number; comprei: number }>();
  for (const i of semana?.itens.filter((i) => i.tipo.toLowerCase() === "fixa") ?? []) {
    const v = fixasMap.get(i.fornecedor) ?? { plano: 0, comprei: 0 };
    v.plano += i.comprarAte; v.comprei += i.comprei ?? 0;
    fixasMap.set(i.fornecedor, v);
  }
  const fixas = [...fixasMap.entries()].sort((a, b) => b[1].plano - a[1].plano);
  const totFixas = soma(fixas.map((f) => f[1].plano));
  const planoSemana = soma(semana?.itens.map((i) => i.comprarAte) ?? []);

  // Pagamentos por boleto ou Pix (Ceasa, ovos e sangria são pagos no dinheiro do caixa).
  const noBanco = boletos.filter((b) => !["Sangria", "Dinheiro", "Cartão"].includes(b.forma));
  const pagamentos = noBanco.filter((b) => b.pagarEm <= dom);
  const totPag = soma(pagamentos.map((b) => b.valor));
  // Variáveis = tudo que não é fornecedor fixo do roteiro.
  const chavesFixas = [...fixasMap.keys()].flatMap((f) => f.split("/").map(chaveFornecedor)).filter((k) => k.length >= 3);
  const ehFixa = (f: string) => { const k = chaveFornecedor(f); return chavesFixas.some((c) => k.includes(c) || c.includes(k)); };
  const varEsta = pagamentos.filter((b) => !ehFixa(b.fornecedor));
  const varProx = noBanco.filter((b) => b.pagarEm > dom && !ehFixa(b.fornecedor));
  const totVarEsta = soma(varEsta.map((b) => b.valor)), totVarProx = soma(varProx.map((b) => b.valor));
  const maxFixa = Math.max(1, ...fixas.map((f) => f[1].plano));

  return (
    <>
    <div className="grid">
      <Kpi icone="chart" rotulo="Venda da semana passada" valor={brl(vendaAnt)} detalhe={`${ddmm(segAnt)} a ${ddmm(domAnt)} · ${anterior.filter((f) => f.vendaSistema > 0).length} dias lançados`} />
      <Kpi icone="pct" rotulo="Teto de compras da semana" valor={brl(teto)} detalhe="65% da venda (CMV 70% − 5% de reserva)" cor="g" />
      <Kpi icone="cart" rotulo="Comprado nesta semana" valor={brl(comprasSemana)}
        detalhe={teto ? <><Prog pct={(comprasSemana / teto) * 100} style={{ width: "100%" }} />{pc(comprasSemana / teto)} do teto · {ddmm(seg)} a {ddmm(dom)}</> : "sem venda na semana passada"}
        cor={comprasSemana > teto && teto ? "r" : ""} />
      <Kpi icone="wallet" rotulo="Ainda cabe no teto" valor={brl(teto - comprasSemana)} detalhe={semana ? `plano do roteiro: ${brl(planoSemana)}` : "—"} cor={teto - comprasSemana < 0 ? "r" : "g"} />

      <div className="card c7">
        <div className="ch"><h2>Compras fixas da semana</h2><span className="sub2">{semana ? `roteiro · semana ${semana.n}` : "roteiro não encontrado"}</span></div>
        {fixas.length ? (
          <div className="scroll"><table>
            <thead><tr><th>Fornecedor</th><th className="hide-s" /><th className="n">Planejado</th><th className="n">Comprei</th></tr></thead>
            <tbody>{fixas.map(([f, v]) => (
              <tr key={f}><td><b>{f}</b></td><td className="hide-s" style={{ width: "35%" }}><Prog pct={(v.plano / maxFixa) * 100} /></td>
                <td className="n">{brl(v.plano)}</td><td className="n">{v.comprei ? brl(v.comprei) : <span style={{ color: "var(--mute)" }}>—</span>}</td></tr>
            ))}</tbody>
            <tfoot><tr><td>Total</td><td className="hide-s" /><td className="n">{brl(totFixas)}</td><td className="n">{brl(soma(fixas.map((f) => f[1].comprei)))}</td></tr></tfoot>
          </table></div>
        ) : <div className="cb"><p className="sub2">{r?.erro ?? "Sem compras fixas no roteiro desta semana."}</p></div>}
      </div>

      <div className="card c5">
        <div className="ch"><h2>Como o teto é calculado</h2></div>
        <div className="cb">
          <div className="kv"><span>Venda de {ddmm(segAnt)} a {ddmm(domAnt)}</span><b>{brl(vendaAnt)}</b></div>
          <div className="kv"><span>× parte da venda para compras</span><b>65%</b></div>
          <div className="kv tot"><span>Teto da semana</span><b>{brl(teto)}</b></div>
          <div className="kv"><span>(−) Compras fixas planejadas</span><b>{brl(totFixas)}</b></div>
          <div className="kv"><span>= Sobra para variáveis</span><b style={{ color: teto - totFixas < 0 ? "var(--bad)" : "var(--ok)" }}>{brl(teto - totFixas)}</b></div>
        </div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Limites da semana ({ddmm(seg)} a {ddmm(dom)})</h2></div>
        <div className="cb">
          <div className="kv"><span>Pagamentos da semana · boleto e Pix (Ceasa, ovos e sangria fora)</span>
            <b>{brl(totPag)} de {brl(LIMITE_PAGAMENTOS)} <Pill tipo={totPag > LIMITE_PAGAMENTOS ? "p-bad" : "p-ok"}>{totPag > LIMITE_PAGAMENTOS ? "passou" : "dentro"}</Pill></b></div>
          <Prog pct={(totPag / LIMITE_PAGAMENTOS) * 100} style={{ width: "100%", margin: "4px 0 10px" }} />
          <div className="kv"><span>Variáveis que vencem nesta semana ({varEsta.length} boletos)</span>
            <b>{brl(totVarEsta)} de {brl(LIMITE_VARIAVEIS)} <Pill tipo={totVarEsta > LIMITE_VARIAVEIS ? "p-bad" : "p-ok"}>{totVarEsta > LIMITE_VARIAVEIS ? "passou" : "dentro"}</Pill></b></div>
          <Prog pct={(totVarEsta / LIMITE_VARIAVEIS) * 100} style={{ width: "100%", margin: "4px 0 10px" }} />
          <div className="kv"><span>Variáveis que já vencem na semana que vem, {ddmm(somarDias(dom, 1))} a {ddmm(somarDias(dom, 7))} ({varProx.length} boletos) · é onde caem as compras desta semana</span>
            <b>{brl(totVarProx)} de {brl(LIMITE_VARIAVEIS)} <Pill tipo={totVarProx > LIMITE_VARIAVEIS ? "p-bad" : "p-ok"}>{totVarProx > LIMITE_VARIAVEIS ? "passou" : "sobra " + brl(LIMITE_VARIAVEIS - totVarProx)}</Pill></b></div>
          <Prog pct={(totVarProx / LIMITE_VARIAVEIS) * 100} style={{ width: "100%", margin: "4px 0 0" }} />
          {semana && <p className="sub2" style={{ margin: "12px 0 0" }}>{semana.titulo}</p>}
        </div>
      </div>
    </div>
    <h2 className="secao-titulo">Mês e provisão</h2>
    <MesProvisao />
    </>
  );
}
