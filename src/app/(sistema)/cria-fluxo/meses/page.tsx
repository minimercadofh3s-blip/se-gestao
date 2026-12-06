// Cria Fluxo › Meses fechados: a história de cada mês — resultado, como a loja recebeu, o que aconteceu no banco
// e o que o plano pedia (guardar % da venda, retirar no máximo o pró-labore semanal).
import { redirect } from "next/navigation";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { mesesFechados } from "@/lib/criaFluxoHistorico";
import { TelaMeses } from "@/components/criaFluxo/MesesFechados";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { dreDaLoja } from "@/lib/planilhas/dre";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

export default async function MesesFechados() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO();
  const [{ cfg }, dre, conc, fech] = await Promise.all([
    configDaLoja(loja.id),
    seguro(dreDaLoja(loja.cnpj), null),
    seguro(conciliacoesDaLoja(loja.cnpj), null),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -400), hoje), []),
  ]);
  if (!dre?.dados) {
    return <div className="card"><div className="soon"><h3>DRE não encontrada</h3><p>{dre?.erro ?? "Esta loja ainda não tem a planilha de DRE ligada."}</p></div></div>;
  }
  const meses = mesesFechados({ dre: dre.dados.dre, fechamentos: fech, conciliacoes: conc?.lista ?? [], cfg });
  if (!meses.length) return <div className="card"><div className="soon"><h3>Nenhum mês fechado ainda</h3><p>Quando a DRE marcar um mês como fechado, a história dele aparece aqui.</p></div></div>;
  return <TelaMeses meses={meses} pctMeta={cfg.pctMeta} prolaboreSemana={cfg.prolaboreSemana} />;
}
