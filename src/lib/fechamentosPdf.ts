// Linhas do PDF dos fechamentos do mês: cada dia com a conta do fechamento (igual ao Resultado do dia).
// Temos que ter = venda − convênio − sangria. Total que temos = débito + crédito + alimentação + Pix + Laranjinha + dinheiro.
// A Laranjinha (máquina do Itaú) é separada pelos comentários de débito, crédito e alimentação.
import { lerObservacao, type Fechamento } from "./fluxo";

export type LinhaFechPdf = {
  data: string; lancado: boolean;
  venda: number; convenio: number; sangria: number; temos: number;
  debito: number; credito: number; alimentacao: number; pix: number; laranjinha: number; dinheiro: number;
  total: number; dif: number;
};

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

/** Soma os valores das linhas do comentário que falam da máquina do Itaú (Laranjinha). */
export function parteLaranjinha(nota: string | undefined): number {
  if (!nota) return 0;
  let s = 0;
  for (const l of nota.split("\n")) {
    if (!/laranjinha|ita[uú]/i.test(l)) continue;
    const m = /R\$\s*([\d.]+,\d{2})/.exec(l.replace(/\(total[^)]*\)/i, ""));
    if (m) s += num(m[1]);
  }
  return r2(s);
}

export function linhaDoDia(data: string, f: Fechamento | undefined): LinhaFechPdf {
  if (!f || !f.vendaSistema) {
    return { data, lancado: false, venda: 0, convenio: 0, sangria: 0, temos: 0, debito: 0, credito: 0, alimentacao: 0, pix: 0, laranjinha: 0, dinheiro: 0, total: 0, dif: 0 };
  }
  const { notas } = lerObservacao(f.observacao);
  // Só tira a parte da Laranjinha se ela couber no valor da coluna (comentário antigo ou diferente fica todo na Cielo)
  const tira = (v: number, nota?: string) => { const l = parteLaranjinha(nota); return l > 0 && l <= v + 0.005 ? l : 0; };
  const lD = tira(f.debito, notas.debito), lC = tira(f.credito, notas.credito), lA = tira(f.alimentacao, notas.alimentacao);
  const laranjinha = r2(lD + lC + lA);
  const temos = r2(f.vendaSistema - f.convenio - f.sangria);
  const total = r2(f.debito + f.credito + f.alimentacao + f.pix + f.dinheiro);
  return {
    data, lancado: true, venda: f.vendaSistema, convenio: f.convenio, sangria: f.sangria, temos,
    debito: r2(f.debito - lD), credito: r2(f.credito - lC), alimentacao: r2(f.alimentacao - lA), pix: f.pix, laranjinha, dinheiro: f.dinheiro,
    total, dif: r2(total - temos),
  };
}
