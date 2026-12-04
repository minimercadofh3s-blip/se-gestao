// Endereço e chave pública do projeto no Supabase.
// Ficam no arquivo .env.local (só no seu computador) e, no futuro, nas configurações da Vercel.
// A chave pública pode ir para o navegador: quem protege os dados são as regras de acesso por loja.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_CHAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const supabaseConfigurado = Boolean(SUPABASE_URL && SUPABASE_CHAVE);
