"use client";
// Compras › Notas fiscais: anexar os XML e conferir cada nota (chegou, não recebi, nome do fornecedor, lançar em Boletos).
import { useActionState, useState, useSyncExternalStore, useTransition } from "react";
import { ehBonificacao, ehRemessa, notaAVista, precisaAtencao, semCusto } from "@/lib/conferirNotas";
import type { ItemNota } from "@/lib/nfe";
import type { BoletoDaNota } from "@/lib/notas";
import { AnexosBoleto } from "@/components/AnexosBoleto";
import type { Boleto } from "@/lib/dados";
import { enviarXml, lancarComVencimentos, lancarEmBoletos, enviarParaPlanilha, marcarAVista, marcarBonificacao, marcarCancelada, lancarTodasEmBoletos, marcarSituacao, nomearFornecedor, verItensDaNota, type Resposta } from "@/app/(sistema)/compras/notas/acoes";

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
  situacao: "pendente" | "chegou" | "nao_recebida"; achado: string | null; dias: number; cancelada?: boolean; completa?: boolean; chegouEm?: string | null; boletos?: BoletoDaNota[]; vencSugerido?: string | null; prazo?: number | null;
  /** desconto do fornecedor no boleto (a nota vale valor − desconto) */ desconto?: number;
};

const brl = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (iso: string) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
const cnpjTxt = (c: string) => (c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : c);

/** Etiqueta da situação da nota: [classe da etiqueta, texto]. */
function situacaoDe(n: NotaCartao): [string, string] {
  return n.cancelada ? ["p-mute", "Nota cancelada"]
    : ehBonificacao(n) ? ["p-ok", "Bonificação · não se paga"]
    : ehRemessa(n) ? ["p-mute", "Remessa (comodato, vasilhame…) · não é compra"]
    : n.achado ? ["p-ok", n.achado]
    : n.situacao === "nao_recebida" ? ["p-mute", "Marcada como não recebida"]
    : n.situacao === "chegou" && n.completa === false ? ["p-warn", `Chegou${n.chegouEm ? " em " + br(n.chegouEm).slice(0, 5) : ""} · o boleto entra sozinho quando a Receita mandar a nota completa`]
    : n.situacao === "chegou" && notaAVista(n) ? ["p-ok", `Chegou${n.chegouEm ? " em " + br(n.chegouEm).slice(0, 5) : ""} · paga à vista (${n.formas.join(", ").toLowerCase()})`]
    : n.situacao === "chegou" && !n.parcelas.length ? ["p-warn", `Chegou${n.chegouEm ? " em " + br(n.chegouEm).slice(0, 5) : ""} · informe o vencimento do boleto`]
    : n.situacao === "chegou" ? ["p-warn", `Chegou${n.chegouEm ? " em " + br(n.chegouEm).slice(0, 5) : ""} · falta lançar em Boletos`]
    : n.dias <= 1 ? ["p-warn", n.dias === 0 ? "Emitida hoje · chegou?" : "Emitida ontem · chegou?"]
    : ["p-bad", `Emitida há ${n.dias} dias e não lançada`];
}
/** Etiqueta curta, para a lista e a grade pequena. */
function situacaoCurta(n: NotaCartao, mini = false): string {
  return n.cancelada ? "Cancelada" : ehBonificacao(n) ? "Bonificação" : ehRemessa(n) ? "Remessa" : n.achado ? "Lançada" : n.situacao === "nao_recebida" ? "Não recebida"
    : n.situacao === "chegou" && n.completa === false ? "Chegou · aguarda nota" : n.situacao === "chegou" && notaAVista(n) ? "Chegou · à vista" : n.situacao === "chegou" && !n.parcelas.length ? "Falta vencimento" : n.situacao === "chegou" ? "Falta boleto" : n.dias <= 1 ? "Chegou?" : mini ? `Sem lançar · ${n.dias}d` : `${n.dias} dias sem lançar`;
}
/** Boleto da nota no formato da tela de Boletos (só o que o "Corrigir lançamento" usa). */
const paraBoleto = (b: BoletoDaNota): Boleto => ({ ...b, pagarEm: b.vencimento, status: b.pago ? "Pago" : "A vencer", conta: "", competencia: "", anexos: 0 });
const tituloDe = (n: NotaCartao) => n.nome ?? (n.fantasia || n.emitente);
const corDe = (tipo: string) => (tipo === "p-ok" ? "var(--ok)" : tipo === "p-bad" ? "var(--bad)" : tipo === "p-warn" ? "#f59e0b" : "var(--line)");

/** Condições de pagamento mais comuns (dias depois da emissão). */
const CONDICOES = [
  { rotulo: "7 dias", dias: [7] }, { rotulo: "14 dias", dias: [14] }, { rotulo: "21 dias", dias: [21] }, { rotulo: "28 dias", dias: [28] },
  { rotulo: "30 dias", dias: [30] }, { rotulo: "14/28", dias: [14, 28] }, { rotulo: "28/35", dias: [28, 35] }, { rotulo: "28/35/42", dias: [28, 35, 42] },
];
const maisDias = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

export function CartaoNota({ n, fornecedores }: { n: NotaCartao; fornecedores: string[] }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [nome, setNome] = useState("");
  const [rodando, iniciar] = useTransition();
  const fazer = (f: () => Promise<Resposta>) => iniciar(async () => setR(await f()));
  const [data, setData] = useState<string | null>(null); // escolhendo a data do "Chegou"
  // Só lança junto quando a nota tem boleto, ainda não chegou e não aparece lançada em lugar nenhum
  const vaiLancar = n.parcelas.length > 0 && n.situacao === "pendente" && !n.achado && !n.cancelada && !semCusto(n);
  // Nota completa sem duplicatas no XML (o fornecedor não informou o vencimento): deixa informar na mão
  const semVencimento = !n.parcelas.length && !notaAVista(n) && !semCusto(n) && !n.achado && !n.cancelada && n.situacao !== "nao_recebida";
  const [venc, setVenc] = useState<string[] | null>(null); // escolhendo a condição de pagamento (datas das parcelas)
  const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

  const [tipo, texto] = situacaoDe(n);
  const titulo = tituloDe(n);
  const [corrigindo, setCorrigindo] = useState(false); // corrigir os boletos da nota aqui mesmo

  return (
    <div style={{ border: "1px solid var(--line)", borderLeft: `4px solid ${corDe(tipo)}`, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
        <b style={{ flex: 1, minWidth: 0, fontSize: 15, overflowWrap: "anywhere" }}>{titulo}</b>
        <b style={{ whiteSpace: "nowrap", fontSize: 15 }}>{brl(n.valor - (n.desconto ?? 0))}</b>
      </div>
      {(n.desconto ?? 0) > 0 && <div style={{ fontSize: 12.5, color: "var(--ok)", fontWeight: 600 }}>Nota {brl(n.valor)} · desconto do fornecedor no boleto {brl(n.desconto!)}</div>}
      <div className="sub2">NF {Number(n.numero).toLocaleString("pt-BR")} · emitida {br(n.emissao)}{n.completa === false ? " · da Receita" : ` · ${n.itens} ${n.itens === 1 ? "item" : "itens"}`}</div>
      <div className="sub2" style={{ fontSize: 12 }}>{n.emitente} · CNPJ {cnpjTxt(n.cnpj)}</div>
      {n.completa !== false && n.itens > 0 && <ItensDaNota chave={n.chave} qtd={n.itens} />}
      <div style={{ fontSize: 13 }}>
        {n.parcelas.length
          ? <>Boleto{n.parcelas.length > 1 ? ` em ${n.parcelas.length}x` : ""}: {n.parcelas.map((p) => `${br(p.vencimento).slice(0, 5)} ${brl(p.valor)}`).join(" · ")}</>
          : n.completa === false ? <span className="sub2">Aguardando o XML completo da Receita (as parcelas chegam na próxima busca)</span>
          : notaAVista(n) ? <span className="sub2">Paga à vista · {n.formas.join(", ").toLowerCase()}</span>
          : <span className="sub2">Boleto sem vencimento no XML{n.formas.length ? ` (${n.formas.join(", ").toLowerCase()})` : ""}</span>}
      </div>
      <span className={"pill " + tipo} style={{ alignSelf: "flex-start" }}>{texto}</span>
      {!!n.boletos?.length && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 13 }}>
            <b>Como foi lançada:</b> {n.boletos.map((b) => `${br(b.vencimento).slice(0, 5)} ${brl(b.valor)} (${b.forma.toLowerCase()}${b.pago ? ", pago" : ""})`).join(" · ")}
          </div>
          <button className="btn-sec" style={{ alignSelf: "flex-start" }} onClick={() => setCorrigindo((x) => !x)}>{corrigindo ? "Fechar" : n.boletos.length > 1 ? "✏️ Corrigir boletos" : "✏️ Corrigir boleto"}</button>
          {corrigindo && n.boletos.map((b, k) => (
            <div key={b.id} style={{ background: "#fff7ed", borderRadius: 10, padding: 8 }}>
              {n.boletos!.length > 1 && <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{k + 1}ª parcela · {br(b.vencimento)} · {brl(b.valor)}</div>}
              <AnexosBoleto b={paraBoleto(b)} so="corrigir" />
            </div>
          ))}
        </div>
      )}

      {!n.nome && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input list="fornecedores-lista" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome na sua planilha (ex.: COCA COLA)"
            style={{ flex: "1 1 180px", minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px" }} />
          <button className="btn-sec" disabled={rodando || !nome.trim()} onClick={() => fazer(() => nomearFornecedor(n.cnpj, nome))}>Salvar nome</button>
          <datalist id="fornecedores-lista">{fornecedores.map((f) => <option key={f} value={f} />)}</datalist>
        </div>
      )}

      {n.situacao === "chegou" && n.chegouEm && data === null && (
        <div className="sub2" style={{ fontSize: 12.5 }}>Chegou em {br(n.chegouEm)} · <button className="lnk" style={{ background: "none", border: 0, padding: 0, color: "var(--brand2)", fontWeight: 600, cursor: "pointer" }} onClick={() => setData(n.chegouEm!)}>mudar data</button></div>
      )}
      {data !== null && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", background: "#fff7ed", borderRadius: 10, padding: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Em que dia chegou? <small className="sub2">(nota emitida em {br(n.emissao)})</small></span>
          <input type="date" value={data} max={hojeSP()} onChange={(e) => setData(e.target.value)}
            style={{ minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "4px 8px" }} />
          <button className="btn" disabled={rodando || !data} onClick={() => { const d = data; setData(null); fazer(() => marcarSituacao(n.chave, "chegou", d, vaiLancar)); }}>Confirmar</button>
          <button className="btn-sec" disabled={rodando} onClick={() => setData(null)}>Cancelar</button>
          {vaiLancar && <span className="sub2" style={{ fontSize: 12, flexBasis: "100%" }}>Ao confirmar, {n.parcelas.length > 1 ? `as ${n.parcelas.length} parcelas vão` : "o boleto vai"} para Boletos ({n.parcelas.map((p) => br(p.vencimento).slice(0, 5)).join(", ")}).</span>}
        </div>
      )}
      {semVencimento && venc === null && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="sub2" style={{ fontSize: 12.5 }}>{n.completa === false ? "Por enquanto só veio o resumo da Receita (sem os boletos). Pode esperar a nota completa ou informar agora:" : "O fornecedor não colocou os boletos no XML. Como foi o pagamento?"}</span>
          <button className="btn" disabled={rodando} onClick={() => setVenc(n.vencSugerido ? [n.vencSugerido] : [])}>Escolher condição</button>
        </div>
      )}
      {venc !== null && <EscolherCondicao chave={n.chave} valor={n.valor} emissao={n.emissao} inicio={venc} sugestao={n.vencSugerido ? { data: n.vencSugerido, prazo: n.prazo ?? 0 } : null} fechar={(x) => { setVenc(null); if (x) setR(x); }} />}
      {!n.achado && !n.cancelada && !semCusto(n) && data === null && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {n.situacao !== "chegou" && n.situacao !== "nao_recebida" && <button className="btn-sec" disabled={rodando} onClick={() => setData(n.emissao && n.emissao <= hojeSP() ? n.emissao : hojeSP())}>✓ Chegou</button>}
          {n.situacao === "chegou" && <button className="btn-sec" disabled={rodando} onClick={() => setData(n.chegouEm ?? hojeSP())}>Mudar data</button>}
          {n.situacao !== "nao_recebida" && n.parcelas.length > 0 && <button className="btn" disabled={rodando} onClick={() => fazer(() => lancarEmBoletos(n.chave))}>Lançar em Boletos</button>}
          {n.situacao !== "nao_recebida" && <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarSituacao(n.chave, "nao_recebida"))}>Não recebi</button>}
          {n.situacao !== "pendente" && <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarSituacao(n.chave, "pendente"))}>Desfazer</button>}
          <button className="btn-sec" disabled={rodando} style={{ color: "var(--bad)" }}
            onClick={() => { if (confirm(`Dar baixa na NF ${n.numero} como CANCELADA? Ela sai das pendências e não entra em Compras nem em Boletos.`)) fazer(() => marcarCancelada(n.chave, true)); }}>Nota cancelada</button>
          <button className="btn-sec" disabled={rodando}
            onClick={() => { if (confirm(`A NF ${n.numero} é BONIFICAÇÃO (mercadoria grátis, não se paga)? Ela sai das pendências e não entra em Boletos nem nas compras.`)) fazer(() => marcarBonificacao(n.chave, true)); }}>🎁 Bonificação</button>
        </div>
      )}
      {semCusto(n) && !n.cancelada && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarBonificacao(n.chave, false))}>{ehRemessa(n) ? "É compra (desfazer)" : "Não é bonificação"}</button>
        </div>
      )}
      {n.cancelada && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="btn-sec" disabled={rodando} onClick={() => fazer(() => marcarCancelada(n.chave, false))}>Não está cancelada</button>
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

/** "Enviar para a planilha": as notas que chegaram no mês vão para a BASE DE NOTAS e a aba SEMANA (sem duplicar). */
export function EnviarParaPlanilha({ chaves, mes }: { chaves: string[]; mes: string }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [rodando, iniciar] = useTransition();
  if (!chaves.length) return null;
  const pergunta = `Conferir as ${chaves.length} nota${chaves.length > 1 ? "s" : ""} de ${mes} que chegaram e mandar para a planilha de Compras as que ainda não estão lá?\n\nO que já foi lançado à mão na planilha não é repetido nem apagado.`;
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn-sec" disabled={rodando} onClick={() => { if (confirm(pergunta)) iniciar(async () => setR(await enviarParaPlanilha(chaves))); }}>
        {rodando ? "Enviando…" : "Enviar para a planilha"}
      </button>
      <Msg r={r} />
    </span>
  );
}

// ---- Jeito de ver as notas: lista, grade média (cartões completos) ou grade pequena. O site lembra a escolha no aparelho. ----
type Modo = "lista" | "media" | "pequena";
const CHAVE_MODO = "se-notas-visualizacao";
const assinar = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener(CHAVE_MODO, cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener(CHAVE_MODO, cb); }; };
const lerModo = (): Modo => { const m = localStorage.getItem(CHAVE_MODO); return m === "lista" || m === "pequena" ? m : "media"; };
const trocarModo = (m: Modo) => { localStorage.setItem(CHAVE_MODO, m); window.dispatchEvent(new Event(CHAVE_MODO)); };

const ICONES: Record<Modo, React.ReactNode> = {
  lista: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>,
  media: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></svg>,
  pequena: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h4v4H3zM10 3h4v4h-4zM17 3h4v4h-4zM3 10h4v4H3zM10 10h4v4h-4zM17 10h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4z" /></svg>,
};

export function ListaNotas({ notas: todas, fornecedores, vazio }: { notas: NotaCartao[]; fornecedores: string[]; vazio: string }) {
  const modo = useSyncExternalStore(assinar, lerModo, () => "media" as Modo);
  const [aberta, setAberta] = useState<string | null>(null);
  // Filtro rápido: todas, não lançadas (pedem ação) ou lançadas (já em Boletos/planilha, ou chegou à vista)
  const [filtro, setFiltro] = useState<"todas" | "nao" | "sim" | "outras">("todas");
  const naoLanc = todas.filter((n) => precisaAtencao(n));
  const outras = todas.filter((n) => n.cancelada || n.situacao === "nao_recebida");
  const lanc = todas.filter((n) => !precisaAtencao(n) && !n.cancelada && n.situacao !== "nao_recebida");
  const notas = filtro === "nao" ? naoLanc : filtro === "sim" ? lanc : filtro === "outras" ? outras : todas;
  const misturado = [naoLanc, lanc, outras].filter((g) => g.length).length > 1;
  const alternar = (c: string) => setAberta(aberta === c ? null : c);
  const cheia = (n: NotaCartao) => <div key={n.chave + "-aberta"} style={{ gridColumn: "1 / -1" }}><CartaoNota n={n} fornecedores={fornecedores} /></div>;

  return (
    <div className="cb" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: misturado || filtro !== "todas" ? "space-between" : "flex-end" }}>
      {(misturado || filtro !== "todas") && (
        <div className="seg" role="group" aria-label="Filtrar notas">
          {([["todas", "Todas", todas.length], ["nao", "Não lançadas", naoLanc.length], ["sim", "Lançadas", lanc.length], ["outras", "Canceladas/não recebidas", outras.length]] as const)
            .filter(([k, , q]) => k === "todas" || q > 0 || filtro === k)
            .map(([k, rot, q]) => (
              <button key={k} type="button" className={filtro === k ? "on" : ""} aria-pressed={filtro === k} onClick={() => { setFiltro(k); setAberta(null); }}>{rot} ({q})</button>
            ))}
        </div>
      )}
      <div className="seg" role="group" aria-label="Jeito de ver as notas">
        {(["lista", "media", "pequena"] as Modo[]).map((m) => (
          <button key={m} type="button" title={m === "lista" ? "Lista" : m === "media" ? "Grade média" : "Grade pequena"} className={modo === m ? "on" : ""} onClick={() => trocarModo(m)} aria-pressed={modo === m}>
            {ICONES[m]}{m === "lista" ? "Lista" : m === "media" ? "Média" : "Pequena"}
          </button>
        ))}
      </div>
      </div>

      {notas.length === 0 && <p className="sub2" style={{ margin: 0 }}>{todas.length ? "Nenhuma nota nesse filtro." : vazio}</p>}

      {modo === "media" && notas.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
          {notas.map((n) => <CartaoNota key={n.chave} n={n} fornecedores={fornecedores} />)}
        </div>
      )}

      {modo === "pequena" && notas.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
          {notas.flatMap((n) => {
            const [tipo] = situacaoDe(n);
            const mini = (
              <button key={n.chave} type="button" onClick={() => alternar(n.chave)} aria-expanded={aberta === n.chave}
                style={{ textAlign: "left", background: aberta === n.chave ? "#fff7ed" : "var(--card)", border: "1px solid var(--line)", borderLeft: `4px solid ${corDe(tipo)}`, borderRadius: 10, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 3, cursor: "pointer", font: "inherit", color: "inherit", minWidth: 0 }}>
                <b style={{ fontSize: 13, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflowWrap: "anywhere" }}>{tituloDe(n)}</b>
                <b style={{ fontSize: 14 }}>{brl(n.valor - (n.desconto ?? 0))}</b>
                <span className="sub2" style={{ fontSize: 11.5 }}>NF {numeroDe(n)} · {br(n.emissao).slice(0, 5)}</span>
                <span className={"pill " + tipo} style={{ fontSize: 11, alignSelf: "flex-start", maxWidth: "100%", whiteSpace: "normal" }}>{situacaoCurta(n, true)}</span>
              </button>
            );
            return aberta === n.chave ? [mini, cheia(n)] : [mini];
          })}
        </div>
      )}

      {modo === "lista" && notas.length > 0 && (
        <div style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
          {notas.map((n, i) => {
            const [tipo] = situacaoDe(n);
            return (
              <div key={n.chave} style={{ borderTop: i ? "1px solid var(--line)" : 0 }}>
                <button type="button" onClick={() => alternar(n.chave)} aria-expanded={aberta === n.chave}
                  style={{ width: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 12px", padding: "9px 12px", border: 0, borderLeft: `4px solid ${corDe(tipo)}`, background: aberta === n.chave ? "#fff7ed" : "var(--card)", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer" }}>
                  <span className="sub2" style={{ width: 44, fontSize: 12.5 }}>{br(n.emissao).slice(0, 5)}</span>
                  <b style={{ flex: "1 1 160px", minWidth: 0, fontSize: 13.5, overflowWrap: "anywhere" }}>{tituloDe(n)}</b>
                  <span className="sub2" style={{ fontSize: 12.5 }}>NF {numeroDe(n)}</span>
                  <b style={{ whiteSpace: "nowrap", minWidth: 96, textAlign: "right" }}>{brl(n.valor - (n.desconto ?? 0))}</b>
                  <span className={"pill " + tipo} style={{ fontSize: 11.5 }}>{situacaoCurta(n)}</span>
                </button>
                {aberta === n.chave && <div style={{ padding: 10, background: "#fffaf5" }}><CartaoNota n={n} fornecedores={fornecedores} /></div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
const numeroDe = (n: NotaCartao) => Number(n.numero).toLocaleString("pt-BR");

/** Escolha da condição de pagamento de uma nota sem boletos no XML: botões prontos (28 dias, 14/28...), datas à mão ou à vista. */
export function EscolherCondicao({ chave, valor, emissao, inicio, sugestao, fechar }: {
  chave: string; valor: number; emissao: string; inicio: string[]; sugestao: { data: string; prazo: number } | null; fechar: (r: Resposta | null) => void;
}) {
  const txt = (v: number) => v.toFixed(2).replace(".", ",");
  const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
  /** Divide o total igual entre n parcelas (centavos que sobram na última). */
  const iguais = (n: number, tot = valor) => { const c = Math.floor((tot / n) * 100) / 100; return Array.from({ length: n }, (_, i) => txt(i === n - 1 ? Math.round((tot - c * (n - 1)) * 100) / 100 : c)); };
  const [linhas, setLinhas] = useState<{ venc: string; valor: string }[]>(
    (inicio.length ? inicio : [""]).map((v, i, a) => ({ venc: v, valor: iguais(a.length)[i] })));
  const [totalTxt, setTotalTxt] = useState(txt(valor)); // total a pagar nos boletos (menor que a nota se houve desconto)
  const total = num(totalTxt) || 0;
  const [rodando, iniciar] = useTransition();
  const fazer = (f: () => Promise<Resposta>) => iniciar(async () => fechar(await f()));
  const soma = linhas.reduce((t, l) => t + (num(l.valor) || 0), 0);
  /** Mudou o valor de uma parcela: as parcelas DEPOIS dela dividem igualmente o que falta para fechar o valor da nota
   *  (ex.: nota de 300, 1ª = 50 → 2ª e 3ª = 125 cada). As de antes não mudam. */
  const mudarValor = (i: number, t: string) => {
    const depois = linhas.length - 1 - i;
    if (depois <= 0) {
      // Última parcela (ou boleto único): o total dos boletos passa a ser a soma (ex.: boleto com desconto)
      const nova = linhas.map((x, k) => (k === i ? { ...x, valor: t } : x));
      setLinhas(nova); setTotalTxt(txt(nova.reduce((tot, y) => tot + (num(y.valor) || 0), 0))); return;
    }
    const ate = linhas.reduce((tot, y, j) => tot + (j < i ? num(y.valor) || 0 : j === i ? num(t) || 0 : 0), 0);
    const falta = Math.round((total - ate) * 100) / 100;
    const cada = Math.floor((falta / depois) * 100) / 100;
    setLinhas(linhas.map((x, k) => k === i ? { ...x, valor: t }
      : k > i && falta > 0 ? { ...x, valor: txt(k === linhas.length - 1 ? Math.round((falta - cada * (depois - 1)) * 100) / 100 : cada) } : x));
  };
  const usar = (datas: string[]) => setLinhas(datas.map((v, i) => ({ venc: v, valor: iguais(datas.length, total || valor)[i] })));
  const campo = { minHeight: 34, border: "1px solid var(--line)", borderRadius: 8, padding: "3px 8px" } as const;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, background: "#fff7ed", borderRadius: 10, padding: 10 }}>
      <b style={{ fontSize: 13 }}>Condição de pagamento · {brl(valor)}</b>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {CONDICOES.map((c) => {
          const datas = c.dias.map((d) => maisDias(emissao, d));
          const on = datas.join() === linhas.map((l) => l.venc).join();
          return <button key={c.rotulo} type="button" className={on ? "btn" : "btn-sec"} style={{ minHeight: 32, padding: "4px 10px" }} onClick={() => usar(datas)}>{c.rotulo}</button>;
        })}
        <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }} disabled={rodando} onClick={() => fazer(() => marcarAVista(chave))}>À vista</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="sub2" style={{ fontSize: 12 }}>Vencimento e valor de cada boleto. Mudou o valor de uma parcela? As seguintes dividem sozinhas o que falta para fechar a nota.</span>
        {linhas.map((l, i) => (
          <span key={i} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, minWidth: 22, fontWeight: 600 }}>{i + 1}ª</span>
            <input type="date" value={l.venc} aria-label={`Vencimento da parcela ${i + 1}`} onChange={(e) => setLinhas(linhas.map((x, k) => (k === i ? { ...x, venc: e.target.value } : x)))} style={{ ...campo, width: 138, padding: "3px 6px" }} />
            <input inputMode="decimal" value={l.valor} aria-label={`Valor da parcela ${i + 1}`} onChange={(e) => mudarValor(i, e.target.value)} style={{ ...campo, width: 78, padding: "3px 6px" }} />
          </span>
        ))}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }}
            onClick={() => { const ult = linhas.at(-1)!.venc; setLinhas([...linhas, { venc: ult ? maisDias(ult, 7) : "", valor: "" }]); }}>+ Parcela</button>
          {linhas.length > 1 && <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }} onClick={() => setLinhas(linhas.slice(0, -1))}>− Parcela</button>}
          <button type="button" className="btn-sec" style={{ minHeight: 32, padding: "4px 10px" }} onClick={() => setLinhas(linhas.map((l, i) => ({ ...l, valor: iguais(linhas.length, total || valor)[i] })))}>Dividir igual</button>
        </div>
        <label style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13, marginTop: 4 }}>
          <b>Total dos boletos</b>
          <input inputMode="decimal" value={totalTxt} aria-label="Total dos boletos" style={{ ...campo, width: 100, padding: "3px 6px" }}
            onChange={(ev) => { setTotalTxt(ev.target.value); const t = num(ev.target.value); if (t > 0) setLinhas(linhas.map((l, i) => ({ ...l, valor: iguais(linhas.length, t)[i] }))); }} />
        </label>
        {valor - total > 0.005 && <span style={{ fontSize: 12.5, color: "var(--ok)", fontWeight: 600 }}>Desconto do fornecedor no boleto: {brl(valor - total)}</span>}
        {total - valor > 0.005 && <span style={{ fontSize: 12.5, color: "var(--bad)", fontWeight: 600 }}>Boletos {brl(total - valor)} acima do valor da nota</span>}
        {Math.abs(soma - total) > 0.05 && <span style={{ fontSize: 12, color: "var(--bad)", fontWeight: 600 }}>As parcelas somam {brl(soma)}, mas o total dos boletos é {brl(total)}</span>}
      </div>
      {sugestao && linhas.length === 1 && linhas[0].venc === sugestao.data && <span className="sub2" style={{ fontSize: 12 }}>Sugestão pelo prazo de costume desse fornecedor ({sugestao.prazo} dias). Confira no boleto.</span>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button className="btn" disabled={rodando || linhas.some((l) => !l.venc || !(num(l.valor) > 0))}
          onClick={() => fazer(() => lancarComVencimentos(chave, linhas.map((l) => l.venc), linhas.map((l) => num(l.valor))))}>Lançar em Boletos</button>
        <button className="btn-sec" disabled={rodando} onClick={() => fechar(null)}>Cancelar</button>
      </div>
    </div>
  );
}

/** "Ver itens": abre a lista de produtos da nota, lida do XML só quando você toca. */
function ItensDaNota({ chave, qtd }: { chave: string; qtd: number }) {
  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState<ItemNota[] | null>(null);
  const [erro, setErro] = useState("");
  const [rodando, iniciar] = useTransition();
  const qtdTxt = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const abrir = () => {
    setAberto(!aberto);
    if (!itens && !aberto) iniciar(async () => { const x = await verItensDaNota(chave); if (x.ok) setItens(x.itens); else setErro(x.texto); });
  };
  return (
    <div>
      <button type="button" onClick={abrir} aria-expanded={aberto}
        style={{ background: "none", border: 0, padding: 0, color: "var(--brand2)", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
        {aberto ? "▾ Esconder itens" : `▸ Ver itens (${qtd})`}
      </button>
      {aberto && (
        <div style={{ marginTop: 6, border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden", fontSize: 13 }}>
          {rodando && <div className="sub2" style={{ padding: 8 }}>Abrindo a nota…</div>}
          {erro && <div style={{ padding: 8, color: "var(--bad)", fontWeight: 600 }}>{erro}</div>}
          {itens?.map((it, i) => (
            <div key={i} style={{ padding: "6px 10px", borderTop: i ? "1px solid var(--line)" : 0, background: i % 2 ? "#fffaf5" : "var(--card)" }}>
              <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{it.descricao}</div>
              <div style={{ display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap" }}>
                <span className="sub2">{qtdTxt(it.quantidade)} {it.unidade} × {brl(it.unitario)}</span>
                <b style={{ whiteSpace: "nowrap" }}>{brl(it.total)}</b>
              </div>
            </div>
          ))}
          {itens && <div style={{ padding: "6px 10px", borderTop: "1px solid var(--line)", display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
            <span>{itens.length} {itens.length === 1 ? "item" : "itens"}</span><span>{brl(itens.reduce((t, x) => t + x.total, 0))}</span></div>}
        </div>
      )}
    </div>
  );
}

/** Notas marcadas como "Chegou" 2 dias ou mais depois da emissão: provavelmente ficou a data do clique, não a da entrega. */
export function CorrigirChegadas({ notas }: { notas: { chave: string; fornecedor: string; numero: string; valor: number; emissao: string; chegouEm: string }[] }) {
  const [datas, setDatas] = useState<Record<string, string>>(() => Object.fromEntries(notas.map((n) => [n.chave, n.emissao])));
  const [feitas, setFeitas] = useState<Record<string, string>>({});
  const [rodando, iniciar] = useTransition();
  const faltam = notas.filter((n) => !feitas[n.chave]);
  if (!notas.length) return null;
  const corrigir = (lista: typeof notas) => iniciar(async () => {
    for (const n of lista) {
      const d = datas[n.chave];
      if (!d || d === n.chegouEm) { setFeitas((f) => ({ ...f, [n.chave]: "mantida" })); continue; }
      const x = await marcarSituacao(n.chave, "chegou", d);
      setFeitas((f) => ({ ...f, [n.chave]: x.ok ? "corrigida para " + br(d) : x.texto }));
    }
  });
  return (
    <div className="card c12" style={{ border: "1px solid #fdba74" }}>
      <div className="ch"><h2>Confira o dia em que chegou ({faltam.length})</h2></div>
      <div className="cb" style={{ display: "grid", gap: 8 }}>
        <p className="sub2" style={{ margin: 0 }}>Essas notas foram marcadas como chegou 2 dias ou mais depois de emitidas. Já deixei a data da nota: ajuste se chegou em outro dia e toque em Corrigir.</p>
        {notas.map((n) => (
          <div key={n.chave} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 8 }}>
            <div style={{ flex: "1 1 200px" }}><b>{n.fornecedor}</b> · {brl(n.valor)}<div className="sub2" style={{ fontSize: 12 }}>NF {n.numero} · emitida {br(n.emissao)} · está como chegou em <b>{br(n.chegouEm)}</b></div></div>
            {feitas[n.chave] ? <span className="sub2" style={{ fontWeight: 600, color: "var(--brand2)" }}>{feitas[n.chave] === "mantida" ? "Mantida em " + br(n.chegouEm) : feitas[n.chave]}</span> : <>
              <input type="date" value={datas[n.chave] ?? ""} max={n.chegouEm} onChange={(e) => setDatas((x) => ({ ...x, [n.chave]: e.target.value }))}
                style={{ minHeight: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "4px 8px" }} aria-label={"Chegou em, " + n.fornecedor} />
              <button className="btn-sec" disabled={rodando} onClick={() => corrigir([n])}>Corrigir</button>
            </>}
          </div>
        ))}
        {faltam.length > 1 && <div><button className="btn" disabled={rodando} onClick={() => corrigir(faltam)}>{rodando ? "Corrigindo…" : `Corrigir todas (${faltam.length})`}</button></div>}
      </div>
    </div>
  );
}
