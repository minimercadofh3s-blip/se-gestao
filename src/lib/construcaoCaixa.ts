// Painel › Construção do caixa: quanto caixa a loja construiu desde a abertura do Cria Fluxo, em números.
// Construído no dia = o que o saldo do Itaú mudou no dia (pelo extrato) + o que mudou no dinheiro da loja
// (dinheiro das vendas − sangria − compras pagas em dinheiro). Planejado no dia = venda prevista do dia × meta de geração (%).
// Função pura: recebe tudo pronto.
import { somarDias } from "./datas";
import { previsaoDoDia, type Fechamento } from "./fluxo";
import type { SemanaPlano } from "./criaFluxo";

export type DiaConstrucao = {
  data: string;
  venda: number | null; vendaPlan: number;
  /** null = ainda sem extrato ou sem fechamento do dia. */
  caixa: number | null; caixaPlan: number;
  /** O que o saldo do Itaú mudou e o que ficou de dinheiro na loja (as duas partes do caixa). */
  banco: number | null; especie: number | null;
  parcial: boolean;
};
export type Construcao = {
  abertura: string; ini: string; fim: string;
  meta: number; vendaSemana: number; planejado: number; construido: number; diferenca: number; vaiFechar: number;
  dias: DiaConstrucao[]; faltam: number; diasQueFaltam: number;
  mes: { meta: number; construido: number; planejado: number };
  /** Boletos em aberto que ainda vencem nesta semana (preenchido pelo Painel). */
  aPagarSemana?: number;
  /** As partes do construído na semana e o último dia que entrou na conta. */
  doBanco: number; daLoja: number; ate: string | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function construcaoDoCaixa(p: {
  hoje: string; abertura: string; pctMeta: number; semanas: SemanaPlano[];
  saldos: { data: string; saldo: number }[];
  fechamentos: Fechamento[];
  pagosEmDinheiro: { data: string; valor: number }[];
  /** Último dia que o extrato cobre por inteiro (o dia do último extrato pode ser parcial). */
  extratoParcialEm?: string;
}): Construcao | null {
  const sem = p.semanas.find((s) => s.ini <= p.hoje && p.hoje <= s.fim) ?? p.semanas.find((s) => s.ini > p.hoje);
  if (!sem) return null;
  const saldo = new Map(p.saldos.map((s) => [s.data, s.saldo]));
  const fech = new Map(p.fechamentos.map((f) => [f.data, f]));
  const dinheiroPago = (d: string) => p.pagosEmDinheiro.filter((x) => x.data === d).reduce((s, x) => s + x.valor, 0);

  const dia = (d: string): DiaConstrucao => {
    const f = fech.get(d);
    const vendaPlan = r2(previsaoDoDia(p.fechamentos, d));
    const antes = saldo.get(somarDias(d, -1)), agora = saldo.get(d);
    const banco = antes != null && agora != null ? agora - antes : null;
    const especie = f ? f.dinheiro - f.sangria - dinheiroPago(d) : null;
    return {
      data: d, venda: f?.vendaSistema ? f.vendaSistema : null, vendaPlan,
      caixa: banco == null ? null : r2(banco + (especie ?? 0)), caixaPlan: r2(vendaPlan * p.pctMeta),
      banco: banco == null ? null : r2(banco), especie: banco == null || especie == null ? null : r2(especie),
      parcial: d === p.hoje || d === p.extratoParcialEm || (banco != null && !f),
    };
  };

  const dias: DiaConstrucao[] = [];
  for (let d = sem.ini; d <= sem.fim && d <= p.hoje; d = somarDias(d, 1)) dias.push(dia(d));
  const feitos = dias.filter((d) => d.caixa != null);
  const construido = r2(feitos.reduce((s, d) => s + d.caixa!, 0));
  const planejado = r2(feitos.reduce((s, d) => s + d.caixaPlan, 0));
  const diferenca = r2(construido - planejado);
  const diasQueFaltam = Math.round((Date.parse(sem.fim) - Date.parse(feitos.at(-1)?.data ?? somarDias(sem.ini, -1))) / 864e5);

  // Mês: desde a abertura até o último dia com extrato.
  const mesDias: DiaConstrucao[] = [];
  for (let d = somarDias(p.abertura, 1); d <= p.hoje; d = somarDias(d, 1)) if (d.slice(0, 7) === p.hoje.slice(0, 7)) mesDias.push(dia(d));
  const mf = mesDias.filter((d) => d.caixa != null);
  return {
    abertura: p.abertura, ini: sem.ini, fim: sem.fim,
    meta: sem.meta, vendaSemana: r2(sem.venda), planejado, construido, diferenca, vaiFechar: r2(sem.meta + diferenca),
    doBanco: r2(feitos.reduce((s, d) => s + (d.banco ?? 0), 0)), daLoja: r2(feitos.reduce((s, d) => s + (d.especie ?? 0), 0)), ate: feitos.at(-1)?.data ?? null,
    dias, faltam: r2(Math.max(0, sem.meta - construido)), diasQueFaltam,
    mes: { meta: r2(p.semanas.reduce((s, w) => s + w.meta, 0)), construido: r2(mf.reduce((s, d) => s + d.caixa!, 0)), planejado: r2(mf.reduce((s, d) => s + d.caixaPlan, 0)) },
  };
}
