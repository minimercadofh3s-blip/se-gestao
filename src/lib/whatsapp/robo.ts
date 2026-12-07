import "server-only";
// SE Gestão no WhatsApp: recebe a mensagem de um número autorizado, entende, pede confirmação e grava no site.
// Usa as MESMAS ações do site (salvar saldo, lançar pagamento não previsto, marcar boleto pago), em nome da loja
// configurada em WHATSAPP_LOJA_ID. Nada é gravado sem a pessoa tocar em "Confirmar".
import { createHmac, timingSafeEqual } from "node:crypto";
import { robo } from "../contextoRobo";
import { supabaseServico } from "../supabase/servico";
import { boletosDaLoja, type Boleto, type Loja } from "../dados";
import { brl } from "../formato";
import { ddmm, hojeISO, somarDias } from "../datas";
import { AJUDA, categoriaProvavel, entender } from "./entender";
import { enviarBotoes, enviarImagem, enviarTexto } from "./api";
import { salvarSaldo } from "@/app/(sistema)/acoes-painel";
import { lancarBoleto, marcarPago } from "@/app/(sistema)/boletos/acoes";
import { dadosDoPainel } from "../painelDados";
import { desenharResumo } from "../desenharResumo";

export type Recebida = { de: string; texto?: string; botao?: string; outro?: string };

// ── Quem pode falar com o SE ──
const digitos = (s: string) => s.replace(/\D/g, "");
/** Celular do Brasil pode chegar com ou sem o 9 depois do DDD: 5511999998888 = 551199998888. */
const variantes = (n: string) => {
  const d = digitos(n);
  const v = new Set([d]);
  if (/^55\d{2}9\d{8}$/.test(d)) v.add(d.slice(0, 4) + d.slice(5));
  if (/^55\d{2}\d{8}$/.test(d)) v.add(d.slice(0, 4) + "9" + d.slice(4));
  return v;
};
export function autorizado(de: string) {
  const lista = (process.env.WHATSAPP_AUTORIZADOS ?? "").split(/[,;\s]+/).filter(Boolean).flatMap((n) => [...variantes(n)]);
  return [...variantes(de)].some((v) => lista.includes(v));
}

// ── Botões de confirmar: a ação vai no próprio botão, assinada (ninguém consegue inventar uma) ──
type Acao =
  | { t: "s"; v: number; d: string }
  | { t: "n"; f: string; v: number; fo: string; d: string; o: string; c: string; ct: string }
  | { t: "b"; id: string };
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const assinatura = (p: string) => createHmac("sha256", process.env.WHATSAPP_APP_SECRET ?? "").update(p).digest("base64url").slice(0, 16);
const botaoConfirmar = (a: Acao) => { const p = b64(JSON.stringify(a)); return "c:" + p + "." + assinatura(p); };
function lerBotao(id: string): Acao | null {
  const m = /^c:([\w-]+)\.([\w-]{16})$/.exec(id);
  if (!m) return null;
  const esperado = Buffer.from(assinatura(m[1])), veio = Buffer.from(m[2]);
  if (esperado.length !== veio.length || !timingSafeEqual(esperado, veio)) return null;
  try { return JSON.parse(Buffer.from(m[1], "base64url").toString()) as Acao; } catch { return null; }
}
const CANCELAR = { id: "x", titulo: "Cancelar" };

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const reais = (v: number) => v.toFixed(2).replace(".", ","); // como o formulário do site recebe
const diaTxt = (iso: string, hoje: string) => (iso === hoje ? "hoje" : iso === somarDias(hoje, -1) ? "ontem" : ddmm(iso));

async function lojaConfigurada(): Promise<Loja | null> {
  const id = process.env.WHATSAPP_LOJA_ID;
  if (!id) return null;
  const { data } = await supabaseServico().from("lojas").select("id, nome, razao_social, cnpj").eq("id", id).maybeSingle();
  return data ? ({ ...(data as Omit<Loja, "papel">), papel: "dono" }) : null;
}

export async function processar(m: Recebida) {
  if (!autorizado(m.de)) return; // número não liberado: não responde nada
  const loja = await lojaConfigurada().catch(() => null);
  if (!loja) return enviarTexto(m.de, "O SE Gestão ainda não está ligado a uma loja. Falta configurar WHATSAPP_LOJA_ID e a chave do Supabase na Vercel.");
  await robo.run({ loja, email: "whatsapp:" + digitos(m.de) }, () => atender(m, loja)).catch(async (e) => {
    console.error("SE no WhatsApp:", e);
    await enviarTexto(m.de, "Tive um problema para fazer isso agora 😕. Tente de novo em um minuto ou faça pelo site.");
  });
}

async function atender(m: Recebida, loja: Loja) {
  const para = m.de, hoje = hojeISO();
  if (m.botao) return confirmar(para, m.botao, hoje);
  if (m.outro) return enviarTexto(para, "Por enquanto eu entendo só mensagens de texto. Ler foto de boleto e de nota fiscal vem na próxima etapa.\n\n" + AJUDA);
  const c = entender(m.texto ?? "");

  switch (c.tipo) {
    case "ajuda": return enviarTexto(para, AJUDA);
    case "naoEntendi": return enviarTexto(para, "Não entendi 🤔\n\n" + AJUDA);

    case "resumo": {
      await enviarTexto(para, "Montando o resumo… 📊");
      const d = await dadosDoPainel(loja);
      const img = await desenharResumo(d.resumo);
      return enviarImagem(para, await img.arrayBuffer(), `Resumo de ${d.resumo.data} às ${d.resumo.hora}`);
    }

    case "boletos": {
      const abertos = (await boletosDaLoja(loja.id, somarDias(hoje, -90), somarDias(hoje, 7))).filter((b) => !b.pago);
      const fim = c.quando === "hoje" ? hoje : c.quando === "amanha" ? somarDias(hoje, 1) : somarDias(hoje, 7);
      const lista = c.quando === "atrasados" ? abertos.filter((b) => b.pagarEm < hoje)
        : abertos.filter((b) => (c.quando === "amanha" ? b.pagarEm === fim : b.pagarEm >= hoje && b.pagarEm <= fim));
      const nome = { hoje: "de hoje", amanha: "de amanhã", semana: "dos próximos 7 dias", atrasados: "atrasados" }[c.quando];
      if (!lista.length) return enviarTexto(para, `Nenhum boleto ${nome} em aberto ✅`);
      const linhas = lista.slice(0, 20).map((b) => `• ${c.quando === "hoje" || c.quando === "amanha" ? "" : ddmm(b.pagarEm) + " "}${b.fornecedor}: ${brl(b.valor)}${b.forma !== "Boleto" ? ` (${b.forma})` : ""}`);
      const total = lista.reduce((s, b) => s + b.valor, 0);
      return enviarTexto(para, `💳 *Boletos ${nome}*: ${brl(total)} (${lista.length})\n${linhas.join("\n")}${lista.length > 20 ? `\n… e mais ${lista.length - 20}` : ""}\n\nPara dar baixa: *paguei <nome>*`);
    }

    case "saldo": {
      const d = c.data === "ontem" ? somarDias(hoje, -1) : hoje;
      return enviarBotoes(para, `Atualizar o *saldo do Itaú* de ${diaTxt(d, hoje)} (${ddmm(d)}) para *${brl(c.valor)}*?`, [{ id: botaoConfirmar({ t: "s", v: c.valor, d }), titulo: "Confirmar" }, CANCELAR]);
    }

    case "pagamento": {
      const d = c.data === "ontem" ? somarDias(hoje, -1) : hoje;
      // 1º: é a baixa de um boleto que já está lançado em aberto?
      let achados: Boleto[] = [];
      if (c.nome) {
        const n = sem(c.nome);
        const abertos = (await boletosDaLoja(loja.id, somarDias(hoje, -60), somarDias(hoje, 10))).filter((b) => !b.pago);
        achados = abertos.filter((b) => { const f = sem(b.fornecedor); return f.includes(n) || (f.length >= 4 && n.includes(f)); });
        if (c.valor != null) achados = achados.filter((b) => Math.abs(b.valor - c.valor!) < 0.011);
        const dist = (iso: string) => Math.abs(Date.parse(iso) - Date.parse(hoje));
        achados.sort((a, b) => dist(a.pagarEm) - dist(b.pagarEm)); // o mais perto de hoje primeiro
      }
      if (achados.length === 1) {
        const b = achados[0];
        return enviarBotoes(para, `Dar baixa (marcar como *pago*) no boleto:\n*${b.fornecedor}* · ${brl(b.valor)} · ${b.status === "Atrasado" ? "venceu" : "vence"} ${ddmm(b.pagarEm)}${b.documento ? " · " + b.documento : ""}?`, [{ id: botaoConfirmar({ t: "b", id: b.id }), titulo: "Confirmar" }, CANCELAR]);
      }
      if (achados.length > 1) {
        const top = achados.slice(0, 2);
        return enviarBotoes(para, `Achei ${achados.length} boletos de *${c.nome}* em aberto. Qual foi pago?\n${top.map((b, i) => `${i + 1}) ${ddmm(b.pagarEm)} · ${brl(b.valor)}`).join("\n")}${achados.length > 2 ? "\n(Se não for nenhum desses, mande com o valor: paguei " + c.nome + " 350,00)" : ""}`,
          [...top.map((b, i) => ({ id: botaoConfirmar({ t: "b", id: b.id }), titulo: `${i + 1}) ${brl(b.valor)}` })), CANCELAR]);
      }
      // 2º: não está lançado → pagamento não previsto (já pago)
      if (c.valor == null) return enviarTexto(para, `Não achei boleto em aberto de *${c.nome}*.\nSe foi um pagamento que não estava lançado, me mande com o valor, por exemplo:\n*paguei ${c.nome.toLowerCase()} 350 pix conserto da porta*`);
      const fornecedor = (c.nome || c.obs || "Pagamento avulso").slice(0, 40);
      const obs = c.nome ? c.obs.slice(0, 40) : "";
      const { categoria, conta } = categoriaProvavel(c.nome, c.obs);
      const acao: Acao = { t: "n", f: fornecedor, v: c.valor, fo: c.forma, d, o: obs, c: categoria, ct: conta };
      return enviarBotoes(para, [
        "Lançar como *pagamento não previsto (já pago)*?",
        `• ${fornecedor}: *${brl(c.valor)}* no ${c.forma.toLowerCase()} · ${diaTxt(d, hoje)} (${ddmm(d)})`,
        obs ? `• ${obs}` : "",
        `• Categoria: ${categoria}${conta ? " › " + conta : ""}`,
        "",
        "Se a categoria estiver errada, dá para trocar depois em Boletos no site.",
      ].filter((x, i, a) => x || a[i - 1]).join("\n"), [{ id: botaoConfirmar(acao), titulo: "Confirmar" }, CANCELAR]);
    }
  }
}

async function confirmar(para: string, id: string, hoje: string) {
  if (id === "x") return enviarTexto(para, "Cancelado. Não gravei nada.");
  const a = lerBotao(id);
  if (!a) return enviarTexto(para, "Esse botão não vale mais. Mande a mensagem de novo.");

  if (a.t === "s") {
    if (a.d < somarDias(hoje, -3)) return enviarTexto(para, "Essa confirmação é antiga. Mande o saldo de novo.");
    const f = new FormData(); f.set("saldo", reais(a.v)); f.set("data", a.d);
    const r = await salvarSaldo(null, f);
    return enviarTexto(para, r.ok ? `✅ Saldo do Itaú de ${ddmm(a.d)} atualizado: *${brl(a.v)}*. O Painel e a previsão já usam esse valor.` : "Não consegui salvar: " + r.erro);
  }

  if (a.t === "b") {
    const r = await marcarPago(a.id, true);
    return enviarTexto(para, r.ok ? `✅ Boleto marcado como *pago*.${r.aviso ? "\n(" + r.aviso + ")" : ""}` : "Não consegui dar baixa: " + r.erro);
  }

  // Pagamento não previsto. Se o mesmo lançamento já entrou (toque repetido), não lança de novo.
  const { data: ja } = await supabaseServico().from("boletos").select("id").eq("loja_id", process.env.WHATSAPP_LOJA_ID!).eq("fornecedor", a.f).eq("valor", a.v).eq("vencimento", a.d).eq("pago", true).limit(1);
  if (ja?.length) return enviarTexto(para, `Esse pagamento (${a.f}, ${brl(a.v)}, ${ddmm(a.d)}) já está lançado ✅`);
  const f = new FormData();
  f.set("fornecedor", a.f); f.set("documento", ""); f.set("vencimento", a.d); f.set("valor", reais(a.v)); f.set("forma", a.fo);
  f.set("observacao", a.o); f.set("categoria", a.c); f.set("conta", a.ct); f.set("competencia", ""); f.set("nao_previsto", "1");
  const r = await lancarBoleto(null, f);
  return enviarTexto(para, r.ok ? `✅ Lançado: *${a.f}* · ${brl(a.v)} · ${a.fo} · ${ddmm(a.d)} (não previsto, já pago).${r.aviso ? "\n(" + r.aviso + ")" : ""}` : "Não consegui lançar: " + r.erro);
}
