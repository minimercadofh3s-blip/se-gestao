import "server-only";
// Folhas já lançadas (tabela folha_mes) e 13º pago (tabela decimo_terceiro), para histórico, 13º e prazos.
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { ValoresFolha } from "@/lib/holerite";
import type { Pago13 } from "@/lib/trabalhista";

export type LinhaFolha = { mes: string; nome: string; v: ValoresFolha };

export const deLinha = (r: Record<string, unknown>): ValoresFolha => ({
  salario: Number(r.salario), horasExtras: Number(r.horas_extras), domingos: Number(r.domingos), beneficio: Number(r.beneficio),
  outrosProventos: Number(r.outros_proventos), inss: Number(r.inss), irrf: Number(r.irrf), faltas: Number(r.faltas ?? 0),
  descontoMercado: Number(r.desconto_mercado ?? 0), outrosDescontos: Number(r.outros_descontos), liquido: Number(r.liquido), fgts: Number(r.fgts),
});

/** Folhas lançadas desde o mês `desde` (aaaa-mm). */
export async function folhasDesde(desde: string): Promise<{ linhas: LinhaFolha[]; erro: boolean }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("folha_mes").select("*").gte("mes", desde + "-01").order("mes");
  return { linhas: (data ?? []).map((r) => ({ mes: String(r.mes).slice(0, 7), nome: String(r.nome), v: deLinha(r) })), erro: !!error };
}

/** Média mensal de horas extras + domingos de cada pessoa (meses lançados). */
export function mediaExtras(linhas: LinhaFolha[]): Map<string, { media: number; meses: number }> {
  const m = new Map<string, { soma: number; meses: number }>();
  for (const l of linhas) {
    const x = m.get(l.nome) ?? { soma: 0, meses: 0 };
    x.soma += l.v.horasExtras + l.v.domingos; x.meses++;
    m.set(l.nome, x);
  }
  return new Map([...m].map(([k, x]) => [k, { media: x.soma / x.meses, meses: x.meses }]));
}

/** O que já foi pago de 13º no ano. `erro` = falta a etapa 10 no Supabase. */
export async function pagos13(ano: number): Promise<{ pagos: Map<string, Pago13>; erro: boolean }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("decimo_terceiro").select("nome, primeira, primeira_paga_em, segunda_paga_em").eq("ano", ano);
  return {
    pagos: new Map((data ?? []).map((r) => [String(r.nome), { primeira: Number(r.primeira), primeiraPagaEm: (r.primeira_paga_em as string | null) ?? null, segundaPagaEm: (r.segunda_paga_em as string | null) ?? null }])),
    erro: !!error,
  };
}
