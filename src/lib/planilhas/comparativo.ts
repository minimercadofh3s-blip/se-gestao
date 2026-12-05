import "server-only";
// Planilha "Vendas – Comparativo", lida direto do Google com cópia de 5 minutos.
import { lerFaixasGuardado } from "./google";
import { lerBase, lerDiario, lerMensal, type Comparativo } from "./lerComparativo";

/** Planilha de comparativo de vendas por loja (CNPJ). */
const PLANILHA_COMPARATIVO: Record<string, string> = {
  "52.557.495/0001-58": "1An4-FubekQnzJKYcB5K3CvM-0r29raM2Sk4-8DgudVc",
};

let guardado: { vale: number; cnpj: string; dados: Comparativo; lidoEm: string } | null = null;

export function esquecerComparativo() {
  guardado = null;
}

export async function comparativoDaLoja(cnpj: string | null): Promise<{ dados?: Comparativo; lidoEm?: string; erro?: string } | null> {
  const id = cnpj ? PLANILHA_COMPARATIVO[cnpj] : undefined;
  if (!id || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  if (guardado && guardado.cnpj === cnpj && guardado.vale > Date.now()) return { dados: guardado.dados, lidoEm: guardado.lidoEm };
  try {
    const [diario, mensal, base] = await lerFaixasGuardado(id, ["'Diário'!A1:Q40", "Mensal!A1:H60", "'Base de Dados'!A1:H2000"]);
    const dados: Comparativo = { ...lerDiario(diario), ...lerMensal(mensal), base: lerBase(base) };
    const lidoEm = new Date().toISOString();
    guardado = { vale: Date.now() + 5 * 60_000, cnpj: cnpj!, dados, lidoEm };
    return { dados, lidoEm };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "erro ao ler a planilha" };
  }
}
