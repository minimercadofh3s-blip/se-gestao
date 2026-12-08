// Compras › Teto e provisão. Em cima, o Teto de compras pela regra da planilha Teto de Gasto, aba "Fluxo Semanal"
// (ver src/lib/tetoCompras.ts): débito + PIX que entram na semana do vencimento − contas − fixas = limite; 80% dele
// pode virar compra variável. Embaixo, o mês e a provisão (CMV).
import { redirect } from "next/navigation";
import { MesProvisao } from "@/components/compras/MesProvisao";
import { Kpi } from "@/components/ui";
import { PedidoDeHoje, Semana, sinal } from "@/components/compras/TetoSemana";
import { brl } from "@/lib/formato";
import { lojaAtual } from "@/lib/dados";
import { ddmm, hojeISO } from "@/lib/datas";
import { tetoDaLoja } from "@/lib/tetoDados";

export default async function Teto() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  const t = await tetoDaLoja(sessao.loja, hoje);
  const { esta, proxima, pedido } = t;
  const alvo = t.pedidoSemana;

  return (
    <>
    <div className="grid">
      <Kpi icone="chart" rotulo="Entra de débito + PIX" valor={brl(alvo.entra)} detalhe={`boletos de ${ddmm(alvo.ini)} a ${ddmm(alvo.fim)}`} />
      <Kpi icone="pct" rotulo="Teto para variáveis (80%)" valor={sinal(alvo.podeUsar)} detalhe="débito + PIX − contas − fixas, × 80%" cor={alvo.podeUsar < 0 ? "r" : "g"} />
      <Kpi icone="cart" rotulo="Variáveis já lançadas" valor={brl(alvo.totVariaveis)} detalhe={`${alvo.variaveis.length} notas que vencem nessa semana`} />
      <Kpi icone="wallet" rotulo="Ainda pode comprar" valor={sinal(alvo.aindaPode)} detalhe={`Pedido de hoje: cabe até ${brl(Math.max(0, pedido.cabe))}`} cor={alvo.aindaPode < 0 ? "r" : "g"} />

      <PedidoDeHoje pedido={pedido} />

      <Semana s={esta} titulo={`Esta semana · ${ddmm(esta.ini)} a ${ddmm(esta.fim)}`} sub="boletos que vencem agora" antes={false} />
      <Semana s={proxima} titulo={`Semana que vem · ${ddmm(proxima.ini)} a ${ddmm(proxima.fim)}`} sub="onde vencem as compras desta semana" antes={hoje < proxima.ini} />
      {t.roteiroErro && <div className="card c12"><div className="cb"><p className="sub2">{t.roteiroErro} Sem o roteiro, as compras fixas contam só pelas notas lançadas.</p></div></div>}
      <div className="card c12">
        <div className="ch"><h2>Regras do caixa</h2><span className="sub2">planilha Teto de Gasto</span></div>
        <div className="cb">
          <div className="kv"><span><b>Débito + PIX</b> pagam os boletos de fornecedor. Os boletos da semana nunca passam do que entra de débito e PIX.</span></div>
          <div className="kv"><span><b>Crédito e vale</b> pagam as contas fixas. Não antecipar: cada antecipação come o mês seguinte.</span></div>
          <div className="kv"><span><b>Dinheiro</b> paga Ceasa, ovos e sangria. Por isso não entra no teto.</span></div>
          <div className="kv"><span><b>Vencimento:</b> prefira boleto na segunda, o dia mais forte. Evite boleto grande na quinta, o dia mais fraco.</span></div>
        </div>
      </div>
    </div>
    <h2 className="secao-titulo">Mês e provisão</h2>
    <MesProvisao />
    </>
  );
}
