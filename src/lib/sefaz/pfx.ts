// Abre o certificado digital A1 (.pfx) da loja: chave, certificado, CNPJ e validade. Também cifra e decifra
// o arquivo para guardar no banco (a chave de cifra fica só na variável CERT_CHAVE da Vercel).
import forge from "node-forge";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export type Certificado = { keyPem: string; certPem: string; certB64: string; cnpj: string; titular: string; validoAte: string; assinar: (texto: string) => string };

export class SenhaErrada extends Error {}

export function abrirPfx(pfx: Uint8Array, senha: string): Certificado {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(pfx).toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  } catch (e) {
    throw /password|mac|decrypt|invalid/i.test(String(e)) ? new SenhaErrada("Senha do certificado errada.") : new Error("Não consegui abrir o arquivo do certificado (.pfx).");
  }
  const chaves = [...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []), ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [])];
  const key = chaves.find((b) => b.key)?.key as forge.pki.rsa.PrivateKey | undefined;
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []).map((b) => b.cert!).filter(Boolean);
  if (!key || !certs.length) throw new Error("O arquivo não tem a chave e o certificado juntos.");
  // o certificado da empresa é o que combina com a chave (os outros são da autoridade certificadora)
  const pub = forge.pki.setRsaPublicKey(key.n, key.e);
  const cert = certs.find((c) => forge.pki.publicKeyToPem(c.publicKey) === forge.pki.publicKeyToPem(pub)) ?? certs[0];
  const cn = String(cert.subject.getField("CN")?.value ?? "");
  const cnpj = /(\d{14})/.exec(cn)?.[1] ?? "";
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  return {
    keyPem: forge.pki.privateKeyToPem(key), certPem: forge.pki.certificateToPem(cert), certB64: forge.util.encode64(der),
    cnpj, titular: cn.split(":")[0].trim(), validoAte: cert.validity.notAfter.toISOString().slice(0, 10),
    assinar: (texto) => { const md = forge.md.sha1.create(); md.update(texto, "utf8"); return forge.util.encode64(key.sign(md)); },
  };
}

// ---- Guardar cifrado (AES-256-GCM). Sem a CERT_CHAVE da Vercel, o que está no banco não serve para nada. ----
function chaveDeCifra(): Buffer {
  const s = process.env.CERT_CHAVE;
  if (!s || s.length < 20) throw new Error("Falta a variável CERT_CHAVE na Vercel (uma frase secreta com 20 caracteres ou mais).");
  return createHash("sha256").update("se-gestao:certificado:" + s).digest();
}
export function cifrar(pfx: Uint8Array, senha: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chaveDeCifra(), iv);
  const dados = Buffer.concat([c.update(JSON.stringify({ pfx: Buffer.from(pfx).toString("base64"), senha }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString("base64");
}
export function decifrar(texto: string): { pfx: Buffer; senha: string } {
  const b = Buffer.from(texto, "base64");
  const d = createDecipheriv("aes-256-gcm", chaveDeCifra(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  const j = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")) as { pfx: string; senha: string };
  return { pfx: Buffer.from(j.pfx, "base64"), senha: j.senha };
}
