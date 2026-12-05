"use client";
// Compras › Notas fiscais: anexar os XML e conferir cada nota (chegou, não recebi, nome do fornecedor, lançar em Boletos).
import { useActionState, useState, useTransition } from "react";
import { enviarXml, lancarEmBoletos, lancarTodasEmBoletos, marcarSituacao, nomearFornecedor, type Resposta } from "@/app/(sistema)/compras/notas/acoes";

const Msg = ({ r }: { r: Resposta | null }) => (r ? <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600, fontSize: 13 }}>{r.texto}</span> : null);

export function EnviarXml() {
  const [r, enviar, enviando] = useActionState<Resposta | null, FormData>(enviarXml, null);
  return (
    <form action={enviar} className="card c12" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", minHeight: 56, border: "2px dashed var(--brand)", borderRadius: 12, background: "#fff7ed", color: "var(--brand2)", cursor: "pointer" }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3" />
        </svg>
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <b style={{ fontSize: 15 }}>{enviando ? "Lendo as notas…" : "Anexar XML das notas fiscais"}</b>
          <span style={{ fontSize: 12.5, color: "var(--ink2)" }}>Toque aqui e escolha um ou vários arquivos .xml (os que o fornecedor manda por e-mail)</span>
        </span>
        <input type="file" name="xml" accept=".xml,text/xml,application/xml" multiple disabled={enviando} style={{ display: "none" }}
          onChange={(e) => { if (e.target.files?.length) e.target.form?.requestSubmit(); }} />
      </label>
      <Msg r={r} />
    </form>
  );
}

export type NotaCartao = {
  chave: string; cnpj: string; numero: string; emissao: string; emitente: string; fantasia: string; nome: string | null;
  valor: number; parcelas: { vencimento: string; valor: number }[]; itens: number; formas: string[];
  situacao: "pendente" | "chegou" | "nao_recebida"; achado: string | null; dias: number; cancelada?: boolean; completa?: boolean; chegouEm?: string | null;
};

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
const cnpjTxt = (c: string) => (c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : c);

export function CartaoNota({ n, fornecedores }: { n: NotaCartao; fornecedores: string[] }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [nome, setNome] = useState("");
  const [rodando, iniciar] = useTransition();
  const fazer = (f: () => Promise<Resposta>) => iniciar(async () => setR(await f()));
  const [data, setData] = useState<string | null>(null); // escolhendo a data do "Chegou"
  const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

  const [tipo, texto] = n.cancelada ? ["p-mute", "Cancelada pelo fornecedor"]
    : n.achado ? ["p-ok", n.achado]
    : n.situacao === "nao_recebida" ? ["p-mute", "Marcada como não recebida"]
    : n.situacao === "chegou" ? ["p-warn", `Chegou${n.chegouEm ? " em " + br(n.chegouEm).slice(0, 5) : ""} · falta lançar em Boletos`]
    : n.dias <= 1 ? ["p-warn", n.dias === 0 ? "Emitida hoje · chegou?" : "Emitida ontem · chegou?"]
    : ["p-bad", `Emitida há ${n.dias} dias e não lançada`];
  const titulo = n.nome ?? (n.fantasia || n.emitente);

  return (
    <div style={{ border: "1px solid var(--line)", borderLeft: `4px solid ${tipo === "p-ok" ? "var(--ok)" : tipo === "p-bad" ? "var(--bad)" : tipo === "p-warn" ? "#f59e0b" : "var(--line)"}`, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
        <b style={{ flex: 1, minWidth: 0, fontSize: 15, overflowWrap: "anywhere" }}>{titulo}</b>
        <b style={{ whiteSpace: "nowrap", fontSize: 15 }}>{brl(n.valor)}</b>
      </div>
      <div className="sub2">NF {Number(n.numero).toLocaleString("pt-BR")} · emitida {br(n.emissao)}{n.completa === false ? " · da Receita" : ` · ${n.itens} ${n.itens === 1 ? "item" : "itens"}`}</div>
      <div className="sub2" style={{ fontSize: 12 }}>{n.emitente} · CNPJ {cnpjTxt(n.cnpj)}</div>
      <div style={{ fontSize: 13 }}>
        {n.parcelas.length
          ? <>Boleto{n.parcelas.length > 1 ? ` em ${n.parcelas.length}x` : ""}: {n.parcelas.map((p) => `${br(p.vencimento).slice(0, 5)} ${brl(p.valor)}`).join(" · ")}</>
          : n.completa === false ? <span className="sub2">Aguardando o XML completo da Receita (as parcelas chegam na próxima busca)</span>
          : <span className="sub2">Sem vencimento na nota{n.formas.length ? ` · ${n.formas.join(", ").toLowerCase()}` : ""}</span>}
      </div>
      <span className={"pill " + tipo} style={{ alignSelf: "flex-start" }}>{texto}</span>

      {!n.nome && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input list="fornecedores-lista" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome na sua planilha (ex.: COCA COLA)"
            style={{ flex: "1 1 180px", minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px" }} />
          <button className="btn-sec" disabled={rodando || !nome.trim()} onClick={() => fazer(() => nomearFornecedor(n.cnpj, nome))}>Salvar nome</button>
          <datalist id="fornecedores-lista">{fornecedores.map((f) => <option key={f} value={f} />)}</datalist>
        </div>
      )}

      {n.situacao === "chegou" && n.chegouEm && n.achado && (
        <div className="sub2" style={{ fontSize: 12.5 }}>Chegou em {br(n.chegouEm)} · <button className="lnk" style={{ background: "none", border: 0, padding: 0, color: "var(--brand2)", fontWeight: 600, cursor: "pointer" }} onClick={() => setData(n.chegouEm!)}>mudar data</button></div>
      )}
      {data !== null && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", background: "#fff7ed", borderRadius: 10, padding: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Chegou no dia:</span>
          <input type="date" value={data} max={hojeSP()} onChange={(e) => setData(e.target.value)}
            style={{ minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "4px 8px" }} />
          <button className="btn" disabled={rodando || !data} onClick={() => { const d = data; setData(null); fazer(() => marcarSituacao(n.chave, "chegou", d)); }}>Confirmar</button>
          <button className="btn-sec" disabled={rodando} onClick={() => setData(null)}>Cancelar</button>
        </div>
      )}
      {!n.achado && !n.cancelada && data === null && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {n.situacao !== "chegou" && n.situacao !== "nao_recebida" && <button className="btn-sec" disabled={rodando} onClick={() => setData(hojeSP())}>✓ Chegou</button>}
          {n.situacao === "chegou" && <button className="btn-sec" disabled={rodando} onClick={() => setData(n.chegouEm ?? hojeSP())}>Mudar data</button>}
          {n.situacao !== "nao_recebida" && n.parcelas.length > 0 && <button className="btn" disabled={rodando} onClick={() => fazer(() => lancarEmBoletos(n.chave))}>Lançar em Boletos</button>}
          {n.situacao !== "nao_recebida" && <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarSituacao(n.chave, "nao_recebida"))}>Não recebi</button>}
          {n.situacao !== "pendente" && <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarSituacao(n.chave, "pendente"))}>Desfazer</button>}
        </div>
      )}
      <Msg r={r} />
    </div>
  );
}

/** Botão "Lançar todas em Boletos" do mês: lança as notas com boleto que ainda não aparecem lançadas. */
export function LancarTodas({ chaves, valor, vencidas, mes }: { chaves: string[]; valor: number; vencidas: number; mes: string }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [rodando, iniciar] = useTransition();
  if (!chaves.length) return null;
  const pergunta = `Lançar ${chaves.length} nota${chaves.length > 1 ? "s" : ""} de ${mes} em Boletos (${brl(valor)})?`
    + (vencidas ? `\n\n${vencidas} parcela${vencidas > 1 ? "s já venceram e vão" : " já venceu e vai"} entrar como paga${vencidas > 1 ? "s" : ""}.` : "")
    + "\n\nNotas sem vencimento (à vista) ficam de fora.";
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn" disabled={rodando} onClick={() => { if (confirm(pergunta)) iniciar(async () => setR(await lancarTodasEmBoletos(chaves))); }}>
        {rodando ? "Lançando…" : `Lançar todas em Boletos (${chaves.length})`}
      </button>
      <Msg r={r} />
    </span>
  );
}
