import "server-only";
// Planilhas DRE e Custos Fixos, lidas direto do Google com cópia de 5 minutos.
import { abasGuardado, lerFaixasGuardado } from "./google";
import { lerAbaCustosMes, lerBalanco, lerCustoPorFuncionario, lerCustosFixos, lerDre, type Balanco, type CustoFixo, type Dre, type Funcionario, type MesDeCustos } from "./lerDre";

const PLANILHAS: Record<string, { dre: string; custos: string }> = {
  "52.557.495/0001-58": { dre: "1DJ01u3v4YK_w0HzGbVu-KZ9zV9G3o0qNQVsO5D74tgk", custos: "1l1URnmPUyyUL5E7we63ohSeSnhMNPKR0aVRdU4_00rY" },
};

export type DadosDre = {
  dre: Dre; balanco: Balanco; meses: MesDeCustos[];
  fixos: { total: number | null; itens: CustoFixo[] };
  equipe: { pessoas: Funcionario[]; acimaDoSalario: number | null };
};

let guardado: { vale: number; cnpj: string; dados: DadosDre; lidoEm: string } | null = null;
export function esquecerDre() {
  guardado = null;
}

export async function dreDaLoja(cnpj: string | null): Promise<{ dados?: DadosDre; lidoEm?: string; erro?: string } | null> {
  const ids = cnpj ? PLANILHAS[cnpj] : undefined;
  if (!ids || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  if (guardado && guardado.cnpj === cnpj && guardado.vale > Date.now()) return { dados: guardado.dados, lidoEm: guardado.lidoEm };
  try {
    const abas = (await abasGuardado(ids.custos)).filter((a) => /^[A-Za-zç]{3}\/\d{2}$/.test(a));
    const q = (a: string) => "'" + a.replace(/'/g, "''") + "'";
    const [[dre], [bal, fixos, equipe, ...meses]] = await Promise.all([
      lerFaixasGuardado(ids.dre, ["'DRE 2026'!A1:AS120"], true),
      lerFaixasGuardado(ids.custos, ["'Balanço 2026'!A1:Z40", "'Custos fixos'!A1:H200", "'Custo por funcionário'!A1:P60", ...abas.map((a) => q(a) + "!A1:H120")], true),
    ]);
    const dados: DadosDre = {
      dre: lerDre(dre), balanco: lerBalanco(bal), fixos: lerCustosFixos(fixos), equipe: lerCustoPorFuncionario(equipe),
      meses: abas.map((a, i) => lerAbaCustosMes(a, meses[i])),
    };
    const lidoEm = new Date().toISOString();
    guardado = { vale: Date.now() + 5 * 60_000, cnpj: cnpj!, dados, lidoEm };
    return { dados, lidoEm };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "erro ao ler as planilhas" };
  }
}
