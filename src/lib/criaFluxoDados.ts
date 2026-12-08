import "server-only";
// Cria Fluxo: leitura dos parâmetros da loja no Supabase (tabela da etapa 16).
// Sem a tabela, devolve os parâmetros padrão e `falta: true` para a tela explicar como criar.
import { supabaseServidor } from "./supabase/servidor";
import { CONFIG_PADRAO, type ConfigFluxo } from "./criaFluxo";
import { boletosDaLoja, fechamentosDaLoja, saldoAtual, type Loja } from "./dados";
import { somarDias } from "./datas";
import { comprasDoRoteiro, fluxoDeCaixa, pagamentosDaFolha, type DiaCaixa } from "./criaFluxoMotor";
import { conciliacoesDaLoja } from "./planilhas/conciliacao";
import { dreDaLoja } from "./planilhas/dre";
import { roteirosDaLoja } from "./planilhas/teto";
import { outrasDaConciliacao } from "./outrasSaidas";

const semTabela = (msg: string) => /cria_fluxo_config|does not exist|schema cache/i.test(msg);

export async function configDaLoja(lojaId: string): Promise<{ cfg: ConfigFluxo; salvo: boolean; falta: boolean; erro?: string }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("cria_fluxo_config")
    .select("abertura, saldo_banco, caixa_fisico, pct_meta, prolabore_semana, reserva_min, reserva_seg")
    .eq("loja_id", lojaId)
    .maybeSingle();
  if (error) return { cfg: CONFIG_PADRAO, salvo: false, falta: semTabela(error.message), erro: error.message };
  if (!data) return { cfg: CONFIG_PADRAO, salvo: false, falta: false };
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    salvo: true, falta: false,
    cfg: {
      abertura: data.abertura ?? null, saldoBanco: n(data.saldo_banco), caixaFisico: n(data.caixa_fisico),
      pctMeta: Number(data.pct_meta), prolaboreSemana: Number(data.prolabore_semana),
      reservaMin: Number(data.reserva_min), reservaSeg: Number(data.reserva_seg),
    },
  };
}

// ── Fluxo de caixa diário do Cria Fluxo (débito + Pix + dinheiro; crédito antecipável à parte) ──

export type FluxoLoja = {
  dias: DiaCaixa[]; saldoBanco: number; saldoEm: string; especie: number;
  despesasDia: number; outrasDia: number; baseOutras: string; folhaMes: number; decimo: number; temRoteiro: boolean;
};

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

export async function fluxoDaLoja(loja: Loja, cfg: ConfigFluxo, hoje: string, ate: string): Promise<FluxoLoja | null> {
  const saldo = await saldoAtual(loja.id);
  if (!saldo) return null;
  const desde = cfg.abertura && cfg.abertura < saldo.data ? cfg.abertura : saldo.data;
  const [fech, boletos, conc, rot, dre] = await Promise.all([
    seguro(fechamentosDaLoja(loja.id, somarDias(desde, -45), hoje), []),
    seguro(boletosDaLoja(loja.id, somarDias(desde, 1), ate), []),
    seguro(conciliacoesDaLoja(loja.cnpj), null),
    seguro(roteirosDaLoja(loja.cnpj, hoje), null),
    seguro(dreDaLoja(loja.cnpj), null),
  ]);

  // Espécie: caixa físico da abertura + dinheiro dos fechamentos − sangria − títulos pagos em dinheiro, até a data do saldo.
  let especie = cfg.caixaFisico ?? 0;
  if (cfg.abertura && cfg.abertura < saldo.data) {
    for (let d = somarDias(cfg.abertura, 1); d <= saldo.data; d = somarDias(d, 1)) {
      const f = fech.find((x) => x.data === d);
      const din = boletos.filter((b) => b.pagarEm === d && /^(dinheiro|sangria)/i.test(b.forma)).reduce((s, b) => s + b.valor, 0);
      especie += (f?.dinheiro ?? 0) - (f?.sangria ?? 0) - din;
    }
  }

  // Folha (dias 15 e 30) e 13º (dia 20), a partir da planilha de custo por funcionário.
  const pessoas = dre?.dados?.equipe.pessoas ?? [];
  const folhaMes = pessoas.reduce((s, x) => s + x.salario + x.horasExtras + x.cesta + x.vr, 0);
  const decimo = pessoas.filter((x) => x.res13 > 0).reduce((s, x) => s + x.salario / 2, 0);
  const { outras, baseOutras } = outrasDaConciliacao(conc);
  const despesasDia = Math.max(0, outras - folhaMes / 22); // a média conciliada já inclui a folha

  const extras = [
    ...pagamentosDaFolha({ de: somarDias(saldo.data, 1), ate, folhaMes, decimo }),
    ...(rot ? comprasDoRoteiro(rot.roteiros, hoje).filter((x) => x.data > saldo.data && x.data <= ate) : []),
  ];
  const dias = fluxoDeCaixa({
    saldoBanco: saldo.saldo, saldoEm: saldo.data, especie, hoje, ate, fechamentos: fech,
    // Pago em dinheiro sai da gaveta no dia, mesmo já marcado como pago (o saldo do banco não sabe dele).
    titulos: boletos.filter((b) => b.pagarEm > saldo.data && (!b.pago || /^(dinheiro|sangria)/i.test(b.forma))).map((b) => ({ pagarEm: b.pagarEm, valor: b.valor, forma: b.forma, fornecedor: b.fornecedor, pago: b.pago })),
    extras, despesasPorDiaUtil: 0, // só o que é pagamento efetivo: sem média de despesas
  });
  return { dias, saldoBanco: saldo.saldo, saldoEm: saldo.data, especie, despesasDia, outrasDia: outras, baseOutras, folhaMes, decimo, temRoteiro: !!rot };
}
