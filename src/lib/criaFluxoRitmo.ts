// Cria Fluxo › Meta semanal: o ritmo da semana. Compara a venda real de cada dia com a previsão feita no começo da semana
// e mostra o efeito no caixa: o débito cai no dia útil seguinte, o Pix na hora e o dinheiro conta no dia seguinte.
// Venda acima da previsão = mais caixa para guardar; abaixo = a semana precisa ser reajustada.
import { proximoDiaUtil, somarDias } from "./datas";
import type { Fechamento } from "./fluxo";
import { baseDeVenda, lojaFechada } from "./criaFluxoMotor";

export type DiaRitmo = {
  data: string; previsto: number; vendido: number | null; diferenca: number | null;
  /** Diferença de débito + Pix + dinheiro (o que entra no caixa) em relação à previsão. */
  efeitoCaixa: number | null;
  /** Diferença de crédito + vale (vira recebível, fica fora do caixa da semana). */
  efeitoCredito: number | null;
  /** Dia em que o débito do dia cai no banco. */
  debitoCai: string;
};
export type Ritmo = {
  dias: DiaRitmo[];
  previstoSemana: number;
  vendido: number;               // venda real dos dias já lançados
  previstoDosLancados: number;   // o que a previsão dizia para esses mesmos dias
  ritmo: number | null;          // vendido ÷ previsto dos dias lançados − 1
  efeitoNaSemana: number;        // quanto o caixa da semana mudou (cai até domingo)
  efeitoProxima: number;         // parte que só cai na semana seguinte
  lancados: number;
};

const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

export function ritmoDaSemana(fechamentos: Fechamento[], ini: string): Ritmo {
  const fim = somarDias(ini, 6);
  // Previsão congelada no começo da semana: média das 4 semanas anteriores e a divisão por forma de pagamento.
  const { media, parte } = baseDeVenda(fechamentos, somarDias(ini, -1));
  const parteCaixa = parte.debito + parte.pix + parte.dinheiro;
  const real = new Map(fechamentos.filter((f) => f.vendaSistema > 0).map((f) => [f.data, f]));
  const dias: DiaRitmo[] = [];
  let efeitoNaSemana = 0, efeitoProxima = 0;
  for (let i = 0; i < 7; i++) {
    const d = somarDias(ini, i);
    const previsto = lojaFechada(d) ? 0 : media[dow(d)];
    const f = real.get(d);
    const debitoCai = proximoDiaUtil(somarDias(d, 1));
    if (!f) { dias.push({ data: d, previsto, vendido: null, diferenca: null, efeitoCaixa: null, efeitoCredito: null, debitoCai }); continue; }
    const dDeb = f.debito - previsto * parte.debito, dPix = f.pix - previsto * parte.pix, dDin = f.dinheiro - previsto * parte.dinheiro;
    const efeitoCaixa = f.debito + f.pix + f.dinheiro - previsto * parteCaixa;
    const efeitoCredito = f.credito + f.alimentacao - previsto * parte.credito;
    efeitoNaSemana += dPix;
    if (debitoCai <= fim) efeitoNaSemana += dDeb; else efeitoProxima += dDeb;
    if (somarDias(d, 1) <= fim) efeitoNaSemana += dDin; else efeitoProxima += dDin;
    dias.push({ data: d, previsto, vendido: f.vendaSistema, diferenca: f.vendaSistema - previsto, efeitoCaixa, efeitoCredito, debitoCai });
  }
  const lanc = dias.filter((x) => x.vendido != null);
  const vendido = lanc.reduce((s, x) => s + x.vendido!, 0);
  const previstoDosLancados = lanc.reduce((s, x) => s + x.previsto, 0);
  return {
    dias, previstoSemana: dias.reduce((s, x) => s + x.previsto, 0), vendido, previstoDosLancados,
    ritmo: previstoDosLancados > 0 ? vendido / previstoDosLancados - 1 : null,
    efeitoNaSemana, efeitoProxima, lancados: lanc.length,
  };
}
