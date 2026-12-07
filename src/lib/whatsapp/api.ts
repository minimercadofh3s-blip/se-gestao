import "server-only";
// Envio de mensagens pelo WhatsApp oficial da Meta (API de nuvem).
// Variáveis na Vercel: WHATSAPP_TOKEN (chave de acesso) e WHATSAPP_PHONE_NUMBER_ID (o número do SE Gestão).
const VERSAO = () => process.env.WHATSAPP_API_VERSAO || "v23.0";
const base = () => `https://graph.facebook.com/${VERSAO()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}`;
const auth = () => ({ Authorization: "Bearer " + process.env.WHATSAPP_TOKEN });

export const whatsappLigado = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);

async function postar(corpo: object) {
  try {
    const r = await fetch(base() + "/messages", { method: "POST", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", ...corpo }), cache: "no-store" });
    if (!r.ok) console.error("WhatsApp não aceitou a mensagem:", r.status, (await r.text()).slice(0, 300));
  } catch (e) {
    console.error("Não consegui falar com o WhatsApp:", e);
  }
}

export const enviarTexto = (para: string, texto: string) => postar({ to: para, type: "text", text: { body: texto.slice(0, 4000), preview_url: false } });

/** Mensagem com até 3 botões de resposta (o id volta para o site quando a pessoa toca). */
export const enviarBotoes = (para: string, texto: string, botoes: { id: string; titulo: string }[]) =>
  postar({
    to: para, type: "interactive",
    interactive: { type: "button", body: { text: texto.slice(0, 1000) }, action: { buttons: botoes.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id.slice(0, 256), title: b.titulo.slice(0, 20) } })) } },
  });

/** Sobe a imagem para o WhatsApp e manda. */
export async function enviarImagem(para: string, png: ArrayBuffer, legenda: string) {
  const f = new FormData();
  f.append("messaging_product", "whatsapp");
  f.append("type", "image/png");
  f.append("file", new Blob([png], { type: "image/png" }), "resumo.png");
  const r = await fetch(base() + "/media", { method: "POST", headers: auth(), body: f, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { id?: string };
  if (!j.id) { console.error("WhatsApp não aceitou a imagem:", r.status); return enviarTexto(para, "Não consegui mandar a foto agora. Tente de novo em um minuto."); }
  return postar({ to: para, type: "image", image: { id: j.id, caption: legenda.slice(0, 1000) } });
}
