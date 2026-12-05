import "server-only";
// Busca automática das NF-e emitidas contra a loja na Receita (Ambiente Nacional), com o certificado A1.
// Regras da Receita: no máximo 1 busca por hora quando não há nada novo (senão bloqueia: código 656).
// 1) Pede os documentos novos (NSU). 2) Resumos de notas novas: envia a "ciência da operação" para liberar o XML.
// 3) Na busca seguinte o XML completo chega, com as parcelas do boleto. 4) Cancelamento pelo fornecedor marca a nota.
import { request } from "node:https";
import { rootCertificates } from "node:tls";
import { CAS_ICP_BRASIL } from "./icpBrasil";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { lerNfe, soDigitos } from "@/lib/nfe";
import { lancarNota } from "@/lib/lancarNota";
import { espelharNotas } from "@/lib/planilhas/espelhar";
import { abrirPfx, decifrar, SenhaErrada, type Certificado } from "./pfx";
import { ACAO_DIST, ACAO_EVENTO, URL_DIST, URL_EVENTO, lerEvento, lerResumo, lerRetornoDist, lerRetornoEvento, pedidoCiencia, pedidoDistribuicao } from "./xml";

export type ResultadoBusca = { ok: boolean; texto: string; novas: number; proxima?: string; mais?: boolean };
type Supa = Awaited<ReturnType<typeof supabaseServidor>>;
const HORA = 3600_000;
const CAS = [...rootCertificates, ...CAS_ICP_BRASIL];

function postar(url: string, acao: string, corpo: string, cert: Certificado): Promise<string> {
  return new Promise((ok, falha) => {
    const u = new URL(url);
    const req = request({
      host: u.host, path: u.pathname, method: "POST", key: cert.keyPem, cert: cert.certPem, ca: CAS, timeout: 25_000,
      headers: { "Content-Type": `application/soap+xml; charset=utf-8; action="${acao}"`, "Content-Length": Buffer.byteLength(corpo) },
    }, (res) => {
      const partes: Buffer[] = [];
      res.on("data", (d: Buffer) => partes.push(d));
      res.on("end", () => { const t = Buffer.concat(partes).toString("utf8"); if ((res.statusCode ?? 500) >= 400) falha(new Error(`A Receita respondeu ${res.statusCode}`)); else ok(t); });
    });
    req.on("timeout", () => req.destroy(new Error("A Receita demorou para responder.")));
    req.on("error", falha);
    req.end(corpo);
  });
}

/** Abre o certificado guardado (cifrado) da loja. */
export async function certificadoDaLoja(supabase: Supa, lojaId: string): Promise<Certificado | null> {
  const { data } = await supabase.from("certificados").select("dados").eq("loja_id", lojaId).maybeSingle();
  if (!data?.dados) return null;
  const { pfx, senha } = decifrar(String(data.dados));
  return abrirPfx(pfx, senha);
}

/** Busca as notas novas, se já pode (a cada 1 hora). `forcar` só ignora o intervalo do site, nunca o da Receita. */
export async function buscarNotasSefaz(lojaId: string, cnpjLoja: string | null): Promise<ResultadoBusca> {
  const supabase = await supabaseServidor();
  const cnpj = soDigitos(cnpjLoja ?? "");
  if (cnpj.length !== 14) return { ok: false, texto: "A loja está sem CNPJ cadastrado.", novas: 0 };
  let cert: Certificado | null;
  try { cert = await certificadoDaLoja(supabase, lojaId); }
  catch (e) { return { ok: false, texto: e instanceof SenhaErrada ? "A senha do certificado guardada não abre mais o arquivo: envie o certificado de novo." : (e as Error).message, novas: 0 }; }
  if (!cert) return { ok: false, texto: "Nenhum certificado enviado ainda.", novas: 0 };
  if (cert.validoAte < new Date().toISOString().slice(0, 10)) return { ok: false, texto: "O certificado venceu. Renove e envie o novo.", novas: 0 };

  // Reserva a vez (evita duas buscas ao mesmo tempo) e respeita o intervalo da Receita
  await supabase.from("dfe_estado").upsert({ loja_id: lojaId }, { onConflict: "loja_id", ignoreDuplicates: true });
  const agora = new Date();
  const { data: vez } = await supabase.from("dfe_estado").update({ proxima_consulta: new Date(agora.getTime() + 10 * 60_000).toISOString() })
    .eq("loja_id", lojaId).lte("proxima_consulta", agora.toISOString()).select("ult_nsu");
  if (!vez?.length) {
    const { data: e } = await supabase.from("dfe_estado").select("proxima_consulta").eq("loja_id", lojaId).maybeSingle();
    return { ok: true, texto: "A Receita só deixa buscar de hora em hora.", novas: 0, proxima: e?.proxima_consulta ?? undefined };
  }

  let ult = String(vez[0].ult_nsu || "0"), novas = 0, status = "", proxima = new Date(agora.getTime() + HORA), mais = false;
  const paraCiencia: string[] = [];
  try {
    // A Receita entrega do mais antigo para o mais novo, 50 documentos por vez: segue pedindo enquanto houver (até ~40 s)
    const inicio = Date.now();
    for (let volta = 0; volta < 40 && Date.now() - inicio < 40_000; volta++) {
      const r = lerRetornoDist(await postar(URL_DIST, ACAO_DIST, pedidoDistribuicao(cnpj, ult), cert));
      status = `${r.cStat} ${r.motivo}`.trim();
      if (r.cStat === "138") {
        novas += await guardar(supabase, lojaId, cnpj, r.docs, paraCiencia);
        ult = r.ultNSU || ult;
        if (Number(r.ultNSU) < Number(r.maxNSU)) { proxima = new Date(); mais = true; continue; } // ainda tem mais: pode seguir
        mais = false;
        proxima = new Date(Date.now() + HORA);
      } else if (r.cStat === "137") { ult = r.ultNSU || ult; proxima = new Date(Date.now() + HORA); }
      else proxima = new Date(Date.now() + HORA); // 656 (aguarde) ou outro erro: espera 1 hora
      break;
    }
    // Ciência da operação (libera o XML completo). Inclui as notas que ficaram só no resumo em buscas anteriores
    // (ciência que falhou ou não foi enviada), para tentar de novo. Até 20 notas por lote.
    const { data: pendentes } = await supabase.from("notas_fiscais").select("chave").eq("loja_id", lojaId).eq("origem", "sefaz")
      .eq("completa", false).eq("cancelada", false).is("ciencia_em", null).gte("emissao", new Date(Date.now() - 85 * 864e5).toISOString().slice(0, 10)).limit(200);
    for (const p of pendentes ?? []) if (!paraCiencia.includes(String(p.chave))) paraCiencia.push(String(p.chave));
    let ok = 0;
    const recusas = new Map<string, number>();
    for (let i = 0; i < paraCiencia.length && Date.now() - inicio < 50_000; i += 20) {
      const lote = paraCiencia.slice(i, i + 20);
      const r = lerRetornoEvento(await postar(URL_EVENTO, ACAO_EVENTO, pedidoCiencia(cnpj, lote, cert.assinar, cert.certB64), cert));
      const feitas = r.eventos.filter((e) => ["135", "136", "573"].includes(e.cStat)).map((e) => e.chave);
      ok += feitas.length;
      for (const e of r.eventos) if (!["135", "136", "573"].includes(e.cStat)) recusas.set(`${e.cStat} ${e.motivo}`, (recusas.get(`${e.cStat} ${e.motivo}`) ?? 0) + 1);
      if (!r.eventos.length && r.lote && r.lote !== "128") recusas.set(`${r.lote} ${r.motivo}`, (recusas.get(`${r.lote} ${r.motivo}`) ?? 0) + lote.length);
      if (feitas.length) await supabase.from("notas_fiscais").update({ ciencia_em: new Date().toISOString() }).eq("loja_id", lojaId).in("chave", feitas);
    }
    if (paraCiencia.length) {
      status += ` · Ciência: ${ok} ok` + (recusas.size ? `, recusadas: ${[...recusas].map(([m, q]) => `${q}× ${m}`).join("; ")}` : "");
      // Ciência feita agora: o XML completo fica disponível em poucos minutos → próxima busca mais cedo
      if (ok) proxima = new Date(Math.min(proxima.getTime(), Date.now() + HORA));
    }
  } catch (e) {
    status = "Erro: " + (e as Error).message;
    proxima = new Date(Date.now() + 2 * 60_000); // falha de conexão: a Receita nem recebeu o pedido
  }
  await supabase.from("dfe_estado").update({ ult_nsu: ult, ultima_consulta: new Date().toISOString(), proxima_consulta: proxima.toISOString(), ultimo_status: status.slice(0, 300) }).eq("loja_id", lojaId);
  const erro = status.startsWith("Erro") || !/^(137|138)/.test(status);
  return { ok: !erro, texto: erro ? `Não consegui buscar: ${status}` : novas ? `${novas} nota${novas > 1 ? "s" : ""} nova${novas > 1 ? "s" : ""} da Receita.` : "Nenhuma nota nova na Receita.", novas, proxima: proxima.toISOString(), mais: mais && !erro };
}

/** Guarda os documentos recebidos. Devolve quantas notas novas entraram. */
async function guardar(supabase: Supa, lojaId: string, cnpj: string, docs: ReturnType<typeof lerRetornoDist>["docs"], paraCiencia: string[]): Promise<number> {
  let novas = 0;
  for (const d of docs) {
    if (d.schema.startsWith("resNFe")) {
      const r = lerResumo(d.xml);
      if (!r || r.cnpjEmitente === cnpj) continue;
      const { data: ja } = await supabase.from("notas_fiscais").select("chave, ciencia_em, completa").eq("loja_id", lojaId).eq("chave", r.chave).maybeSingle();
      if (!ja) {
        await supabase.from("notas_fiscais").insert({
          loja_id: lojaId, chave: r.chave, numero: r.numero, serie: r.serie, emissao: r.emissao || null, cnpj_emitente: soDigitos(r.cnpjEmitente),
          emitente: r.emitente, valor: r.valor, origem: "sefaz", completa: false, cancelada: r.situacao === "3",
        });
        novas++;
      }
      if (r.situacao === "1" && !ja?.ciencia_em && !ja?.completa) paraCiencia.push(r.chave);
    } else if (d.schema.startsWith("procNFe")) {
      const n = lerNfe(d.xml);
      if (!n || n.cnpjDestino !== cnpj) continue;
      const arquivo = `${lojaId}/${n.chave}.xml`;
      await supabase.storage.from("notas").upload(arquivo, new Blob([d.xml], { type: "text/xml" }), { contentType: "text/xml", upsert: true });
      const { data: ja } = await supabase.from("notas_fiscais").select("chave, situacao, completa").eq("loja_id", lojaId).eq("chave", n.chave).maybeSingle();
      await supabase.from("notas_fiscais").upsert({
        loja_id: lojaId, chave: n.chave, numero: n.numero, serie: n.serie, emissao: n.emissao || null, cnpj_emitente: n.cnpjEmitente,
        emitente: n.emitente, fantasia: n.fantasia || null, valor: n.valor, parcelas: n.parcelas, itens: n.itens, formas: n.formas, arquivo, completa: true,
        ...(ja ? {} : { origem: "sefaz" }),
      }, { onConflict: "loja_id,chave" });
      if (!ja) novas++;
      // Você já tinha dado "Chegou" quando só havia o resumo: agora que chegaram os vencimentos, lança o boleto
      if (ja?.situacao === "chegou" && ja.completa === false && n.parcelas.length) {
        const r = await lancarNota(supabase, lojaId, n.chave);
        if ("parcelas" in r) await espelharNotas(supabase, lojaId, [n.chave]);
      }
    } else if (d.schema.startsWith("resEvento") || d.schema.startsWith("procEvento")) {
      const e = lerEvento(d.xml);
      if (e && (e.tipo === "110111" || e.tipo === "110112")) await supabase.from("notas_fiscais").update({ cancelada: true }).eq("loja_id", lojaId).eq("chave", e.chave);
    }
  }
  return novas;
}
