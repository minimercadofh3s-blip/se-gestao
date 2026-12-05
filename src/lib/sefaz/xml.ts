// Mensagens dos serviços da Receita (Ambiente Nacional) para buscar as NF-e emitidas contra a loja.
// Sem dependências de servidor: só monta e lê texto XML (a assinatura recebe a função que assina).
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const NFE = "http://www.portalfiscal.inf.br/nfe";
const DSIG = "http://www.w3.org/2000/09/xmldsig#";

export const URL_DIST = "https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx";
export const URL_EVENTO = "https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx";
export const ACAO_DIST = "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse";
export const ACAO_EVENTO = "http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento";

const envelope = (corpo: string) =>
  `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>${corpo}</soap12:Body></soap12:Envelope>`;

const ent = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
export const tag = (xml: string, nome: string) => {
  const m = new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`).exec(xml);
  return m ? ent(m[1]).trim() : "";
};

/** Pedido de documentos a partir do último NSU (número sequencial) já recebido. UF 35 = São Paulo. */
export function pedidoDistribuicao(cnpj: string, ultNSU: string, uf = "35"): string {
  const nsu = ultNSU.replace(/\D/g, "").padStart(15, "0").slice(-15);
  const dist = `<distDFeInt xmlns="${NFE}" versao="1.01"><tpAmb>1</tpAmb><cUFAutor>${uf}</cUFAutor><CNPJ>${cnpj}</CNPJ><distNSU><ultNSU>${nsu}</ultNSU></distNSU></distDFeInt>`;
  return envelope(`<nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg>${dist}</nfeDadosMsg></nfeDistDFeInteresse>`);
}

export type DocDist = { nsu: string; schema: string; xml: string };
export type RetornoDist = { cStat: string; motivo: string; ultNSU: string; maxNSU: string; docs: DocDist[] };

/** Lê a resposta da distribuição: situação (138 = achou, 137 = nada novo, 656 = aguarde 1 hora) e os documentos (vêm compactados). */
export function lerRetornoDist(resposta: string): RetornoDist {
  const ret = tag(resposta, "retDistDFeInt") || resposta;
  const docs = [...resposta.matchAll(/<(?:\w+:)?docZip\s+([^>]*)>([^<]+)<\/(?:\w+:)?docZip>/g)].map((m) => {
    const nsu = /NSU="(\d+)"/.exec(m[1])?.[1] ?? "";
    const schema = /schema="([^"]+)"/.exec(m[1])?.[1] ?? "";
    return { nsu, schema, xml: gunzipSync(Buffer.from(m[2].trim(), "base64")).toString("utf8") };
  });
  return { cStat: tag(ret, "cStat"), motivo: tag(ret, "xMotivo"), ultNSU: tag(ret, "ultNSU"), maxNSU: tag(ret, "maxNSU"), docs };
}

/** Resumo da NF-e (antes da ciência): chave, emitente, emissão, valor e situação (1 autorizada, 2 denegada, 3 cancelada). */
export function lerResumo(xml: string) {
  const chave = tag(xml, "chNFe");
  if (chave.length !== 44) return null;
  return {
    chave, cnpjEmitente: tag(xml, "CNPJ") || tag(xml, "CPF"), emitente: tag(xml, "xNome"), emissao: tag(xml, "dhEmi").slice(0, 10),
    valor: Number(tag(xml, "vNF")) || 0, tipo: tag(xml, "tpNF"), situacao: tag(xml, "cSitNFe"),
    numero: chave.slice(25, 34).replace(/^0+/, ""), serie: chave.slice(22, 25).replace(/^0+/, "") || "0",
  };
}

/** Evento ligado a uma nota (ex.: 110111 = cancelamento pelo fornecedor). */
export function lerEvento(xml: string) {
  const chave = tag(xml, "chNFe");
  return chave.length === 44 ? { chave, tipo: tag(xml, "tpEvento"), descricao: tag(xml, "xEvento") || tag(xml, "descEvento") } : null;
}

// ---- Ciência da operação (evento 210210): libera o XML completo da nota. Não confirma nem recusa a compra. ----
const sha1b64 = (s: string) => createHash("sha1").update(s, "utf8").digest("base64");

/** Data e hora no fuso de Brasília: 2026-12-05T10:15:00-03:00 */
export function agoraBrasilia(d = new Date()): string {
  const t = new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 19);
  return t + "-03:00";
}

/**
 * Monta o lote de eventos de ciência, cada um assinado (XMLDSig, RSA-SHA1, C14N), como exige a Receita.
 * `assinar` recebe o texto canônico do SignedInfo e devolve a assinatura em base64; `certB64` é o certificado (DER, base64).
 */
export function pedidoCiencia(cnpj: string, chaves: string[], assinar: (texto: string) => string, certB64: string, quando = agoraBrasilia()): string {
  const eventos = chaves.map((chave) => {
    const id = `ID210210${chave}01`;
    const corpo = `<cOrgao>91</cOrgao><tpAmb>1</tpAmb><CNPJ>${cnpj}</CNPJ><chNFe>${chave}</chNFe><dhEvento>${quando}</dhEvento><tpEvento>210210</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Ciencia da Operacao</descEvento></detEvento>`;
    // Forma canônica do infEvento: herda o xmlns do envEvento (C14N inclusivo)
    const digest = sha1b64(`<infEvento xmlns="${NFE}" Id="${id}">${corpo}</infEvento>`);
    const signedInfo = `<SignedInfo xmlns="${DSIG}"><CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></CanonicalizationMethod><SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"></SignatureMethod><Reference URI="#${id}"><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform><Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></Transform></Transforms><DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"></DigestMethod><DigestValue>${digest}</DigestValue></Reference></SignedInfo>`;
    const assinatura = assinar(signedInfo);
    const signature = `<Signature xmlns="${DSIG}">${signedInfo.replace(` xmlns="${DSIG}"`, "")}<SignatureValue>${assinatura}</SignatureValue><KeyInfo><X509Data><X509Certificate>${certB64}</X509Certificate></X509Data></KeyInfo></Signature>`;
    return `<evento versao="1.00"><infEvento Id="${id}">${corpo}</infEvento>${signature}</evento>`;
  });
  const env = `<envEvento xmlns="${NFE}" versao="1.00"><idLote>${Date.now().toString().slice(-15)}</idLote>${eventos.join("")}</envEvento>`;
  return envelope(`<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">${env}</nfeDadosMsg>`);
}

/** Resultado de cada evento: 135/136 = registrado; 573 = já tinha ciência (duplicidade) → também vale. */
export function lerRetornoEvento(resposta: string): { lote: string; motivo: string; eventos: { chave: string; cStat: string; motivo: string }[] } {
  const eventos = [...resposta.matchAll(/<(?:\w+:)?retEvento\b[\s\S]*?<\/(?:\w+:)?retEvento>/g)].map((m) => ({ chave: tag(m[0], "chNFe"), cStat: tag(m[0], "cStat"), motivo: tag(m[0], "xMotivo") }));
  const lote = tag(resposta.replace(/<(?:\w+:)?retEvento\b[\s\S]*?<\/(?:\w+:)?retEvento>/g, ""), "cStat");
  return { lote, motivo: tag(resposta.replace(/<(?:\w+:)?retEvento\b[\s\S]*?<\/(?:\w+:)?retEvento>/g, ""), "xMotivo"), eventos };
}
