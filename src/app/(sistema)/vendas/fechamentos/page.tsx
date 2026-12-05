// Vendas › Fechamentos: como foi a semana e o mês, com acertos, história, ações e "previsto × aconteceu".
import Link from "next/link";
import { redirect } from "next/navigation";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { diasDoMes } from "@/lib/fluxo";
import { mesValido, somarMes } from "@/lib/meses";
import { fechamentoMes, fechamentoSemana } from "@/lib/fechamentos";
import { FechamentoMesTela, FechamentoSemanaTela } from "@/components/Fechamentos";
import { segundaDa, semanaDaPrevisao } from "@/lib/capacidade";
import { metasDoMes, previsoesGuardadas } from "@/lib/metasDados";
import { previsaoDaLoja } from "@/lib/previsaoLoja";
import { painelDaLoja } from "@/lib/planilhas/painel";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

export default async function Fechamentos({ searchParams }: { searchParams: Promise<{ v?: string; s?: string; mes?: string }> }) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO();
  const sp = await searchParams;
  const visao = sp.v === "mes" ? "mes" : "semana";
  const segAtual = segundaDa(hoje);
  // Semana padrão: a última fechada (de segunda a domingo); a atual também pode ser aberta.
  const ini = sp.s && /^\d{4}-\d{2}-\d{2}$/.test(sp.s) ? segundaDa(sp.s) > segAtual ? segAtual : segundaDa(sp.s) : somarDias(segAtual, -7);
  const mesAtual = hoje.slice(0, 7);
  const mes = mesValido(sp.mes, hoje.slice(8, 10) <= "05" ? somarMes(mesAtual, -1) : mesAtual);

  const [comp, pl] = await Promise.all([seguro(comparativoDaLoja(loja.cnpj), null), seguro(painelDaLoja(loja.cnpj), null)]);
  const comparativo = comp?.dados?.base.map((b) => ({ data: b.data, fat: b.fat, cli: b.cli, cancel: b.cancel, cancelQtd: b.cancelQtd })) ?? null;
  const margem = pl?.dados?.margem ?? null;
  const alertas = (pl?.dados?.alertas ?? []).map((a) => ({ data: a.data, produto: a.produto }));
  const porHora = pl?.dados?.porHora ?? null;

  const abas = (
    <div className="c12 fch-topo">
      <div className="seg">
        <Link className={visao === "semana" ? "on" : ""} href="/vendas/fechamentos">Semana</Link>
        <Link className={visao === "mes" ? "on" : ""} href="/vendas/fechamentos?v=mes">Mês</Link>
      </div>
    </div>
  );

  if (visao === "semana") {
    const fim = somarDias(ini, 6);
    const [fech, bol, prevs, prev] = await Promise.all([
      seguro(fechamentosDaLoja(loja.id, somarDias(ini, -75), hoje), []),
      seguro(boletosDaLoja(loja.id, ini, somarDias(fim, 7)), []),
      seguro(previsoesGuardadas(loja.id, ini), new Map()),
      ini === somarDias(segAtual, -7) || ini === segAtual ? seguro(previsaoDaLoja(loja, hoje, 14), null) : Promise.resolve(null),
    ]);
    const proxIni = somarDias(ini, 7);
    const proxima = prev && proxIni >= segAtual ? semanaDaPrevisao(prev.dias, proxIni, prev.saldo.saldo) : null;
    const f = fechamentoSemana({ hoje, ini, fechamentos: fech, comparativo, margem, alertas, boletos: bol, previsto: prevs.get(ini) ?? null, proxima, porHora });
    return <FechamentoSemanaTela f={f} proxima={proxima} ini={ini} segAtual={segAtual} abas={abas} />;
  }

  // ── Mês ──
  const ant = somarMes(mes, -1);
  const fimMes = diasDoMes(mes).at(-1)!;
  const [fech, bol, mt] = await Promise.all([
    seguro(fechamentosDaLoja(loja.id, ant + "-01", fimMes < hoje ? fimMes : hoje), []),
    seguro(boletosDaLoja(loja.id, mes + "-01", fimMes), []),
    seguro(metasDoMes(loja.id, mes), { metas: null }),
  ]);
  const m = fechamentoMes({ hoje, mes, fechamentos: fech, comparativo, margem, alertas, boletos: bol, porHora, metas: mt.metas });
  return <FechamentoMesTela m={m} mes={mes} mesAtual={mesAtual} abas={abas} />;
}
