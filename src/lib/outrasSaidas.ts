// Outras saídas por dia útil (despesas, compras fora da planilha, pró-labore, folha): média das semanas já conciliadas.
import { ddmm, diaUtil, somarDias } from "./datas";
import type { conciliacoesDaLoja } from "./planilhas/conciliacao";
import { saidasForaDosBoletos } from "./planilhas/lerConciliacao";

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
