// Configurações › Manual: a rotina da plataforma passo a passo (dia, durante o dia, segunda-feira, mês) e o mapa do site.
import Link from "next/link";

const L = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href}><b>{children}</b></Link>;

export default function Manual() {
  return (
    <div className="grid manual">
      <div className="card c12"><div className="cb">
        <h2>Como usar este manual</h2>
        <p>O site só responde certo se os dados entrarem antes. A regra é sempre a mesma: <b>primeiro lançar, depois ler</b>. Saldo do Itaú, fechamento de caixa, notas e extrato entram; o Painel, o Cria Fluxo e a Assist FH devolvem as respostas.</p>
        <div className="scroll"><table>
          <thead><tr><th>Rotina</th><th>Quando</th><th>Tempo</th></tr></thead>
          <tbody>
            <tr><td>Rotina da manhã</td><td>Todo dia, até as 10h</td><td>10 a 15 min</td></tr>
            <tr><td>Antes de comprar ou retirar</td><td>Quando um fornecedor chegar ou antes de tirar dinheiro</td><td>1 a 2 min</td></tr>
            <tr><td>Rotina da segunda-feira</td><td>Toda segunda, às 10h</td><td>20 a 30 min</td></tr>
            <tr><td>Rotina do mês</td><td>Do dia 1 ao 5º dia útil</td><td>1 hora</td></tr>
          </tbody>
        </table></div>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>1. Todo dia de manhã</h2>
        <p>Nesta ordem. Os passos 1 e 2 alimentam todo o resto: sem eles, as previsões ficam erradas.</p>
        <ol>
          <li><b>Informar o saldo do Itaú.</b> No <L href="/">Painel</L>, toque em Atualizar no cartão Saldo Itaú e digite o saldo do app do banco. Toda previsão de caixa parte desse número.</li>
          <li><b>Lançar o fechamento de caixa de ontem.</b> Em <L href="/vendas">Vendas › Fluxo do mês</L>, toque no dia de ontem e lance venda do sistema, dinheiro, débito, crédito, Pix, vale, convênio e sangria. Na segunda, lance sábado e domingo.</li>
          <li><b>Abrir o <L href="/checklist">Checklist</L>.</b> Ele marca em vermelho o que falta: venda e caixa de ontem, compras e notas, boletos de hoje, banco nos próximos 3 dias, margem e CMV e, na segunda, a conciliação. Resolva cada item pelo botão dele.</li>
          <li><b>Ler o Painel</b>, de cima para baixo:
            <ul>
              <li><b>Atenção aos dados</b>: se aparecer, resolva primeiro;</li>
              <li>venda de hoje, de ontem e do mês;</li>
              <li><b>Metas do mês</b>: quanto falta e por dia;</li>
              <li><b>Saldo previsto (banco + dinheiro)</b> e <b>Pagamentos da semana</b>;</li>
              <li><b>Pendências</b>: o que precisa de ação hoje.</li>
            </ul>
          </li>
          <li><b>Conferir os boletos de hoje.</b> Em <L href="/boletos">Boletos</L>, filtros Vence hoje e Atrasados.</li>
          <li><b>Ler o Plano de ação.</b> Em <L href="/cria-fluxo">Cria Fluxo › Meta semanal</L>: a conta da semana, por que falta e o que fazer, em ordem. Se aparecer o <b>ponto crítico</b>, é o dia em que o saldo fica abaixo da reserva.</li>
          <li><b>Perguntar à Assist FH</b>, se precisar: <i>O que posso comprar hoje?</i> e <i>Quanto consigo guardar esta semana?</i></li>
        </ol>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>2. Durante o dia</h2>
        <p><b>Quando um fornecedor chegar, antes de fechar o pedido:</b></p>
        <ol>
          <li>Na <b>Assist FH</b>, toque em <i>O que posso comprar hoje?</i>. Fixas (Ceasa, hortifrúti) pode comprar normal; nas variáveis ela diz se cabe ou o máximo. Mostra também quanto cabe no teto da semana e numa compra nova a prazo.</li>
          <li>Detalhes em <L href="/compras/roteiro">Compras › Roteiro</L> e <L href="/compras/teto">Compras › Teto e provisão</L>.</li>
          <li>Comprou? Lance a compra e o boleto na planilha de Compras do mês. O site lê a planilha sozinho a cada 10 minutos (ou toque em Atualizar no topo).</li>
        </ol>
        <p><b>Nota fiscal chegou:</b> confira em <L href="/compras/notas">Compras › Notas fiscais</L>.</p>
        <p><b>Antes de tirar dinheiro:</b> em <L href="/cria-fluxo">Cria Fluxo › Meta semanal</L>, quadro <b>Pode retirar?</b>: diz se cabe sem deixar o caixa abaixo da reserva.</p>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>3. Toda segunda-feira, às 10h</h2>
        <p>Primeiro a rotina da manhã. Depois:</p>
        <ol>
          <li><b>Baixar o extrato do Itaú em OFX</b> (Extrato › Exportar › OFX, às vezes chamado “Money”). Comece 2 dias antes do último dia que já está no site: a Conciliação mostra a data certa. Às 10h porque o Itaú só dá baixa no Pix do fim de semana na segunda.</li>
          <li><b>Anexar o extrato</b> em <L href="/banco/conciliacao">Banco › Conciliação</L>.</li>
          <li><b>Responder “O que é cada um?”</b> para os nomes que o site não reconheceu. A resposta vale para os próximos extratos.</li>
          <li><b>Conferir o fechamento da semana</b>: Entradas × Saídas e Fechamento por semana têm que dar <b>Conciliado</b>.</li>
          <li><b>Ver como foi a semana</b> em <L href="/vendas/fechamentos">Vendas › Fechamentos</L>.</li>
          <li><b>Olhar a semana nova</b>: <L href="/compras/roteiro">Roteiro</L>, <L href="/compras/teto">Teto e provisão</L> e o Plano de ação em <L href="/cria-fluxo">Meta semanal</L>.</li>
          <li><b>Olhar os prazos da equipe</b> em <L href="/funcionarios/prazos">Funcionários › Prazos</L>.</li>
        </ol>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>4. Todo mês</h2>
        <p><b>No dia 1:</b></p>
        <ol>
          <li><b>Metas do mês</b> em <L href="/vendas/metas">Vendas › Metas</L>: escolha o foco, confira e salve.</li>
          <li><b>Plano do mês</b> em <L href="/cria-fluxo/mensal">Cria Fluxo › Plano do mês</L>: meta de guardar por semana, pró-labore e teto de compras.</li>
          <li><b>Parâmetros</b>, só se algo mudou: <L href="/cria-fluxo/parametros">Cria Fluxo › Parâmetros</L>.</li>
          <li><b>Planilhas novas do mês</b> (Compras e Conciliação): avise para ligar no site.</li>
        </ol>
        <p><b>Até o 5º dia útil:</b></p>
        <ol start={5}>
          <li><b>Folha</b> em <L href="/funcionarios/folha">Funcionários › Folha do mês</L>: anexe os holerites e confira FGTS e INSS.</li>
          <li><b>Pago pelo banco × folha</b>: cada pessoa com ✓ Conciliado (precisa do extrato da semana do pagamento).</li>
          <li><b>13º</b> em <L href="/funcionarios/decimo">Funcionários › 13º salário</L> (1ª parcela até 30/11, 2ª até 20/12).</li>
        </ol>
        <p><b>Quando o contador fechar a DRE do mês anterior:</b></p>
        <ol start={8}>
          <li><b>DRE</b> em <L href="/dre">DRE e custos</L>.</li>
          <li><b>DCC</b> em <L href="/cria-fluxo/dcc">Cria Fluxo › DCC</L>, ou na Assist FH: <i>Como fechou o caixa do mês?</i> e <i>Onde o dinheiro escapou?</i></li>
          <li><b>Pessoal</b> em <L href="/pessoal">Pessoal</L>: gastos pessoais pela conta da loja, sempre separados.</li>
        </ol>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>5. Quando algo dá errado</h2>
        <div className="scroll"><table>
          <thead><tr><th>O que aparece</th><th>O que fazer</th></tr></thead>
          <tbody>
            <tr><td>Atenção aos dados no Painel</td><td>Toque em Como resolver. Quase sempre é fechamento sem lançar, saldo sem informar ou um passo no Supabase.</td></tr>
            <tr><td>Previsão ou Plano de ação estranho</td><td>Confira o saldo do Itaú de hoje e o fechamento de ontem. Depois toque em Atualizar no topo.</td></tr>
            <tr><td>Boleto pago aparece em aberto</td><td>Marque como pago em Boletos ou na planilha de Compras.</td></tr>
            <tr><td>Extrato não sobe</td><td>Tem que ser .ofx. PDF e planilha não entram.</td></tr>
            <tr><td>Semana da Conciliação não bateu</td><td>Falta extrato de algum dia ou tem lançamento no grupo errado. Exporte de novo desde 2 dias antes.</td></tr>
            <tr><td>Caixa com falta</td><td>Em Banco › Caixa da loja, veja o dia: contagem e sangrias.</td></tr>
            <tr><td>Pix de costume alto demais</td><td>Tem saída sem resposta ou no grupo errado em Banco › Conciliação.</td></tr>
            <tr><td>Duas telas com números diferentes</td><td>Tire print das duas e mande para o suporte.</td></tr>
          </tbody>
        </table></div>
      </div></div>

      <div className="card c12"><div className="cb">
        <h2>6. Mapa do site</h2>
        <div className="scroll"><table>
          <thead><tr><th>Módulo</th><th>Para que serve</th></tr></thead>
          <tbody>
            <tr><td><b>Painel</b></td><td>Resumo do dia: vendas, metas, saldo previsto, pagamentos e pendências</td></tr>
            <tr><td><b>Cria Fluxo</b></td><td>Meta semanal (Plano de ação), Plano do mês, DCC e Parâmetros</td></tr>
            <tr><td><b>Checklist</b></td><td>O que conferir toda manhã</td></tr>
            <tr><td><b>Banco</b></td><td>Visão geral, Conciliação do extrato, Recebimentos e Caixa da loja</td></tr>
            <tr><td><b>Boletos</b></td><td>Contas a pagar: hoje, 7 dias, atrasados, pagos</td></tr>
            <tr><td><b>Compras</b></td><td>Semana, Notas fiscais, Fornecedores, Roteiro, Teto e provisão</td></tr>
            <tr><td><b>Vendas</b></td><td>Fluxo do mês (lançar o caixa), Comparativo, Fechamentos e Metas</td></tr>
            <tr><td><b>Margem</b></td><td>Margem diária, Alertas de produto e Curva ABC</td></tr>
            <tr><td><b>Estoque</b></td><td>Estoque parado e Inventário rotativo</td></tr>
            <tr><td><b>Funcionários</b></td><td>Custo real, folha, 13º, prazos, férias e rescisão (só dono e gerente)</td></tr>
            <tr><td><b>DRE e custos</b></td><td>Resultado do mês e custos da loja</td></tr>
            <tr><td><b>Pessoal</b></td><td>Gastos pessoais pagos pela conta da loja, sempre separados</td></tr>
            <tr><td><b>Assist FH</b></td><td>Respostas rápidas: o que comprar hoje, quanto guardar, DCC, boletos e saldo</td></tr>
            <tr><td><b>Configurações</b></td><td>Toque no círculo com suas iniciais: aparência, nome, senha e este manual</td></tr>
          </tbody>
        </table></div>
      </div></div>
    </div>
  );
}
