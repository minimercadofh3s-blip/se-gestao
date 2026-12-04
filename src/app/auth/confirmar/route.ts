import { NextResponse, type NextRequest } from "next/server";
import { supabaseServidor } from "@/lib/supabase/servidor";

// O link do e-mail (confirmação de conta ou senha nova) chega aqui. Troca o código pela sessão e entra no sistema.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  // Para onde ir depois. Só aceita páginas conhecidas do próprio site.
  const proximo = request.nextUrl.searchParams.get("proximo") === "/nova-senha" ? "/nova-senha" : "/";
  if (code) {
    const supabase = await supabaseServidor();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(proximo, request.url));
  }
  return NextResponse.redirect(new URL("/entrar?erro=link", request.url));
}
