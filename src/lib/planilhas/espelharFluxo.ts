import "server-only";
// Espelho do fechamento na planilha Fluxo de Caixa (enquanto a loja ainda usa a planilha):
// escreve os valores do dia na linha da data, com o comentário de cada célula (nota), como o Claude fazia.
// Só escreve nas colunas de valor (dinheiro, débito, crédito, alimentação, convênio, Pix, venda, sangria e,
// se houver, conta variável). As colunas com fórmula (total conferido e diferença) só recebem a nota.
// Nunca cria nem apaga abas ou linhas.
import { abasComId, escreverGoogle, lerFaixas, notasDasFaixas, type Celula } from "./google";
import { hashDia, lerAbaFluxo, mesDaAba, type CampoFluxo } from "./lerFluxo";

export type CampoNota = "dinheiro" | "debito" | "credito" | "alimentacao" | "convenio" | "pix" | "venda_sistema" | "sangria" | "conta_variavel" | "diferenca";

const TITULOS: Record<CampoNota, string[]> = {
  dinheiro: ["DINHEIRO"], debito: ["DEBITO"], credito: ["CREDITO"], alimentacao: ["ALIMENTACAO"], convenio: ["CONVENIO"],
  pix: ["PIX"], venda_sistema: ["VENDA DO SISTEMA"], sangria: ["SANGRIA"], conta_variavel: ["CONTA VARIAVEL"], diferenca: ["DIFERENCA"],
};
const normal = (s: Celula) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

export type ResultadoEspelho = { ok: boolean; msg: string; planilha?: { valores: Record<CampoFluxo, number>; hash: string } };

export async function espelharFechamento(
  planilhaId: string, data: string, valores: Partial<Record<CampoNota, number>>, notas: Partial<Record<CampoNota, string>>,
): Promise<ResultadoEspelho> {
  const mes = data.slice(0, 7);
  const aba = (await abasComId(planilhaId)).find((a) => mesDaAba(a.titulo) === mes);
  if (!aba) return { ok: false, msg: `a planilha não tem a aba do mês (Fluxo ${data.slice(5, 7)}/${data.slice(2, 4)})` };
  const faixa = `'${aba.titulo.replace(/'/g, "''")}'!A1:Z45`;
  const [linhas] = await lerFaixas(planilhaId, [faixa]);
  const cab = (linhas[0] ?? []).map(normal);
  const colData = cab.findIndex((t) => t === "DATA");
  const ddmm = data.slice(8, 10) + "/" + data.slice(5, 7);
  const linha = linhas.findIndex((l, i) => i > 0 && colData >= 0 && (() => {
    const m = /^(\d{1,2})\/(\d{1,2})/.exec(String(l[colData] ?? "").trim());
    return !!m && m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") === ddmm;
  })());
  if (linha < 0) return { ok: false, msg: `não achei o dia ${ddmm} na aba ${aba.titulo}` };

  const pedidos: unknown[] = [];
  for (const campo of Object.keys(TITULOS) as CampoNota[]) {
    const col = cab.findIndex((t) => TITULOS[campo].some((x) => t === x || (campo === "diferenca" && t.startsWith(x))));
    if (col < 0) continue;
    const v = valores[campo];
    const nota = notas[campo];
    const escreveValor = campo !== "diferenca" && v !== undefined && (campo !== "conta_variavel" || v > 0);
    if (!escreveValor && !nota) continue;
    pedidos.push({
      updateCells: {
        range: { sheetId: aba.sheetId, startRowIndex: linha, endRowIndex: linha + 1, startColumnIndex: col, endColumnIndex: col + 1 },
        rows: [{ values: [{ ...(escreveValor ? { userEnteredValue: { numberValue: Math.round(v! * 100) / 100 } } : {}), ...(nota ? { note: nota } : {}) }] }],
        fields: [escreveValor ? "userEnteredValue" : "", nota ? "note" : ""].filter(Boolean).join(","),
      },
    });
  }
  if (!pedidos.length) return { ok: true, msg: "" };
  await escreverGoogle(planilhaId + ":batchUpdate", { requests: pedidos });

  // Lê de novo para o site ficar igual à planilha (e a leitura automática não sobrescrever nada).
  const [[depois], notasAba] = await Promise.all([lerFaixas(planilhaId, [faixa]), notasDasFaixas(planilhaId, [faixa]).catch(() => new Map<string, string[][]>())]);
  const dia = lerAbaFluxo(mes, depois, notasAba.get(aba.titulo)).dias.find((d) => d.data === data);
  return { ok: true, msg: `planilha ${aba.titulo} atualizada`, planilha: dia ? { valores: dia.valores, hash: hashDia(dia) } : undefined };
}

/** Fechamento lançado no dia errado: apaga da linha do dia os valores das vendas e os comentários
 *  (as colunas com fórmula só perdem o comentário). Não mexe em compras, custo fixo nem previsão. */
export async function limparFechamentoNaPlanilha(planilhaId: string, data: string): Promise<ResultadoEspelho> {
  const mes = data.slice(0, 7);
  const aba = (await abasComId(planilhaId)).find((a) => mesDaAba(a.titulo) === mes);
  if (!aba) return { ok: false, msg: `a planilha não tem a aba do mês (Fluxo ${data.slice(5, 7)}/${data.slice(2, 4)})` };
  const faixa = `'${aba.titulo.replace(/'/g, "''")}'!A1:Z45`;
  const [linhas] = await lerFaixas(planilhaId, [faixa]);
  const cab = (linhas[0] ?? []).map(normal);
  const colData = cab.findIndex((t) => t === "DATA");
  const ddmm = data.slice(8, 10) + "/" + data.slice(5, 7);
  const linha = linhas.findIndex((l, i) => i > 0 && colData >= 0 && (() => {
    const m = /^(\d{1,2})\/(\d{1,2})/.exec(String(l[colData] ?? "").trim());
    return !!m && m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0") === ddmm;
  })());
  if (linha < 0) return { ok: false, msg: `não achei o dia ${ddmm} na aba ${aba.titulo}` };
  const pedidos: unknown[] = [];
  for (const campo of Object.keys(TITULOS) as CampoNota[]) {
    const col = cab.findIndex((t) => TITULOS[campo].some((x) => t === x || (campo === "diferenca" && t.startsWith(x))));
    if (col < 0) continue;
    pedidos.push({ updateCells: {
      range: { sheetId: aba.sheetId, startRowIndex: linha, endRowIndex: linha + 1, startColumnIndex: col, endColumnIndex: col + 1 },
      rows: [{ values: [{}] }], fields: campo === "diferenca" ? "note" : "userEnteredValue,note",
    } });
  }
  if (pedidos.length) await escreverGoogle(planilhaId + ":batchUpdate", { requests: pedidos });
  return { ok: true, msg: `dia ${ddmm} limpo na aba ${aba.titulo}` };
}
