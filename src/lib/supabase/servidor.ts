import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_CHAVE } from "./config";

/** Conexão com o Supabase usada nas páginas montadas no servidor (um por pedido). */
export async function supabaseServidor() {
  const loja = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_CHAVE, {
    cookies: {
      getAll: () => loja.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => loja.set(name, value, options));
        } catch {
          // Página só de leitura: o proxy já renova a sessão.
        }
      },
    },
  });
}
