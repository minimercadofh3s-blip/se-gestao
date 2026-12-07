import "server-only";
// Conexão de serviço com o Supabase: usada SÓ pelo SE Gestão no WhatsApp (sem login no navegador).
// A chave secreta fica só nas variáveis de ambiente da Vercel (SUPABASE_SECRET_KEY). Toda consulta filtra a loja.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

export const chaveServico = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

let cliente: ReturnType<typeof createClient> | null = null;
export function supabaseServico() {
  const k = chaveServico();
  if (!k) throw new Error("Falta a chave de serviço do Supabase (SUPABASE_SECRET_KEY) na Vercel.");
  return (cliente ??= createClient(SUPABASE_URL, k, { auth: { persistSession: false, autoRefreshToken: false } }));
}
