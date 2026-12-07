import "server-only";
// Previsão de saldo da loja para o Painel, o Checklist e os Fechamentos: é a MESMA conta do Cria Fluxo › Meta semanal
// (débito + Pix + dinheiro entram; crédito e vale ficam para antecipar), para o site ter um número só.
import { saldoAtual, type Loja, type Saldo } from "@/lib/dados";
import { somarDias } from "@/lib/datas";
import type { DiaPrevisao } from "@/lib/previsao";
import { configDaLoja, fluxoDaLoja } from "@/lib/criaFluxoDados";
export { outrasDaConciliacao } from "./outrasSaidas";

export type PrevisaoLoja = { saldo: Saldo; ate: string; dias: DiaPrevisao[]; outras: number; baseOutras: string; fixas: { data: string; valor: number }[] };

export async function previsaoDaLoja(loja: Loja, hoje: string, diasAFrente = 10): Promise<PrevisaoLoja | null> {
  const saldo = await saldoAtual(loja.id);
  if (!saldo) return null;
  const ate = somarDias(hoje, diasAFrente);
  const { cfg } = await configDaLoja(loja.id);
  const fc = await fluxoDaLoja(loja, cfg, hoje, ate);
  if (!fc) return null;
  const dias: DiaPrevisao[] = fc.dias.filter((d) => d.data <= ate).map((d) => ({
    data: d.data, debito: d.debito, creditoVale: 0, pix: d.pix, entradas: d.debito + d.pix + d.dinheiro,
    boletos: d.titulos, fixas: d.roteiro + d.avista, outras: d.despesas + d.folha + d.sangria, saidas: d.aPagar,
    // Banco + dinheiro no fim do dia, sem contar antecipação (igual ao Fluxo diário do Cria Fluxo).
    saldo: d.antecipar > 0 ? d.restaSemAntecipar : d.resta, estimado: d.estimado,
  }));
  const fixas = fc.dias.flatMap((d) => d.pagamentos.filter((x) => x.tipo === "roteiro" || x.tipo === "avista").map((x) => ({ data: x.data, valor: x.valor })));
  return { saldo, ate, dias, outras: fc.outrasDia, baseOutras: "mesma conta do Cria Fluxo", fixas };
}
