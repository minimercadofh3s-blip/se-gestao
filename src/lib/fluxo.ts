// Cálculos do Fluxo de Caixa (iguais aos da planilha). Funções puras, sem acesso ao banco.
import { proximoDiaUtil, somarDias } from "./datas";

export type Fechamento = {
  data: string;
  dinheiro: number; debito: number; credito: number; alimentacao: number; convenio: number; pix: number;
  vendaSistema: number; sangria: number; observacao: string;
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Total conferido = soma das formas de pagamento. */
export const conferido = (f: Fechamento) => r2(f.dinheiro + f.debito + f.credito + f.alimentacao + f.convenio + f.pix);
/** Diferença de caixa = total conferido − venda do sistema + sangria (+ sobra / − falta). */
export const diferenca = (f: Fechamento) => r2(conferido(f) - f.vendaSistema + f.sangria);

const diaSemana = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

/**
 * Venda prevista por dia da semana (0 = domingo): média da venda do sistema das últimas
 * `semanas` ocorrências de cada dia da semana antes de `ate` (exclusivo).
 */
export function previsaoPorDiaSemana(historico: Fechamento[], ate: string, semanas = 8): number[] {
  const antes = historico.filter((f) => f.data < ate && f.vendaSistema > 0).sort((a, b) => (a.data < b.data ? 1 : -1));
  const geral = antes.length ? antes.reduce((s, f) => s + f.vendaSistema, 0) / antes.length : 0;
  return [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const l = antes.filter((f) => diaSemana(f.data) === d).slice(0, semanas);
    return r2(l.length ? l.reduce((s, f) => s + f.vendaSistema, 0) / l.length : geral);
  });
}

export const previsaoDoDia = (previsao: number[], iso: string) => previsao[diaSemana(iso)];

/** Dias do mês (aaaa-mm-dd) de um mês aaaa-mm. */
export function diasDoMes(mes: string): string[] {
  const dias: string[] = [];
  for (let d = mes + "-01"; d.startsWith(mes); d = somarDias(d, 1)) dias.push(d);
  return dias;
}

/** Débito que cai no banco em `dia`: débitos das vendas cujo próximo dia útil seguinte é `dia` (D+1 útil). */
export function debitoQueCai(fechamentos: Fechamento[], dia: string): number {
  return r2(fechamentos.filter((f) => proximoDiaUtil(somarDias(f.data, 1)) === dia).reduce((s, f) => s + f.debito, 0));
}
