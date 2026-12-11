// DRE e custos › DRE automática: a DRE do mês montada com o que já está lançado no site, mais o checklist do fechamento.
import { jurosDaObs } from "@/lib/dreContas";
import { redirect } from "next/navigation";
import { MesNav } from "@/components/MesNav";
import { DreAutomatica } from "@/components/DreAutomatica";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { mesValido } from "@/lib/meses";
import { montarDreAuto } from "@/lib/dreAuto";
import { dreDaLoja } from "@/lib/planilhas/dre";
import { codigo } from "@/lib/dreOrcado";
import { mesDaDre } from "@/lib/criaFluxoDcc";

export default async function DreAutomaticaPagina({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  if (!["dono", "gerente"].includes(sessao.loja.papel)) return <div className="grid"><p className="aviso c12">Só o dono ou o gerente veem a DRE.</p></div>;
  const hoje = hojeISO();
  const mes = mesValido((await searchParams).mes, hoje.slice(0, 7));
  const ult = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
  const fim = `${mes}-${String(ult).padStart(2, "0")}`;
  const [fech, bols, dre] = await Promise.all([
    fechamentosDaLoja(sessao.loja.id, mes + "-01", fim).catch(() => []),
    // O mês de consumo pode vencer no mês seguinte (energia, DAS): lê até 60 dias depois.
    boletosDaLoja(sessao.loja.id, mes + "-01", somarDias(fim, 60)).catch(() => []),
    dreDaLoja(sessao.loja.cnpj).catch(() => null),
  ]);
  const pessoas = dre?.dados?.equipe.pessoas ?? [];
  const equipe = pessoas.length ? { salarios: pessoas.reduce((s, x) => s + x.salario + x.horasExtras, 0), beneficios: pessoas.reduce((s, x) => s + x.cesta + x.vr, 0) } : null;
  // A planilha DRE do mesmo mês, para comparar linha a linha e grupo a grupo
  const planilha = new Map<string, number | null>(), planilhaGrupo = new Map<string, number | null>();
  const d0 = dre?.dados?.dre, k = d0 ? d0.meses.findIndex((m) => mesDaDre(m) === mes) : -1;
  if (d0 && k >= 0) for (const l of d0.linhas) {
    const v = l.valores[k]?.n ?? null, c = codigo(l);
    if (c) planilhaGrupo.set(c, v == null ? null : Math.abs(v)); else planilha.set(l.conta.trim(), v == null ? null : Math.abs(v));
  }
  const d = montarDreAuto({
    mes, hoje, fechamentos: fech, equipe, planilha,
    boletos: bols.map((b) => ({ categoria: b.categoria, conta: b.conta, competencia: b.competencia, vencimento: b.vencimento, valor: b.valor, fornecedor: b.fornecedor, juros: jurosDaObs(b.observacao) })),
  });
  return (
    <div className="grid">
      <div className="c12" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <MesNav mes={mes} atual={hoje.slice(0, 7)} caminho="/dre/automatica" />
        <span className="sub2">Montada sozinha com os fechamentos do dia e os lançamentos de Boletos. Nada é digitado de novo.</span>
      </div>
      <DreAutomatica d={d} planilhaGrupo={planilhaGrupo} temPlanilha={k >= 0} />
    </div>
  );
}
