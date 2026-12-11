// Boletos: contas a pagar do mês, lidas do banco de dados da loja.
import { redirect } from "next/navigation";
import { ListaBoletos } from "@/components/ListaBoletos";
import { ImportarDda } from "@/components/ImportarDda";
import { DdaForaDoSite } from "@/components/DdaForaDoSite";
import { ddaForaDoSite } from "@/lib/ddaDados";
import { RETIRADA, TAXA_ANTECIPACAO } from "@/lib/categorias";
import { NovoBoleto } from "@/components/NovoBoleto";
import { Kpi, Pill, Titulo } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { boletosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, nomeMes, somarDias, ddmm } from "@/lib/datas";
import { PlanilhasCompras } from "@/components/PlanilhasCompras";
import { planilhasDaLoja } from "@/lib/planilhas/sincronizar";
import { somarMes } from "@/lib/meses";
import { SeletorMes } from "@/components/SeletorMes";

export default async function Boletos({ searchParams }: PageProps<"/boletos">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/");
  const hoje = hojeISO();
  const sp = await searchParams;
  const mesAtual = hoje.slice(0, 7);
  const buscaUrl = typeof sp.busca === "string" ? sp.busca.slice(0, 60) : "";
  // Mês escolhido (padrão: o mês de hoje). A lista vai de 12 meses atrás até 3 meses à frente.
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : mesAtual;
  const opcoes = [...new Set([mes, ...Array.from({ length: 16 }, (_, i) => somarMes(mesAtual, 3 - i))])].sort().reverse().map((m) => {
    const nome = nomeMes(m + "-01");
    return { valor: m, rotulo: `${nome[0].toUpperCase() + nome.slice(1)} de ${m.slice(0, 4)}${m === mesAtual ? " (este mês)" : ""}` };
  });
  const inicio = mes + "-01";
  const fim = somarDias(somarDias(inicio, 32).slice(0, 8) + "01", -1);
  const em7 = somarDias(hoje, 7);
  const [todos, ligadas, dda] = await Promise.all([boletosDaLoja(sessao.loja.id, inicio, fim), planilhasDaLoja(sessao.loja.id), ddaForaDoSite(sessao.loja.id)]);
  // Não são boletos: a taxa da antecipação (só DRE e Banco › Crédito a receber) e a retirada pessoal (Painel e Pessoal).
  const boletos = todos.filter((b) => b.fornecedor !== TAXA_ANTECIPACAO && b.fornecedor !== RETIRADA);
  const compras = ligadas.filter((p) => p.tipo.startsWith("compras-"));
  const mesesParaLigar = Array.from({ length: 14 }, (_, i) => somarMes(mesAtual, 1 - i)); // mês que vem até 12 meses atrás

  const total = soma(boletos.map((b) => b.valor));
  const pago = soma(boletos.filter((b) => b.pago).map((b) => b.valor));
  const atrasados = boletos.filter((b) => b.status === "Atrasado");
  const hojeL = boletos.filter((b) => b.status === "Vence hoje");
  const naoPrev = boletos.filter((b) => b.naoPrevisto).sort((a, b) => b.valor - a.valor);
  const prox = boletos.filter((b) => !b.pago && b.pagarEm > hoje && b.pagarEm <= em7);

  return (
    <>
      <Titulo titulo="Boletos" sub={`Contas a pagar de ${nomeMes(inicio)} de ${mes.slice(0, 4)}`} />
      <div className="grid">
        <div className="c12" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <SeletorMes meses={opcoes} atual={mes} base="/boletos?mes=" />
          {mes !== mesAtual && <a href="/boletos" className="btn-sec" style={{ textDecoration: "none" }}>Voltar para este mês</a>}
        </div>
        <Kpi icone="list" rotulo="Total do mês" valor={brl(total)} detalhe={boletos.length + " boletos lançados"} />
        <Kpi icone="check" rotulo="Pago" valor={brl(pago)} detalhe={<Pill tipo="p-ok">{total ? Math.round((pago / total) * 100) : 0}% do mês</Pill>} cor="g" />
        <Kpi icone="alert" rotulo="Em aberto" valor={brl(total - pago)} detalhe={atrasados.length ? <Pill tipo="p-bad">{atrasados.length} {atrasados.length > 1 ? "atrasados" : "atrasado"}</Pill> : <Pill tipo="p-ok">nenhum atrasado</Pill>} cor="y" />
        <Kpi icone="cal" rotulo="Vence hoje" valor={brl(soma(hojeL.map((b) => b.valor)))} detalhe={`${hojeL.length} boletos · próximos 7 dias ${brl(soma(prox.map((b) => b.valor)))} (até ${ddmm(em7)})`} />
        <NovoBoleto />
        {naoPrev.length > 0 && (
          <div className="card c12 np-resumo">
            <div><b>Pagamentos não previstos em {nomeMes(inicio)}: {brl(soma(naoPrev.map((b) => b.valor)))}</b> em {naoPrev.length} {naoPrev.length > 1 ? "lançamentos" : "lançamento"} ({total ? Math.round((soma(naoPrev.map((b) => b.valor)) / total) * 100) : 0}% do total do mês)</div>
            <small>{naoPrev.slice(0, 6).map((b) => `${b.fornecedor} ${brl(b.valor)} (${ddmm(b.pagarEm)})`).join(" · ")}{naoPrev.length > 6 ? " · …" : ""}</small>
            <small>São gastos que não estavam programados. Se esse valor aparece todo mês, vale guardar uma reserva para imprevistos.</small>
          </div>
        )}
        <ImportarDda />
        <DdaForaDoSite itens={dda.itens} />
        <ListaBoletos key={buscaUrl} boletos={boletos} hoje={hoje} em7dias={em7} buscaInicial={buscaUrl} />
        {ligadas.length > 0 && <PlanilhasCompras ligadas={compras} mesesParaLigar={mesesParaLigar} />}
      </div>
    </>
  );
}
