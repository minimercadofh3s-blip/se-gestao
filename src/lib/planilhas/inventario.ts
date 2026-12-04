import "server-only";
// Planilha "Inventário Rotativo" (uma por mês), lida direto do Google com cópia de 5 minutos.
import { lerFaixas } from "./google";
import { lerComoContar, lerContagem, lerCronograma, type Inventario } from "./lerInventario";

/** Inventário rotativo da loja (CNPJ). Mês novo: trocar o ID aqui. */
const PLANILHA_INVENTARIO: Record<string, { titulo: string; id: string }> = {
  "52.557.495/0001-58": { titulo: "Inventário Rotativo – Dez/2026", id: "1JVe1BIbkNbu0x_A7boe2PTVRQ64HTqc8CeCpEv8-2qc" },
};

let guardado: { vale: number; cnpj: string; dados: Inventario; lidoEm: string } | null = null;
export function esquecerInventario() {
  guardado = null;
}

export async function inventarioDaLoja(cnpj: string | null): Promise<{ dados?: Inventario; lidoEm?: string; erro?: string } | null> {
  const p = cnpj ? PLANILHA_INVENTARIO[cnpj] : undefined;
  if (!p || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  if (guardado && guardado.cnpj === cnpj && guardado.vale > Date.now()) return { dados: guardado.dados, lidoEm: guardado.lidoEm };
  try {
    const [cron, cont, como] = await lerFaixas(p.id, ["Cronograma!A1:H200", "Contagem!A1:K5000", "'Como contar'!A1:B60"]);
    const dados: Inventario = { titulo: p.titulo, setores: lerCronograma(cron), itens: lerContagem(cont), regras: lerComoContar(como) };
    const lidoEm = new Date().toISOString();
    guardado = { vale: Date.now() + 5 * 60_000, cnpj: cnpj!, dados, lidoEm };
    return { dados, lidoEm };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "erro ao ler a planilha" };
  }
}
