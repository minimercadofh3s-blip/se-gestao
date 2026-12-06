import "server-only";
// Previsão de saldo da loja (mesma conta da página Banco › Previsão), usada também pelo Checklist.
import { boletosDaLoja, fechamentosDaLoja, saldoAtual, type Loja, type Saldo } from "@/lib/dados";
import { ddmm, diaUtil, somarDias } from "@/lib/datas";
import { preverSaldo, type DiaPrevisao } from "@/lib/previsao";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { saidasForaDosBoletos } from "@/lib/planilhas/lerConciliacao";
import { fixasAEntrar, roteirosDaLoja } from "@/lib/planilhas/teto";

export type PrevisaoLoja = { saldo: Saldo; ate: string; dias: DiaPrevisao[]; outras: number; baseOutras: string; fixas: { data: string; valor: number }[] };

/** Outras saídas por dia útil: média das semanas já conciliadas (despesas, compras fora da planilha, pró-labore, folha). */
export function outrasDaConciliacao(conc: Awaited<ReturnType<typeof conciliacoesDaLoja>>): { outras: number; baseOutras: string } {
  const ult = conc?.lista.at(-1);
  let outras = 0, baseOutras = "sem conciliação ligada";
  if (ult) {
    const fechadas = ult.semanas.filter((s) => s.saldoFinal !== null);
    const fimTxt = /(\d{1,2})\/(\d{1,2})\s*$/.exec(fechadas.at(-1)?.semana ?? "");
    const fim = fimTxt ? `${ult.mes.slice(0, 4)}-${fimTxt[2].padStart(2, "0")}-${fimTxt[1].padStart(2, "0")}` : somarDias(ult.mes + "-01", 27);
    let uteis = 0;
    for (let d = ult.mes + "-01"; d <= fim; d = somarDias(d, 1)) if (diaUtil(d)) uteis++;
    outras = uteis ? saidasForaDosBoletos(ult) / uteis : 0;
    baseOutras = `média da conciliação até ${ddmm(fim)} (${uteis} dias úteis)`;
  }
  return { outras, baseOutras };
}

export async function previsaoDaLoja(loja: Loja, hoje: string, diasAFrente = 10): Promise<PrevisaoLoja | null> {
  const saldo = await saldoAtual(loja.id);
  if (!saldo) return null;
  const ate = somarDias(hoje, diasAFrente);
  const [fech, boletos, conc, rot] = await Promise.all([
    fechamentosDaLoja(loja.id, somarDias(saldo.data, -45), hoje),
    boletosDaLoja(loja.id, somarDias(saldo.data, 1), ate),
    conciliacoesDaLoja(loja.cnpj),
    roteirosDaLoja(loja.cnpj, hoje),
  ]);

  const { outras, baseOutras } = outrasDaConciliacao(conc);
  const fixas = rot ? fixasAEntrar(rot.roteiros, hoje).filter((f) => f.data > saldo.data && f.data <= ate) : [];
  const dias = preverSaldo({ saldo: saldo.saldo, saldoEm: saldo.data, ate, hoje, fechamentos: fech, boletos, outrasPorDiaUtil: outras, fixasAEntrar: fixas });
  return { saldo, ate, dias, outras, baseOutras, fixas };
}
