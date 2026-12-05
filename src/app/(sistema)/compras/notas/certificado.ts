"use server";
// Certificado digital A1 da loja: enviar (fica cifrado no banco) e remover. Só dono e gerente.
import { revalidatePath } from "next/cache";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lojaAtual } from "@/lib/dados";
import { soDigitos } from "@/lib/nfe";
import { abrirPfx, cifrar, SenhaErrada } from "@/lib/sefaz/pfx";

export type Resposta = { ok: boolean; texto: string };
const erroTabela = (m: string) => (/certificados|dfe_estado|schema cache|not find/i.test(m) ? "Falta criar a busca na Receita no Supabase (etapa 12)." : m);

async function gestor() {
  const s = await lojaAtual();
  if (!s?.loja) return { erro: "Faça login novamente." } as const;
  if (!["dono", "gerente"].includes(s.loja.papel)) return { erro: "Só o dono e o gerente podem mexer no certificado." } as const;
  return { loja: s.loja } as const;
}

export async function enviarCertificado(_antes: Resposta | null, form: FormData): Promise<Resposta> {
  const g = await gestor();
  if ("erro" in g) return { ok: false, texto: g.erro! };
  const arq = form.get("pfx");
  const senha = String(form.get("senha") ?? "");
  if (!(arq instanceof File) || !arq.size) return { ok: false, texto: "Escolha o arquivo do certificado (.pfx ou .p12)." };
  if (arq.size > 100_000) return { ok: false, texto: "Esse arquivo é grande demais para um certificado A1." };
  if (!senha) return { ok: false, texto: "Digite a senha do certificado." };
  const pfx = new Uint8Array(await arq.arrayBuffer());
  let cert;
  try { cert = abrirPfx(pfx, senha); }
  catch (e) { return { ok: false, texto: e instanceof SenhaErrada ? "Senha errada. Confira e tente de novo." : (e as Error).message }; }
  const cnpjLoja = soDigitos(g.loja.cnpj ?? "");
  if (!cert.cnpj) return { ok: false, texto: "Esse certificado não é de empresa (e-CNPJ)." };
  if (cnpjLoja && cert.cnpj.slice(0, 8) !== cnpjLoja.slice(0, 8)) return { ok: false, texto: "Esse certificado é de outra empresa (CNPJ diferente da loja)." };
  if (cert.validoAte < new Date().toISOString().slice(0, 10)) return { ok: false, texto: "Esse certificado já venceu." };
  let dados: string;
  try { dados = cifrar(pfx, senha); } catch (e) { return { ok: false, texto: (e as Error).message }; }
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("certificados").upsert(
    { loja_id: g.loja.id, cnpj: cert.cnpj, titular: cert.titular, valido_ate: cert.validoAte, dados, enviado_em: new Date().toISOString() },
    { onConflict: "loja_id" },
  );
  if (error) return { ok: false, texto: "Não foi possível guardar: " + erroTabela(error.message) };
  await supabase.from("dfe_estado").upsert({ loja_id: g.loja.id, proxima_consulta: new Date().toISOString() }, { onConflict: "loja_id" });
  revalidatePath("/compras/notas");
  return { ok: true, texto: "Certificado guardado. O site já pode buscar as notas na Receita." };
}

export async function removerCertificado(): Promise<Resposta> {
  const g = await gestor();
  if ("erro" in g) return { ok: false, texto: g.erro! };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("certificados").delete().eq("loja_id", g.loja.id);
  if (error) return { ok: false, texto: "Não foi possível remover: " + erroTabela(error.message) };
  revalidatePath("/compras/notas");
  return { ok: true, texto: "Certificado removido do site." };
}
