// Funcionários › 13º salário: quanto cada pessoa recebe, 1ª parcela (até 30/11) e 2ª parcela (até 20/12).
// Salários são dados pessoais (LGPD): só o dono e o gerente veem esta tela.
import { Decimo13, type Pessoa13 } from "@/components/Decimo13";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { ddmmaaaa, hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { folhasDesde, mediaExtras, pagos13 } from "@/lib/folhaHistorico";
import { calcularDecimo, limites13 } from "@/lib/trabalhista";

export default async function DecimoTerceiro({ searchParams }: PageProps<"/funcionarios/decimo">) {
  const sp = await searchParams;
  const hoje = hojeISO();
  const ano = typeof sp.ano === "string" && /^20\d{2}$/.test(sp.ano) ? Number(sp.ano) : Number(hoje.slice(0, 4));

  const { dados, quadro, permitido, pessoas: equipe } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;

  const [{ linhas }, { pagos, erro }] = await Promise.all([folhasDesde(`${ano}-01`), pagos13(ano)]);
  const medias = mediaExtras(linhas.filter((l) => l.mes <= `${ano}-12`));
  const quem = equipe.filter((p) => p.res13 > 0);
  const fora = equipe.filter((p) => !(p.res13 > 0));
  const pessoas: Pessoa13[] = quem.map((p) => {
    const m = medias.get(p.nome), x = pagos.get(p.nome);
    return {
      nome: p.nome, registrado: p.registrado, salario: p.salario, mediaHE: m ? Math.round(m.media * 100) / 100 : p.horasExtras, mesesHE: m?.meses ?? 0,
      admissao: p.admissao, primeira: x ? x.primeira : null, primeiraPagaEm: x?.primeiraPagaEm ?? null, segundaPagaEm: x?.segundaPagaEm ?? null,
    };
  });
  const calc = pessoas.map((p) => ({ p, d: calcularDecimo({ ...p, ano, primeira: p.primeira ?? 0 }) }));
  const integral = soma(calc.map((c) => c.d.integral));
  const pagoPrimeira = soma(calc.filter((c) => c.p.primeiraPagaEm || c.p.primeira).map((c) => c.d.primeira));
  const faltaSegunda = soma(calc.filter((c) => !c.p.segundaPagaEm).map((c) => calcularDecimo({ ...c.p, ano, primeira: c.p.primeira ?? c.d.sugestaoPrimeira }).segundaLiquida));
  const fgts = soma(calc.map((c) => c.d.fgts));
  const lim = limites13(ano);
  const pagas2 = calc.filter((c) => c.p.segundaPagaEm).length;

  return (
    <div className="grid">
      {quadro}
      <form className="card c12" method="get" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", padding: 16 }}>
        <label className="campo">Ano<input name="ano" type="number" min={2020} max={2100} defaultValue={ano} style={{ width: 110 }} /></label>
        <button className="btn-sec">Ver ano</button>
        <span className="sub2">1ª parcela até <b>{ddmmaaaa(lim.primeira)}</b> · 2ª parcela até <b>{ddmmaaaa(lim.segunda)}</b>{lim.segunda !== `${ano}-12-20` ? " (o dia 20 cai em fim de semana: paga antes)" : ""}.</span>
      </form>
      {erro && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>Para guardar o que já foi pago, falta criar o 13º no Supabase (etapa 10). O cálculo abaixo já funciona.</p></div></div>}

      <Kpi icone="wallet" rotulo={`13º de ${ano} (total)`} valor={brl(integral)} detalhe={pessoas.length + " funcionários"} />
      <Kpi icone="check" rotulo="1ª parcela já paga" valor={brl(pagoPrimeira)} detalhe={calc.filter((c) => c.p.primeiraPagaEm).length + " de " + pessoas.length + " marcadas como pagas"} cor="g" />
      <Kpi icone="cal" rotulo="Falta pagar (2ª parcela)" valor={brl(faltaSegunda)} detalhe={<Pill tipo={pagas2 === pessoas.length ? "p-ok" : hoje > lim.segunda ? "p-bad" : "p-warn"}>{pagas2 === pessoas.length ? "tudo pago" : "até " + ddmmaaaa(lim.segunda)}</Pill>} cor={pagas2 === pessoas.length ? "g" : "y"} />
      <Kpi icone="pct" rotulo="FGTS do 13º" valor={brl(fgts)} detalhe="só registrados · vai na guia de dezembro" />

      <Decimo13 ano={ano} pessoas={pessoas} />

      <div className="card c12">
        <div className="ch"><h2>Como o 13º é calculado</h2></div>
        <div className="cb sub2" style={{ lineHeight: 1.6 }}>
          • Valor do ano = (salário + média das horas extras e domingos) × meses trabalhados ÷ 12. Conta o mês em que a pessoa trabalhou 15 dias ou mais.<br />
          • 1ª parcela: metade, sem descontos, até 30/11. 2ª parcela: o resto, até 20/12, descontando o INSS sobre o 13º inteiro (tabela 2026).<br />
          • Imposto de renda: em 2026, quem ganha até R$ 5.000 por mês não paga, então aqui não há IR.<br />
          • Funcionário sem registro também tem direito ao 13º; só não tem INSS nem FGTS na guia.<br />
          {fora.length > 0 && <>• Fora desta lista (a planilha não reserva 13º para eles): {fora.map((p) => p.nome.split(" ")[0]).join(", ")}.<br /></>}
          São estimativas para planejar o caixa: confira os valores finais com o contador.
        </div>
      </div>
    </div>
  );
}
