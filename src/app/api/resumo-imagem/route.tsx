// Imagem do resumo do dia (estilo dashboard) para mandar no WhatsApp. Só para quem está logado; nada fica guardado.
import type { NextRequest } from "next/server";
import { lojaAtual } from "@/lib/dados";
import { decodificar } from "@/lib/resumoFoto";
import { desenharResumo } from "@/lib/desenharResumo";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return new Response("Faça login.", { status: 401 });
  const r = decodificar(req.nextUrl.searchParams.get("d") ?? "");
  if (!r) return new Response("Resumo inválido.", { status: 400 });
  return desenharResumo(r);
}
