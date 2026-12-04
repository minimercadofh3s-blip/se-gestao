"use client";
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_CHAVE } from "./config";

/** Conexão com o Supabase usada nas telas que rodam no navegador (login). */
export const supabaseNavegador = () => createBrowserClient(SUPABASE_URL, SUPABASE_CHAVE);
