// SE Gestão no WhatsApp: entende a mensagem (sem IA, por palavras e números). Funções puras.
import { lerValor } from "../valor";

export type Comando =
  | { tipo: "ajuda" }
  | { tipo: "resumo" }
  | { tipo: "boletos"; quando: "hoje" | "amanha" | "semana" | "atrasados" }
  | { tipo: "saldo"; valor: number; data: "hoje" | "ontem" }
  | { tipo: "pagamento"; nome: string; valor: number | null; forma: string; obs: string; data: "hoje" | "ontem" }
  | { tipo: "naoEntendi" };

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// Valor: 350 · 350,00 · 1.234,56 · R$ 1.234,56 · 1234.56
const VALOR = /(?:r\$\s*)?(-?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)(?![\d/])/i;
const FORMAS: [RegExp, string][] = [[/\bpix\b/, "Pix"], [/\bdinheiro\b|\bespecie\b/, "Dinheiro"], [/\bsangria\b|\bdo caixa\b/, "Sangria"], [/\bboleto\b/, "Boleto"]];

export function entender(texto: string): Comando {
  const t = sem(texto).replace(/\s+/g, " ");
  if (!t || /^(oi|ola|ajuda|menu|help|comandos|\?|bom dia|boa tarde|boa noite)\b/.test(t)) return { tipo: "ajuda" };
  if (/^(resumo|painel|dashboard|relatorio|como estamos|como esta)/.test(t)) return { tipo: "resumo" };
  const b = /^(boletos?|contas?|pagamentos?)( (de|da|do|pra|para))? ?(hoje|amanha|semana|atrasad\w*)?$/.exec(t);
  if (b) return { tipo: "boletos", quando: !b[4] || b[4] === "hoje" ? "hoje" : b[4] === "amanha" ? "amanha" : b[4] === "semana" ? "semana" : "atrasados" };
  if (/^atrasad/.test(t)) return { tipo: "boletos", quando: "atrasados" };
  const s = /^saldo( (de )?(hoje|ontem))?( (do )?(itau|banco))?:? (r\$ ?)?(-?[\d.,]+)( (de )?(hoje|ontem))?$/.exec(t);
  if (s) {
    const v = lerValor(s[8]);
    if (Number.isFinite(v)) return { tipo: "saldo", valor: v, data: s[3] === "ontem" || s[11] === "ontem" ? "ontem" : "hoje" };
  }
  const p = /^(paguei|pago|pagamos|gastei|gastamos|pagar|paga)\b ?(.*)$/.exec(t);
  if (p) {
    let resto = p[2];
    const data = /\bontem\b/.test(resto) ? "ontem" : "hoje";
    resto = resto.replace(/\b(hoje|ontem)\b/g, " ");
    let forma = "Pix";
    for (const [re, f] of FORMAS) if (re.test(resto)) { forma = f; resto = resto.replace(re, " "); break; }
    const mv = VALOR.exec(resto);
    const valor = mv ? Math.abs(lerValor(mv[1])) : null;
    // O que vem antes do valor é o nome; o que vem depois é a descrição
    const antes = mv ? resto.slice(0, mv.index) : resto, depois = mv ? resto.slice(mv.index + mv[0].length) : "";
    const limpa = (x: string) => x.replace(/\b(o|a|os|as|ao|pro|pra|para|de|do|da|no|na|em|com|reais|r\$)\b/g, " ").replace(/[,;:.]/g, " ").replace(/\s+/g, " ").trim();
    const original = texto.trim(); // devolve o nome com acentos e maiúsculas como a pessoa escreveu
    const nome = limpa(antes) ? recuperar(original, limpa(antes)) : "";
    const obs = depois.replace(/^\s*((no|na|em|com|de|do|da|pelo|pela|por|referente( a)?|ref)\s+)+/, "").replace(/\s+/g, " ").trim();
    if (nome || valor) return { tipo: "pagamento", nome, valor: valor && Number.isFinite(valor) && valor > 0 ? valor : null, forma, obs: obs ? recuperar(original, obs) : "", data };
  }
  return { tipo: "naoEntendi" };
}

/** Acha no texto original (com acentos/maiúsculas) o trecho equivalente ao trecho normalizado. */
function recuperar(original: string, trecho: string): string {
  const palavras = trecho.split(" ");
  const orig = original.split(/\s+/);
  const norm = orig.map(sem);
  const i = norm.findIndex((w, k) => palavras.every((p, j) => norm[k + j]?.replace(/[,;:.]/g, "") === p));
  const r = i >= 0 ? orig.slice(i, i + palavras.length).join(" ").replace(/[,;:.]$/, "") : trecho;
  return r.charAt(0).toUpperCase() + r.slice(1);
}

/** Categoria provável da despesa, pelo nome e pela descrição (a pessoa pode trocar depois no site). */
export function categoriaProvavel(nome: string, obs: string): { categoria: string; conta: string } {
  const t = sem(nome + " " + obs);
  const R: [RegExp, string, string][] = [
    [/geladeira|freezer|refriger|balcao|camara fria|ar condicionado/, "Manutenção", "Manutenção de refrigeração"],
    [/serralheir|porta|portao|pedreiro|pintor|pintura|reforma|obra|telhado|vidro|vidraceir|encanador|eletricista|conserto|reparo|manutencao/, "Manutenção", "Reforma / obras"],
    [/balanca|maquina|impressora|computador|equipamento/, "Manutenção", "Manutenção de equipamentos"],
    [/enel|energia|\bluz\b/, "Contas de consumo", "Energia elétrica"],
    [/sabesp|semasa|agua/, "Contas de consumo", "Água e esgoto"],
    [/\bgas\b|ultragaz|liquigas/, "Contas de consumo", "Gás"],
    [/internet|vivo|claro|tim\b|oi fibra/, "Contas de consumo", "Internet"],
    [/aluguel/, "Imóvel", "Aluguel"],
    [/contador|contabil/, "Serviços e sistemas", "Contador (honorários)"],
    [/ceasa|mercadoria|hortifruti|verdura|legume|fruta|ovos?\b|pao|padaria|acougue|carne|frango/, "Mercadoria", ""],
  ];
  for (const [re, categoria, conta] of R) if (re.test(t)) return { categoria, conta };
  return { categoria: "Outras despesas", conta: "" };
}

export const AJUDA = [
  "Oi! Eu sou o *SE Gestão* da loja. Me mande, do jeito que você fala:",
  "",
  "🏦 *saldo 12.345,67* → atualiza o saldo do Itaú de hoje",
  "💸 *paguei serralheiro 350 pix conserto da porta* → lança um pagamento não previsto (já pago)",
  "✅ *paguei ambev* → dá baixa no boleto da Ambev que está em aberto",
  "📊 *resumo* → a foto do resumo do dia",
  "💳 *boletos hoje* · *boletos amanhã* · *boletos semana* · *atrasados*",
  "",
  "Antes de gravar qualquer coisa eu sempre te mostro o que entendi e peço para confirmar.",
].join("\n");
