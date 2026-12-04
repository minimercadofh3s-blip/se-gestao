// Banco › Fluxo de caixa: fechamento de cada dia (dados reais), como na planilha Fluxo de Caixa.
import { redirect } from "next/navigation";
import { Kpi, Pill, Prog } from "@/components/ui";
import { FluxoCaixa, type LinhaFluxo } from "@/components/FluxoCaixa";
import { MesNav } from "@/components/MesNav";
import { brl, pc } from "@/lib/formato";
import { hojeISO, somarDias } from "@/lib/datas";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { conferido, diasDoMes, diferenca, previsaoDoDia, previsaoPorDiaSemana } from "@/lib/fluxo";
import { mesValido } from "@/lib/meses";

export default async function Fluxo({ searchParams }: PageProps<"/banco/fluxo">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  const atual = hoje.slice(0, 7);
  const mes = mesValido((await searchParams).mes, atual);
  const dias = diasDoMes(mes);
  const inicio = dias[0], fim = dias[dias.length - 1];

  // 10 semanas antes do mês para calcular a previsão por dia da semana.
  const todos = await fechamentosDaLoja(sessao.loja.id, somarDias(inicio, -70), fim);
  const previsao = previsaoPorDiaSemana(todos, inicio);
  const porDia = new Map(todos.filter((f) => f.data >= inicio).map((f) => [f.data, f]));
  const linhas: LinhaFluxo[] = dias.map((d) => ({ data: d, previsao: previsaoDoDia(previsao, d), f: porDia.get(d) ?? null }));
  const fs = [...porDia.values()];

  const venda = fs.reduce((s, f) => s + f.vendaSistema, 0);
  const projecao = linhas.reduce((s, l) => s + (l.f ? l.f.vendaSistema : l.previsao), 0);
  const prevMes = linhas.reduce((s, l) => s + l.previsao, 0);
  const dif = fs.reduce((s, f) => s + diferenca(f), 0);
  const sangria = fs.reduce((s, f) => s + f.sangria, 0);
  const conf = fs.reduce((s, f) => s + conferido(f), 0);
  const formas: [string, number][] = [
    ["Débito", fs.reduce((s, f) => s + f.debito, 0)], ["Dinheiro", fs.reduce((s, f) => s + f.dinheiro, 0)],
    ["Crédito", fs.reduce((s, f) => s + f.credito, 0)], ["Pix", fs.reduce((s, f) => s + f.pix, 0)],
    ["Alimentação", fs.reduce((s, f) => s + f.alimentacao, 0)], ["Convênio", fs.reduce((s, f) => s + f.convenio, 0)],
  ];

  return (
    <div className="grid">
      <div className="c12" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <MesNav mes={mes} atual={atual} caminho="/banco/fluxo" />
        <span className="sub2">Previsão = média da venda do mesmo dia da semana nas 8 semanas anteriores.</span>
      </div>
      <Kpi icone="chart" rotulo="Venda do mês" valor={brl(venda)} detalhe={fs.length ? `${fs.length} dias · média ${brl(venda / fs.length)}` : "nenhum dia lançado"} />
      <Kpi icone="up" rotulo="Projeção do mês" valor={brl(projecao)} detalhe={"previsão inicial " + brl(prevMes)} cor="g" />
      <Kpi icone="check" rotulo="Diferença de caixa" valor={(dif > 0 ? "+" : "") + brl(dif)}
        detalhe={fs.length ? <Pill tipo={dif >= 0 ? "p-ok" : "p-bad"}>{dif >= 0 ? "sobra" : "falta"}</Pill> : "—"} cor={dif >= 0 ? "g" : "r"} />
      <Kpi icone="cash" rotulo="Sangrias" valor={brl(sangria)} detalhe={"no mês"} />

      <FluxoCaixa linhas={linhas} hoje={hoje} />

      <div className="card c6">
        <div className="ch"><h2>Formas de pagamento</h2><span className="sub2">total conferido {brl(conf)}</span></div>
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
          <div className="kv"><span>Pix</span><b>na hora</b></div>
          <div className="kv"><span>Débito</span><b>próximo dia útil</b></div>
          <div className="kv"><span>Crédito e alimentação</span><b>30 dias depois</b></div>
          <div className="kv"><span>Dinheiro e convênio</span><b>não entram no banco</b></div>
          <p className="sub2" style={{ marginTop: 10 }}>O dinheiro do caixa paga fornecedores direto. Se cair em fim de semana ou feriado, vai para o próximo dia útil.</p>
        </div>
      </div>
    </div>
  );
}
