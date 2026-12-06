// Assist FH: responde as perguntas prontas com os dados reais da loja. Sem IA e sem custo.
import { NextResponse, type NextRequest } from "next/server";
import { boletosDaLoja, lojaAtual, saldoAtual } from "@/lib/dados";
import { hojeISO, somarDias } from "@/lib/datas";
import { PERGUNTAS, responder, type IdPergunta } from "@/lib/respostas";
import { comoFechouOCaixa, ondeEscapou, oQueComprarHoje, quantoGuardar } from "@/lib/assistMais";

export async function POST(request: NextRequest) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return NextResponse.json({ resposta: "Sua sessão expirou. Recarregue a página e entre de novo." }, { status: 401 });
  const corpo = (await request.json().catch(() => null)) as { id?: string } | null;
  const id = PERGUNTAS.find((p) => p.id === corpo?.id)?.id as IdPergunta | undefined;
  if (!id) return NextResponse.json({ resposta: "Escolha uma das perguntas." }, { status: 400 });

  const hoje = hojeISO();
  const loja = sessao.loja;
  const mais = { comprar: oQueComprarHoje, guardar: quantoGuardar, dcc: comoFechouOCaixa, escapou: ondeEscapou } as const;
  if (id in mais) {
    try {
      return NextResponse.json({ resposta: await mais[id as keyof typeof mais](loja, hoje) });
    } catch {
      return NextResponse.json({ resposta: "Não consegui ler os dados agora. Tente de novo em um minuto." });
    }
  }
  const [boletos, saldo] = await Promise.all([
    boletosDaLoja(sessao.loja.id, somarDias(hoje, -90), somarDias(hoje, 45)),
    saldoAtual(sessao.loja.id),
  ]);
  return NextResponse.json({ resposta: responder(id, boletos, saldo, hoje) });
}
