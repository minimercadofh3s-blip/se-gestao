// Cria Fluxo › DCC (Demonstração de Construção do Caixa): o caixa que a venda devia ter formado × o que se formou,
// e onde está a diferença, forma por forma de pagamento.
import { redirect } from "next/navigation";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { dccDosMeses } from "@/lib/criaFluxoDcc";
import { TelaDcc } from "@/components/criaFluxo/Dcc";
import { boletosDaLoja, fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { dreDaLoja } from "@/lib/planilhas/dre";
import { extratoDaLoja, juntarConciliacoes } from "@/lib/extrato/dados";
import { atrasosDaLoja } from "@/lib/jurosAtraso";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

export default async function DccPagina() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO();
  const de = somarDias(hoje, -400);
  const [{ cfg }, dre, conc, fech, boletos, ext, atr] = await Promise.all([
    configDaLoja(loja.id),
    seguro(dreDaLoja(loja.cnpj), null),
    seguro(conciliacoesDaLoja(loja.cnpj), null),
    seguro(fechamentosDaLoja(loja.id, de, hoje), []),
    seguro(boletosDaLoja(loja.id, de, hoje), []),
    seguro(extratoDaLoja(loja, de, hoje), null),
    seguro(atrasosDaLoja(loja.id, de, hoje), { lista: [], meses: [] }),
  ]);
  if (!dre?.dados) {
    return <div className="card"><div className="soon"><h3>DRE não encontrada</h3><p>{dre?.erro ?? "Esta loja ainda não tem a planilha de DRE ligada."}</p></div></div>;
  }
  const meses = dccDosMeses({ dre: dre.dados.dre, fechamentos: fech, boletos, conciliacoes: ext ? juntarConciliacoes(conc?.lista ?? [], ext) : conc?.lista ?? [], cfg, atrasos: atr.lista });
  if (!meses.length) return <div className="card"><div className="soon"><h3>Nenhum mês fechado ainda</h3><p>Quando a DRE marcar um mês como fechado e houver fechamentos de caixa dele, a DCC aparece aqui.</p></div></div>;
  return <TelaDcc meses={meses} />;
}
