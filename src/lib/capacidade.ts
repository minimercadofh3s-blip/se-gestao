// Capacidade de pagamento da semana (segunda a domingo), a partir da previsão de saldo:
// quanto ENTRA no banco (cartões e Pix das vendas), quanto já está COMPROMETIDO (boletos + compras fixas)
// e as outras saídas médias. Folga = entra − outras − comprometido. Funções puras.
import { brl } from "./formato";
import { ddmm, somarDias } from "./datas";
import type { DiaPrevisao } from "./previsao";

export type Semana = {
  ini: string; fim: string; rotulo: string;
  entra: number; boletos: number; fixas: number; outras: number;
  comprometido: number; folga: number;
  saldoIni: number | null; saldoFim: number | null; menor: { data: string; saldo: number } | null;
  desde: string | null;            // a previsão só cobre a partir deste dia (saldo informado)
  estimado: boolean;               // usa venda estimada (dias ainda não vendidos)
  frase: string; tom: "bom" | "atencao" | "ruim";
};
export type PrevistoGuardado = { entra: number; boletos: number; fixas: number; outras: number; saldo_ini: number | null; saldo_fim: number | null; menor: number | null };

const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
/** Segunda-feira da semana de `iso`. */
export const segundaDa = (iso: string) => somarDias(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));

export function semanaDaPrevisao(dias: DiaPrevisao[], ini: string, saldoAntes: number | null): Semana {
  const fim = somarDias(ini, 6);
  const ds = dias.filter((d) => d.data >= ini && d.data <= fim);
  const entra = soma(ds.map((d) => d.entradas)), boletos = soma(ds.map((d) => d.boletos)), fixas = soma(ds.map((d) => d.fixas)), outras = soma(ds.map((d) => d.outras));
  const comprometido = boletos + fixas, folga = entra - outras - comprometido;
  const antes = dias.filter((d) => d.data < ini).at(-1)?.saldo ?? saldoAntes;
  const saldoFim = ds.at(-1)?.saldo ?? null;
  const menor = ds.length ? ds.reduce((a, b) => (b.saldo < a.saldo ? b : a)) : null;
  let tom: Semana["tom"], frase: string;
  if (!ds.length) { tom = "atencao"; frase = "Sem previsão para esta semana: informe o saldo do Itaú."; }
  else if (folga >= 0 && folga >= entra * 0.05) {
    tom = "bom";
    frase = `O que entra paga tudo o que está lançado e ainda sobram ${brl(folga)}. Dá para assumir mais compromissos até esse valor.`;
  } else if (folga >= 0) {
    tom = "atencao";
    frase = `Fecha no limite: o que entra paga o que está lançado, mas sobram só ${brl(folga)}. Novas compras a prazo para esta semana vão sair do saldo do banco.`;
  } else if ((menor?.saldo ?? 0) >= 0) {
    tom = "atencao";
    frase = `Os pagamentos passam ${brl(-folga)} do que entra, mas o saldo do banco cobre: o menor saldo fica em ${brl(menor!.saldo)} (${ddmm(menor!.data)}). Evite novos boletos para esta semana.`;
  } else {
    tom = "ruim";
    frase = `Faltam ${brl(-menor!.saldo)} em ${ddmm(menor!.data)}. Dá para ajustar: veja quais boletos podem mudar de data ou segure as compras a prazo que vencem nesta semana.`;
  }
  return {
    ini, fim, rotulo: `${ddmm(ini)} a ${ddmm(fim)}`,
    entra, boletos, fixas, outras, comprometido, folga,
    saldoIni: antes, saldoFim, menor: menor ? { data: menor.data, saldo: menor.saldo } : null,
    desde: ds[0] && ds[0].data > ini ? ds[0].data : null, estimado: ds.some((d) => d.estimado),
    frase, tom,
  };
}

export const paraGuardar = (s: Semana): PrevistoGuardado => ({
  entra: Math.round(s.entra), boletos: Math.round(s.boletos), fixas: Math.round(s.fixas), outras: Math.round(s.outras),
  saldo_ini: s.saldoIni == null ? null : Math.round(s.saldoIni), saldo_fim: s.saldoFim == null ? null : Math.round(s.saldoFim), menor: s.menor ? Math.round(s.menor.saldo) : null,
});
