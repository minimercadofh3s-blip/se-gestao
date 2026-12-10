import "server-only";
// Planilha "Relatórios e Painel": margem, alertas, curva ABC e estoque parado com cópia de 5 minutos;
// a "Vendas por Hora" é lida sempre na hora (a rotina da loja grava de hora em hora e o painel tem que mostrar o que acabou de chegar).
import { escreverGoogle, lerFaixas, lerFaixasGuardado } from "./google";
import { lerAbc, lerAlertas, lerEstoqueParado, lerItensNegativos, lerMargemDiaria, lerVendasHora, type Painel } from "./lerPainel";

/** Planilha de relatórios por loja (CNPJ). */
const PLANILHA_PAINEL: Record<string, string> = {
  "52.557.495/0001-58": "1pV7NouF_2gcgacbknt7y4xaNBXI3oRQjVMCyKXSHV8c",
};

let guardado: { vale: number; cnpj: string; dados: Painel; lidoEm: string } | null = null;

export function esquecerPainel() {
  guardado = null;
}

export async function painelDaLoja(cnpj: string | null): Promise<{ dados?: Painel; lidoEm?: string; erro?: string } | null> {
  const id = cnpj ? PLANILHA_PAINEL[cnpj] : undefined;
  if (!id || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  try {
    const horaP = lerFaixas(id, ["'Vendas por Hora'!A1:Q1000"]).then(([h]) => lerVendasHora(h ?? []));
    horaP.catch(() => {}); // o erro (se houver) aparece no await lá embaixo
    let base = guardado && guardado.cnpj === cnpj && guardado.vale > Date.now() ? guardado : null;
    if (!base) {
      const [m, a, abc, parado] = await lerFaixasGuardado(id, ["'Margem Diária'!A1:J1000", "'Alertas de Margem'!A1:I5000", "'Curva ABC'!A1:L1000", "'Estoque Parado (3 meses)'!A1:N2000"]);
      base = { vale: Date.now() + 5 * 60_000, cnpj: cnpj!, dados: { porHora: { inicio: 6, dias: [] }, margem: lerMargemDiaria(m), alertas: lerAlertas(a), ...lerAbc(abc), parado: lerEstoqueParado(parado) }, lidoEm: new Date().toISOString() };
      guardado = base;
    }
    const porHora = await horaP;
    return { dados: { ...base.dados, porHora }, lidoEm: new Date().toISOString() };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "erro ao ler a planilha" };
  }
}

/** Aba "Itens Negativos" (a skill de itens negativos grava): lida sempre na hora. Sem a aba: erro com aviso. */
export async function itensNegativosDaLoja(cnpj: string | null): Promise<{ dados?: ReturnType<typeof lerItensNegativos>; lidoEm?: string; erro?: string } | null> {
  const id = cnpj ? PLANILHA_PAINEL[cnpj] : undefined;
  if (!id || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  try {
    const [l] = await lerFaixas(id, ["'Itens Negativos'!A1:L5000"]);
    return { dados: lerItensNegativos(l ?? []), lidoEm: new Date().toISOString() };
  } catch (e) {
    const m = e instanceof Error ? e.message : "erro ao ler a planilha";
    return { erro: /Unable to parse range|Itens Negativos/i.test(m) ? "A aba Itens Negativos ainda não existe: rode a skill de itens negativos." : m };
  }
}

/** Grava a contagem de um item na aba "Itens Negativos" (colunas J e K). A skill depois ajusta no retaguarda. */
export async function gravarContagemNegativo(cnpj: string | null, idProduto: string, qtd: number, dia: string): Promise<void> {
  const id = cnpj ? PLANILHA_PAINEL[cnpj] : undefined;
  if (!id) throw new Error("planilha da loja não encontrada");
  const [col] = await lerFaixas(id, ["'Itens Negativos'!A1:A5000"]);
  const k = (col ?? []).findIndex((l) => String(l?.[0] ?? "").replace(/\./g, "").trim() === idProduto);
  if (k < 0) throw new Error("produto não está na lista");
  const linha = k + 1;
  await escreverGoogle(`${id}/values:batchUpdate`, { valueInputOption: "RAW", data: [{ range: `'Itens Negativos'!J${linha}:K${linha}`, values: [[`Contado ${dia.slice(8, 10)}/${dia.slice(5, 7)} – falta ajustar`, qtd]] }] });
}
