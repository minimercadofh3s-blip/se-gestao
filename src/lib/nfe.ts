// Leitura do XML da NF-e (nota de compra que o fornecedor emite contra a loja). Sem IA: o XML já vem organizado.
// Serve tanto para o XML anexado à mão quanto, depois, para o que vier da Receita (busca automática com o certificado).

export type Parcela = { numero: string; vencimento: string; valor: number };
export type NotaLida = {
  chave: string; numero: string; serie: string; emissao: string;
  cnpjEmitente: string; emitente: string; fantasia: string; cnpjDestino: string;
  valor: number; parcelas: Parcela[]; itens: number; formas: string[];
};

const ent = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
/** Conteúdo da primeira tag <nome> dentro do texto (aceita prefixo de namespace, como <nfe:nNF>). */
const tag = (xml: string, nome: string) => {
  const m = new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`).exec(xml);
  return m ? ent(m[1]) : "";
};
const todas = (xml: string, nome: string) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`, "g"))].map((m) => m[1]);
const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : 0; };
export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** CFOP de remessa que não é compra: comodato, vasilhame/sacaria, demonstração e conserto. */
const CFOP_REMESSA = new Set(["5908", "6908", "5920", "6920", "5912", "6912", "5915", "6915"]);

/** Formas de pagamento da NF-e (campo tPag). */
const PAG: Record<string, string> = {
  "01": "Dinheiro", "02": "Cheque", "03": "Cartão de crédito", "04": "Cartão de débito", "05": "Crédito loja",
  "10": "Vale alimentação", "11": "Vale refeição", "15": "Boleto", "16": "Depósito", "17": "Pix", "90": "Sem pagamento", "99": "Outros",
};

/** Lê o XML de uma NF-e (procNFe ou NFe). Devolve null se não for uma NF-e. */
export function lerNfe(xml: string): NotaLida | null {
  const inf = /<(?:\w+:)?infNFe\b[^>]*Id="NFe(\d{44})"/.exec(xml);
  const chave = inf?.[1] ?? soDigitos(tag(xml, "chNFe"));
  if (chave.length !== 44) return null;
  const ide = tag(xml, "ide"), emit = tag(xml, "emit"), dest = tag(xml, "dest");
  const emissao = (tag(ide, "dhEmi") || tag(ide, "dEmi")).slice(0, 10);
  const parcelas = todas(tag(xml, "cobr"), "dup").map((d) => ({ numero: tag(d, "nDup"), vencimento: tag(d, "dVenc").slice(0, 10), valor: num(tag(d, "vDup")) }))
    .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.vencimento) && p.valor > 0);
  return {
    chave, numero: tag(ide, "nNF"), serie: tag(ide, "serie"), emissao,
    cnpjEmitente: soDigitos(tag(emit, "CNPJ") || tag(emit, "CPF")), emitente: tag(emit, "xNome"), fantasia: tag(emit, "xFant"),
    cnpjDestino: soDigitos(tag(dest, "CNPJ") || tag(dest, "CPF")),
    valor: num(tag(tag(xml, "ICMSTot"), "vNF")), parcelas,
    itens: (xml.match(/<(?:\w+:)?det\s+nItem=/g) ?? []).length,
    formas: [...new Set([
      ...todas(xml, "tPag").map((t) => PAG[t.trim()] ?? "Outros"),
      // indPag 1 = pagamento a prazo (no pagamento ou na identificação da nota); cobr/fat = fatura (cobrança)
      ...(todas(xml, "indPag").some((t) => t.trim() === "1") || /<(?:\w+:)?fat>/.test(xml) ? ["A prazo"] : []),
      // Bonificação: natureza da operação diz "bonificação" ou todos os itens com CFOP 5910/6910 (remessa em bonificação)
      ...(/bonifica/i.test(tag(ide, "natOp")) || (todas(xml, "CFOP").length > 0 && todas(xml, "CFOP").every((c) => ["5910", "6910"].includes(c.trim()))) ? ["Bonificação"] : []),
      // Remessa que não é compra: comodato (freezer), vasilhame/garrafeira, demonstração, conserto
      ...(!/bonifica/i.test(tag(ide, "natOp")) && (/comodato|vasilhame|demonstra|conserto/i.test(tag(ide, "natOp"))
        || (todas(xml, "CFOP").length > 0 && todas(xml, "CFOP").every((c) => CFOP_REMESSA.has(c.trim())))) ? ["Remessa"] : []),
    ])],
  };
}

/** "8909697", "NF-e 8.909.697", "000123" → número sem zeros à esquerda. */
export const numeroLimpo = (s: string) => soDigitos(s).replace(/^0+/, "");

export type ItemNota = { descricao: string; codigo: string; ean: string; quantidade: number; unidade: string; unitario: number; total: number };
/** Itens (produtos) da NF-e: descrição, quantidade, unidade, valor unitário e total de cada um. */
export function itensDaNfe(xml: string): ItemNota[] {
  return todas(xml, "det").map((d) => {
    const p = tag(d, "prod");
    const ean = tag(p, "cEAN");
    return {
      descricao: tag(p, "xProd"), codigo: tag(p, "cProd"), ean: /^\d{8,14}$/.test(ean) ? ean : "",
      quantidade: num(tag(p, "qCom")), unidade: tag(p, "uCom"), unitario: num(tag(p, "vUnCom")),
      total: Math.round((num(tag(p, "vProd")) - num(tag(p, "vDesc"))) * 100) / 100,
    };
  });
}
