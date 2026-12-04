import "server-only";
// Leitura dos dados da loja no Supabase. As regras de acesso do banco garantem
// que cada usuário só recebe dados das lojas de que é membro.
import { supabaseServidor } from "./supabase/servidor";
import { hojeISO, proximoDiaUtil, somarDias } from "./datas";

export type Loja = { id: string; nome: string; razao_social: string | null; cnpj: string | null; papel: string };

/** Loja do usuário logado (a primeira, por enquanto) ou null se o acesso ainda não foi liberado. */
export async function lojaAtual(): Promise<{ email: string; loja: Loja | null } | null> {
  const supabase = await supabaseServidor();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return null;
  const { data } = await supabase
    .from("membros_loja")
    .select("papel, lojas(id, nome, razao_social, cnpj)")
    .eq("usuario_id", claims.sub)
    .limit(1)
    .maybeSingle();
  const l = data?.lojas as unknown as Omit<Loja, "papel"> | null | undefined;
  return { email: String(claims.email ?? ""), loja: l ? { ...l, papel: data!.papel } : null };
}

export type Boleto = {
  id: string;
  vencimento: string;
  pagarEm: string;
  fornecedor: string;
  documento: string;
  valor: number;
  forma: string;
  pago: boolean;
  observacao: string;
  status: "Pago" | "Atrasado" | "Vence hoje" | "A vencer";
};

/** Boletos da loja com a data de pagamento (próximo dia útil) e o status calculados. */
export async function boletosDaLoja(lojaId: string, de: string, ate: string): Promise<Boleto[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("boletos")
    .select("id, vencimento, fornecedor, documento, valor, forma, pago, observacao")
    .eq("loja_id", lojaId)
    .gte("vencimento", somarDias(de, -3))
    .lte("vencimento", ate)
    .order("vencimento")
    .order("valor", { ascending: false });
  if (error) throw new Error("Não foi possível ler os boletos: " + error.message);
  const hoje = hojeISO();
  return (data ?? [])
    .map((b) => {
      const pagarEm = proximoDiaUtil(b.vencimento);
      const status: Boleto["status"] = b.pago ? "Pago" : pagarEm < hoje ? "Atrasado" : pagarEm === hoje ? "Vence hoje" : "A vencer";
      return {
        id: b.id, vencimento: b.vencimento, pagarEm, fornecedor: b.fornecedor, documento: b.documento ?? "",
        valor: Number(b.valor), forma: b.forma, pago: b.pago, observacao: b.observacao ?? "", status,
      };
    })
    .filter((b) => b.pagarEm >= de && b.pagarEm <= ate)
    .sort((a, b) => (a.pagarEm === b.pagarEm ? b.valor - a.valor : a.pagarEm < b.pagarEm ? -1 : 1));
}
