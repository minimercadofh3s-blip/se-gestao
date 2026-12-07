// Classifica os lançamentos do extrato nos mesmos grupos da conciliação de toda segunda.
// Ordem: o que o gestor já respondeu (no lançamento ou para aquele nome) › o que foi respondido nas planilhas de conciliação
// › regras automáticas (Cielo, vale, Pix das vendas, boletos, contas, impostos, tarifas) › pergunta.
// Nenhum nome de pessoa fica no código: o que é de cada um vem das respostas guardadas no banco de dados ou das planilhas.
import { normal } from "../planilhas/lerCompras";

export const ENTRADAS = ["Cartão débito (Cielo)", "Cartão crédito (Cielo)", "Vale-alimentação", "Pix das vendas", "Depósito de dinheiro", "Empréstimo recebido", "Aporte ou transferência", "Devolução", "Rendimento", "Outra entrada"] as const;
export const SAIDAS = ["Boleto de fornecedor", "Compra de mercadoria", "Compra do Ceasa", "Despesa da loja", "Folha e encargos", "Impostos", "Tarifas e juros", "Empréstimo", "Pró-labore e gastos pessoais", "Repasse (não é da loja)", "Não identificado"] as const;

/** Nome guardado para a resposta: entradas levam "+" na frente, para o mesmo nome poder ter uma resposta de entrada e outra de saída
 * (ex.: o empréstimo que entra e a devolução que sai). */
export const nomeDaRegra = (nome: string, grupo: string) => ((ENTRADAS as readonly string[]).includes(grupo) ? "+" + nome : nome);
export type Grupo = (typeof ENTRADAS)[number] | (typeof SAIDAS)[number];
export type Origem = "manual" | "regra" | "planilha" | "auto" | "pergunta";
export type Classificado = { grupo: Grupo; origem: Origem; nome: string };

/** Quem recebeu ou pagou, sem o tipo da operação nem CPF/CNPJ: "PIX ENVIADO FULANO DE TAL 123.456.789-00" → "FULANO DE TAL". */
export function nomeDo(descricao: string): string {
  let t = normal(descricao)
    .replace(/^(PIX (ENVIADO|RECEBIDO|AGENDADO)|PAGAMENTOS?|BOLETO PAGO|RECEBIMENTOS?|RECEBIMENTO|TED (ENVIADA|RECEBIDA)|DOC (ENVIADO|RECEBIDO)|TRANSF\w*( ENVIADA| RECEBIDA)?|SISPAG\w*|DA |INT )\s*/, "")
    .replace(/\s+\d[\d./-]{7,}.*$/, "")
    .replace(/\(.*?\)/g, "");
  t = t.replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
  return t;
}

/** Chave de comparação de nomes (sem espaços), para casar "ESTILU GESTORA (Sierra)" com "ESTILU GESTORA". */
export const chaveNome = (s: string) => normal(s).replace(/\(.*?\)/g, "").replace(/[^A-Z]/g, "");

const palavras = (s: string) => normal(s).replace(/\(.*?\)/g, "").replace(/[^A-Z ]/g, " ").split(" ").filter((w) => w.length >= 3 && !["LTDA", "DOS", "DAS", "COM", "IND", "EIRELI"].includes(w));
/** Mesmo nome: igual, um começa com o outro, ou todas as palavras do nome aprendido aparecem no nome do extrato. */
export function casa(aprendido: string, doExtrato: string): boolean {
  const a = chaveNome(aprendido), b = chaveNome(doExtrato);
  if (a.length >= 3 && a === b) return true; // nome curto (ex.: "NIC BR"): só quando é exatamente igual
  if (a.length >= 6 && b.length >= 6 && (a === b || a.startsWith(b) || b.startsWith(a))) return true;
  const pa = palavras(aprendido), pb = new Set(palavras(doExtrato));
  return pa.length >= 2 && pa.every((w) => pb.has(w));
}

/** Grupo pelo texto "O que é" da planilha de conciliação. */
export function grupoDaPlanilha(oQueE: string): Grupo | null {
  const n = normal(oQueE);
  if (n.includes("COMPRA")) return "Compra de mercadoria";
  if (n.includes("PRO-LABORE") || n.includes("PESSOAL") || n.includes("SOCIO") || n.includes("RETIRADA")) return "Pró-labore e gastos pessoais";
  if (n.includes("EMPRESTIMO")) return "Empréstimo";
  if (n.includes("IMPOSTO")) return "Impostos";
  if (n.includes("FOLHA") || n.includes("SALARIO")) return "Folha e encargos";
  if (n.includes("DESPESA")) return "Despesa da loja";
  return null;
}

function automatico(d: string, valor: number, cnpjLoja: string | null): Grupo | null {
  const n = normal(d);
  const digitosLoja = cnpjLoja?.replace(/\D/g, "") ?? "";
  if (valor > 0) {
    if (/CIELO|REDE|STONE|GETNET|PAGSEGURO/.test(n)) return /\b(DB|DEBITO)/.test(n) || /(VISA|MAST|ELO|HIPER)\w* DB/.test(n) ? "Cartão débito (Cielo)" : "Cartão crédito (Cielo)";
    if (/PLUXEE|SODEXO|TICKET|ALELO|VR BENE|BEN VISA|UP BRASIL|CAJU|FLASH/.test(n)) return "Vale-alimentação";
    if (/^PIX RECEBIDO/.test(n) && digitosLoja && d.replace(/\D/g, "").includes(digitosLoja)) return "Pix das vendas";
    if (/RENDIMENTO|REND PAGO/.test(n)) return "Rendimento";
    if (/ESTORNO|DEVOLU|DEVOLV/.test(n)) return "Devolução";
    return null;
  }
  if (/SEGURO|TARIFA|IOF|JUROS|ENCARGO|MORA|PACOTE|MENSALIDADE CONTA|TAR /.test(n)) return "Tarifas e juros";
  if (/\bDAS\b|SIMPLES NAC|DARF|RECEITA FED|PREFEITURA|GPS|INSS|FGTS|GRF|SEFAZ|IPVA|IPTU/.test(n)) return "Impostos";
  if (/ENEL|SABESP|CLARO|VIVO|TIM |OI |NET SERV|COMGAS|CONTABIL|ALUGUEL|CIELO|REDECARD|SISDEB/.test(n)) return "Despesa da loja";
  if (/^BOLETO PAGO/.test(n)) return "Boleto de fornecedor";
  return null;
}

export type Aprendido = { nome: string; grupo: Grupo };

/** Compra paga pelo banco (Pix ou pagamento avulso, não boleto): o site lança em Compras. */
export const GRUPOS_COMPRA: readonly string[] = ["Compra de mercadoria", "Compra do Ceasa"];
/** Dias de Ceasa da loja (0 = domingo): terça e sábado. */
export const DIAS_CEASA = [2, 6];

/**
 * Classifica um lançamento.
 * - manual: grupo escolhido para este lançamento;
 * - regras: respostas do gestor por nome (banco de dados);
 * - planilha: o que foi respondido nas planilhas de conciliação (nome → grupo).
 */
export function classificar(l: { descricao: string; valor: number; grupo?: string | null }, regras: Aprendido[], planilha: Aprendido[], cnpjLoja: string | null): Classificado {
  const nome = nomeDo(l.descricao);
  const lado = (g: string) => (l.valor > 0 ? (ENTRADAS as readonly string[]).includes(g) : (SAIDAS as readonly string[]).includes(g));
  if (l.grupo && lado(l.grupo)) return { grupo: l.grupo as Grupo, origem: "manual", nome };
  const auto = automatico(l.descricao, l.valor, cnpjLoja);
  // Entradas de venda (Cielo, vale, Pix das vendas) não dependem de nome.
  if (auto && l.valor > 0 && auto !== "Devolução") return { grupo: auto, origem: "auto", nome };
  const r = regras.find((x) => lado(x.grupo) && casa(x.nome, nome));
  if (r) return { grupo: r.grupo, origem: "regra", nome };
  const p = planilha.find((x) => lado(x.grupo) && casa(x.nome, nome));
  if (p) return { grupo: p.grupo, origem: "planilha", nome };
  if (auto) return { grupo: auto, origem: "auto", nome };
  return { grupo: l.valor > 0 ? "Outra entrada" : "Não identificado", origem: "pergunta", nome };
}

/** Respostas das planilhas de conciliação (nome → o que é), por maioria: o mesmo nome respondido de jeitos diferentes fica com o mais frequente. */
export function aprenderDasPlanilhas(respondidas: { nome: string; oQueE: string }[]): Aprendido[] {
  const votos = new Map<string, { nome: string; conta: Map<Grupo, number> }>();
  for (const r of respondidas) {
    const g = /EMPRESTIMO/.test(normal(r.nome)) ? "Empréstimo" : grupoDaPlanilha(r.oQueE);
    const k = chaveNome(r.nome);
    if (!g || k.length < 6) continue;
    const v = votos.get(k) ?? { nome: r.nome.replace(/\(.*?\)/g, "").trim(), conta: new Map() };
    v.conta.set(g, (v.conta.get(g) ?? 0) + 1);
    votos.set(k, v);
  }
  return [...votos.values()].map((v) => ({ nome: v.nome, grupo: [...v.conta.entries()].sort((a, b) => b[1] - a[1])[0][0] }));
}
