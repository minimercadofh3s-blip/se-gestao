import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_CHAVE } from "./config";
import { robo } from "../contextoRobo";
import { supabaseServico } from "./servico";

/** Conexão com o Supabase usada nas páginas montadas no servidor (um por pedido). */
export async function supabaseServidor(): ReturnType<typeof comSessao> {
  // Mensagem do WhatsApp (sem login): conexão de serviço, sempre filtrando a loja configurada
  if (robo.getStore()) return supabaseServico() as unknown as Awaited<ReturnType<typeof comSessao>>;
  return comSessao();
}

async function comSessao() {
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
