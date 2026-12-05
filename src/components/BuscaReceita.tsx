"use client";
// Busca das NF-e na Receita: sozinha (quando alguém usa o sistema, no máximo a cada 15 minutos por aparelho)
// e pelo botão "Buscar agora". A Receita só responde de hora em hora quando não há nada novo.
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enviarCertificado, removerCertificado, type Resposta } from "@/app/(sistema)/compras/notas/certificado";

type Resultado = { ok: boolean; texto: string; novas: number; proxima?: string; mais?: boolean };
const CHAVE = "se-busca-receita";

async function buscarUmaVez(): Promise<Resultado> {
  try {
    const r = await fetch("/api/sefaz/buscar", { method: "POST" });
    return (await r.json()) as Resultado;
  } catch {
    return { ok: false, texto: "Sem conexão com o site.", novas: 0 };
  }
}

/** Busca e, se a Receita ainda tiver notas para entregar (vêm da mais antiga para a mais nova), continua pedindo. */
async function buscar(aviso?: (texto: string) => void, vezes = 15): Promise<Resultado> {
  let total = 0, r: Resultado = { ok: true, texto: "", novas: 0 };
  for (let i = 0; i < vezes; i++) {
    r = await buscarUmaVez();
    total += r.novas;
    if (!r.mais) break;
    aviso?.(`Baixando da Receita… ${total} nota${total === 1 ? "" : "s"} até agora`);
  }
  if (total > r.novas && r.ok) r = { ...r, novas: total, texto: `${total} notas novas da Receita.` };
  return r;
}

/** Fica no layout: busca sozinha em segundo plano e atualiza a tela se chegaram notas novas. */
export function BuscaAutomatica() {
  const router = useRouter();
  useEffect(() => {
    const ultima = Number(sessionStorage.getItem(CHAVE) ?? 0);
    if (Date.now() - ultima < 15 * 60_000) return;
    sessionStorage.setItem(CHAVE, String(Date.now()));
    const t = setTimeout(() => { buscar(undefined, 5).then((r) => { if (r.novas) router.refresh(); }); }, 3000);
    return () => clearTimeout(t);
  }, [router]);
  return null;
}

export type CertTela = {
  temTabela: boolean; gestor: boolean;
  cert: { cnpj: string; titular: string; validoAte: string; dias: number } | null;
  ultima: string | null; proxima: string | null; status: string | null;
};

const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const br = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);
const cnpjTxt = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
const Msg = ({ r }: { r: { ok: boolean; texto: string } | null }) => (r ? <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600, fontSize: 13 }}>{r.texto}</span> : null);

/** Cartão da Compras › Notas fiscais: situação do certificado e da busca, envio do certificado e botão de buscar. */
export function CartaoReceita({ d }: { d: CertTela }) {
  const router = useRouter();
  const [r, enviar, enviando] = useActionState<Resposta | null, FormData>(enviarCertificado, null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [rodando, iniciar] = useTransition();
  const [trocar, setTrocar] = useState(false);
  const dias = d.cert?.dias ?? 0;

  if (!d.temTabela) return (
    <div className="card c12"><div className="cb"><b>Busca automática na Receita</b>
      <p className="sub2" style={{ margin: "6px 0 0" }}>Falta criar a busca na Receita no Supabase (etapa 12).</p></div></div>
  );

  return (
    <div className="card c12">
      <div className="ch" style={{ flexWrap: "wrap", gap: 8 }}>
        <h2>Busca automática na Receita</h2>
        {d.cert && <span className={"pill " + (dias < 0 ? "p-bad" : dias <= 30 ? "p-warn" : "p-ok")}>{dias < 0 ? "Certificado vencido" : `Certificado válido até ${br(d.cert.validoAte)}`}</span>}
      </div>
      <div className="cb" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {d.cert ? (
          <>
            <div className="sub2" style={{ lineHeight: 1.6 }}>
              <b style={{ color: "var(--ink)" }}>{d.cert.titular}</b> · CNPJ {cnpjTxt(d.cert.cnpj)}<br />
              Última busca: {dataHora(d.ultima)}{d.status ? ` · ${d.status}` : ""}<br />
              Próxima busca liberada: {dataHora(d.proxima)}
              {dias >= 0 && dias <= 30 && <><br /><b style={{ color: "var(--bad)" }}>O certificado vence em {dias} dia{dias === 1 ? "" : "s"}: renove e envie o novo.</b></>}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <button className="btn" disabled={rodando} onClick={() => iniciar(async () => { setMsg({ ok: true, texto: "Buscando na Receita…" }); const x = await buscar((t) => setMsg({ ok: true, texto: t })); setMsg(x); router.refresh(); })}>
                {rodando ? "Buscando na Receita…" : "Buscar notas agora"}
              </button>
              {d.gestor && <button className="btn-sec" onClick={() => setTrocar(!trocar)}>Trocar certificado</button>}
              {d.gestor && <button className="btn-sec" disabled={rodando} onClick={() => { if (confirm("Remover o certificado do site? A busca automática para.")) iniciar(async () => { setMsg(await removerCertificado()); router.refresh(); }); }}>Remover</button>}
            </div>
            <Msg r={msg} />
          </>
        ) : (
          <p className="sub2" style={{ margin: 0 }}>Envie o certificado digital A1 da loja (arquivo .pfx) e o site passa a buscar sozinho, na Receita, todas as notas emitidas contra o CNPJ.</p>
        )}
        {d.gestor && (!d.cert || trocar) && (
          <form action={enviar} style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 460 }}>
            <input type="file" name="pfx" accept=".pfx,.p12,application/x-pkcs12" required disabled={enviando} />
            <input type="password" name="senha" placeholder="Senha do certificado" autoComplete="off" required disabled={enviando}
              style={{ minHeight: 40, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px" }} />
            <button className="btn" disabled={enviando} style={{ alignSelf: "flex-start" }}>{enviando ? "Conferindo…" : "Guardar certificado"}</button>
            <span className="sub2" style={{ fontSize: 12 }}>O arquivo e a senha ficam cifrados no banco. Só o servidor do site consegue abrir, para falar com a Receita.</span>
            <Msg r={r} />
          </form>
        )}
        {!d.gestor && !d.cert && <p className="sub2" style={{ margin: 0 }}>Peça ao dono ou ao gerente para enviar o certificado.</p>}
      </div>
    </div>
  );
}
