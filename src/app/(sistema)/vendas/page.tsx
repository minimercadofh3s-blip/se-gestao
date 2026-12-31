// Vendas › Fluxo do mês: a planilha Fluxo de Caixa dentro do sistema (dados reais).
import { redirect } from "next/navigation";
import { Kpi, Pill, Prog } from "@/components/ui";
import { FluxoCaixa, type LinhaFluxo } from "@/components/FluxoCaixa";
import Link from "next/link";
import { MesNav } from "@/components/MesNav";
import { brl, pc } from "@/lib/formato";
import { ddmm, hojeISO, nomeMes, somarDias } from "@/lib/datas";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual, vendaTotalDosMeses } from "@/lib/dados";
import { CMV, conferido, diasDoMes, diferenca, mediaMeses, previsaoDoMes, resumoCmv } from "@/lib/fluxo";
import { mesValido, nomeDoMes, somarMes } from "@/lib/meses";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { planilhaDoFluxo } from "@/lib/planilhas/sincronizar";

const linhaKv = (rotulo: React.ReactNode, valor: React.ReactNode, cls = "") => (
  <div className={"kv " + cls}><span>{rotulo}</span><b>{valor}</b></div>
);

export default async function FluxoDoMes({ searchParams }: PageProps<"/vendas">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const lojaId = sessao.loja.id;
  const hoje = hojeISO();
  const atual = hoje.slice(0, 7);
  const mes = mesValido((await searchParams).mes, atual);
  const dias = diasDoMes(mes);
  const inicio = dias[0], fim = dias[dias.length - 1];
  const anteriores = [somarMes(mes, -3), somarMes(mes, -2), somarMes(mes, -1)];

  const [doMes, mesAnterior, boletos, totais, planilha] = await Promise.all([
    fechamentosDaLoja(lojaId, inicio, fim),
    fechamentosDaLoja(lojaId, anteriores[2] + "-01", somarDias(inicio, -1)),
    boletosDaLoja(lojaId, somarDias(inicio, -20), somarDias(fim, 5)),
    vendaTotalDosMeses(lojaId, anteriores),
    planilhaDoFluxo(lojaId).catch(() => null),
  ]);

  const previsoes = previsaoDoMes(dias, doMes, mesAnterior);
  const porDia = new Map(doMes.map((f) => [f.data, f]));
  const linhas: LinhaFluxo[] = dias.map((d, i) => {
    const domingo = new Date(d + "T12:00:00Z").getUTCDay() === 0;
    const semana = domingo ? doMes.filter((f) => f.data >= somarDias(d, -6) && f.data <= d).reduce((s, f) => s + f.compras, 0) : null;
    return {
      data: d, previsao: previsoes[i], f: porDia.get(d) ?? null, comprasSemana: semana,
      // Boleto pago entra no dia em que saiu da conta (pelo extrato), com o valor que saiu; o que falta pagar fica no dia marcado.
      fluxoPagamento: boletos.filter((b) => (b.saiu?.data ?? b.pagarEm) === d && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma)).reduce((s, b) => s + (b.saiu?.valor ?? b.valor), 0),
    };
  });

  const boletosVencemNoMes = boletos.filter((b) => b.pagarEm >= inicio).filter((b) => b.vencimento >= inicio && b.vencimento <= fim).reduce((s, b) => s + b.valor, 0);
  const diasRestantes = mes === atual ? dias.filter((d) => d >= hoje).length : null;
  const r = resumoCmv(mediaMeses(totais), doMes, boletosVencemNoMes, diasRestantes);
  const vendidos = doMes.filter((f) => f.vendaSistema > 0);
  const dif = doMes.reduce((s, f) => s + diferenca(f), 0);
  const conf = doMes.reduce((s, f) => s + conferido(f), 0);
  const nomes = anteriores.map((m) => nomeMes(m + "-01").slice(0, 3)).join(", ");
  const formas: [string, number][] = [
    ["Débito", doMes.reduce((s, f) => s + f.debito, 0)], ["Dinheiro", doMes.reduce((s, f) => s + f.dinheiro, 0)],
    ["Crédito", doMes.reduce((s, f) => s + f.credito, 0)], ["Pix", doMes.reduce((s, f) => s + f.pix, 0)],
    ["Alimentação", doMes.reduce((s, f) => s + f.alimentacao, 0)], ["Convênio", doMes.reduce((s, f) => s + f.convenio, 0)],
  ];
  const nomeMesAtual = nomeMes(inicio);

  return (
    <div className="grid">
      <div className="c12" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}><MesNav mes={mes} atual={somarMes(atual, 3)} caminho="/vendas" /><Link className="btn-sec" href={"/vendas/pdf?mes=" + mes} style={{ textDecoration: "none" }}>PDF dos fechamentos</Link></div>
      {planilha && <div className="c12"><AtualizarPlanilha titulo="Planilha Fluxo de Caixa" ultima={planilha.ultima_leitura} erro={planilha.ultimo_erro} /></div>}
      <Kpi icone="chart" rotulo="Venda do mês" valor={brl(r.vendaReal)} detalhe={vendidos.length ? `${vendidos.length} dias · média ${brl(r.vendaReal / vendidos.length)}` : "nenhum dia lançado"} />
      <Kpi icone="up" rotulo="Venda prevista do mês" valor={brl(r.vendaPrevista)} detalhe={"média de " + nomes} cor="g" />
      <Kpi icone="pct" rotulo="CMV real" valor={r.cmvReal === null ? "—" : pc(r.cmvReal)}
        detalhe={<Pill tipo={r.cmvReal !== null && r.cmvReal > CMV ? "p-bad" : "p-ok"}>meta {pc(CMV, 0)}</Pill>} cor={r.cmvReal !== null && r.cmvReal > CMV ? "r" : "g"} />
      <Kpi icone="check" rotulo="Diferença de caixa" valor={(dif > 0 ? "+" : "") + brl(dif)}
        detalhe={doMes.length ? <Pill tipo={dif >= 0 ? "p-ok" : "p-bad"}>{dif >= 0 ? "sobra" : "falta"}</Pill> : "—"} cor={dif >= 0 ? "g" : "r"} />

      <FluxoCaixa linhas={linhas} hoje={hoje} />

      <div className="card c4">
        <div className="ch"><h2>① Quanto ainda posso comprar</h2></div>
        <div className="cb">
          {linhaKv("Venda prevista do mês (média " + nomes + ")", brl(r.vendaPrevista))}
          {linhaKv("CMV provisionado", pc(CMV))}
          {linhaKv("Provisão para compra", brl(r.provisao))}
          {linhaKv("(−) Compras já feitas em " + nomeMesAtual, brl(r.compras))}
          {linhaKv("= Ainda posso comprar", <span style={{ color: r.aindaPossoComprar < 0 ? "var(--bad)" : "var(--ok)" }}>{brl(r.aindaPossoComprar)}</span>, "tot")}
          {r.mediaPorDia !== null && linhaKv("Média de compra por dia até " + ddmm(fim), brl(r.mediaPorDia))}
          {linhaKv("% da provisão já usada", pc(r.pctUsada))}
          <Prog pct={r.pctUsada * 100} cor={r.pctUsada > 1 ? "var(--bad)" : undefined} style={{ marginTop: 10 }} />
        </div>
      </div>
      <div className="card c4">
        <div className="ch"><h2>② Quanto ainda pode vencer</h2></div>
        <div className="cb">
          {linhaKv("Teto para pagar fornecedores no mês", brl(r.provisao))}
          {linhaKv("(−) Boletos que vencem em " + nomeMesAtual, brl(r.boletosDoMes))}
          {linhaKv("= Ainda pode vencer em " + nomeMesAtual, <span style={{ color: r.aindaPodeVencer < 0 ? "var(--bad)" : "var(--ok)" }}>{brl(r.aindaPodeVencer)}</span>, "tot")}
          {linhaKv("% do teto já comprometido", pc(r.pctComprometido))}
          <Prog pct={r.pctComprometido * 100} cor={r.pctComprometido > 1 ? "var(--bad)" : undefined} style={{ marginTop: 10 }} />
          <p className="sub2" style={{ marginTop: 10 }}>Conta os boletos lançados no sistema com vencimento no mês.</p>
        </div>
      </div>
      <div className="card c4">
        <div className="ch"><h2>③ Fechamento real</h2></div>
        <div className="cb">
          {linhaKv("Venda real até hoje", brl(r.vendaReal))}
          {linhaKv("Compras realizadas até hoje", brl(r.compras))}
          {linhaKv("CMV real (compras ÷ venda)", r.cmvReal === null ? "—" : pc(r.cmvReal))}
          {linhaKv("Margem real", r.margemReal === null ? "—" : pc(r.margemReal))}
          {linhaKv("Sobra do provisionado", <span style={{ color: r.sobraProvisionado < 0 ? "var(--bad)" : "var(--ok)" }}>{brl(r.sobraProvisionado)}</span>, "tot")}
          <p className="sub2" style={{ marginTop: 10 }}>Sobra = venda real × {pc(CMV, 0)} − compras.</p>
        </div>
      </div>

      <div className="card c6">
        <div className="ch"><h2>Formas de pagamento</h2><span className="sub2">{nomeDoMes(mes)} · conferido {brl(conf)}</span></div>
        <div className="cb">
          {formas.map(([nome, v]) => (
            <div key={nome} style={{ marginBottom: 12 }}>
              <div className="kv" style={{ border: 0, padding: "0 0 4px" }}><span>{nome}</span><b>{brl(v)} <span style={{ color: "var(--mute)", fontWeight: 500 }}>· {conf ? pc(v / conf) : "0%"}</span></b></div>
              <Prog pct={conf ? (v / conf) * 100 : 0} />
            </div>
          ))}
        </div>
      </div>
      <div className="card c6">
        <div className="ch"><h2>Quando o dinheiro cai no banco</h2></div>
        <div className="cb">
          {linhaKv("Pix", "na hora")}
          {linhaKv("Débito", "próximo dia útil")}
          {linhaKv("Crédito e alimentação", "30 dias depois")}
          {linhaKv("Dinheiro e convênio", "não entram no banco")}
          <p className="sub2" style={{ marginTop: 10 }}>Previsão de venda: dia já lançado = venda real; dia que vem = média do mesmo dia da semana no mês (ou no mês anterior), como na planilha.</p>
        </div>
      </div>
    </div>
  );
}
