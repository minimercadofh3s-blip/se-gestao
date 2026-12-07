// Endereço que a Meta chama quando chega mensagem no número do SE Gestão (webhook do WhatsApp oficial).
// GET: a Meta confere o endereço (WHATSAPP_VERIFY_TOKEN). POST: mensagens, sempre com a assinatura da Meta
// conferida (WHATSAPP_APP_SECRET). Responde na hora e trata a mensagem logo depois.
import { createHmac, timingSafeEqual } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { whatsappLigado } from "@/lib/whatsapp/api";
import { processar, type Recebida } from "@/lib/whatsapp/robo";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token) return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  return new Response("Não autorizado.", { status: 403 });
}

type Corpo = { entry?: { changes?: { value?: { messages?: { from: string; type: string; text?: { body: string }; interactive?: { button_reply?: { id: string } } }[] } }[] }[] };

export async function POST(req: NextRequest) {
  if (!whatsappLigado()) return new Response("SE Gestão no WhatsApp não configurado.", { status: 503 });
  const bruto = await req.text();
  // Só aceita o que veio mesmo da Meta
  const veio = req.headers.get("x-hub-signature-256") ?? "";
  const esperado = "sha256=" + createHmac("sha256", process.env.WHATSAPP_APP_SECRET!).update(bruto).digest("hex");
  if (veio.length !== esperado.length || !timingSafeEqual(Buffer.from(veio), Buffer.from(esperado))) return new Response("Assinatura inválida.", { status: 401 });

  let corpo: Corpo;
  try { corpo = JSON.parse(bruto); } catch { return new Response("ok"); }
  const recebidas: Recebida[] = [];
  for (const e of corpo.entry ?? []) for (const c of e.changes ?? []) for (const m of c.value?.messages ?? []) {
    if (m.type === "text" && m.text?.body) recebidas.push({ de: m.from, texto: m.text.body });
    else if (m.type === "interactive" && m.interactive?.button_reply?.id) recebidas.push({ de: m.from, botao: m.interactive.button_reply.id });
    else recebidas.push({ de: m.from, outro: m.type });
  }
  if (recebidas.length) after(async () => { for (const r of recebidas) await processar(r); });
  return new Response("ok");
}
