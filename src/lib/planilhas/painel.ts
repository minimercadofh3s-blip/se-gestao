import "server-only";
// Planilha "Relatórios e Painel", lida direto do Google com cópia de 5 minutos.
import { lerFaixasGuardado } from "./google";
import { lerAbc, lerAlertas, lerEstoqueParado, lerMargemDiaria, lerVendasHora, type Painel } from "./lerPainel";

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
  if (guardado && guardado.cnpj === cnpj && guardado.vale > Date.now()) return { dados: guardado.dados, lidoEm: guardado.lidoEm };
  try {
    const [m, a, abc, parado, hora] = await lerFaixasGuardado(id, ["'Margem Diária'!A1:J1000", "'Alertas de Margem'!A1:I5000", "'Curva ABC'!A1:L1000", "'Estoque Parado (3 meses)'!A1:N2000", "'Vendas por Hora'!A1:Q1000"]);
    const dados: Painel = { porHora: lerVendasHora(hora ?? []), margem: lerMargemDiaria(m), alertas: lerAlertas(a), ...lerAbc(abc), parado: lerEstoqueParado(parado) };
    const lidoEm = new Date().toISOString();
    guardado = { vale: Date.now() + 5 * 60_000, cnpj: cnpj!, dados, lidoEm };
    return { dados, lidoEm };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "erro ao ler a planilha" };
  }
}
