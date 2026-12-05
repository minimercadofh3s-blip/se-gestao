// Busca as NF-e novas na Receita. Chamado sozinho quando alguém usa o sistema (no máximo 1 vez por hora) e pelo botão.
// Roda em São Paulo (gru1): os serviços da Receita podem recusar acesso de fora do Brasil.
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { lojaAtual } from "@/lib/dados";
import { buscarNotasSefaz } from "@/lib/sefaz/distribuicao";

export const preferredRegion = "gru1";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return NextResponse.json({ ok: false, texto: "Faça login novamente.", novas: 0 }, { status: 401 });
  const r = await buscarNotasSefaz(sessao.loja.id, sessao.loja.cnpj);
  if (r.novas) { revalidatePath("/compras/notas"); revalidatePath("/"); }
  return NextResponse.json(r);
}
