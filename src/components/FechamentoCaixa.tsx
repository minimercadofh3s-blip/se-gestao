"use client";
// Fechamento Caixa: tela guiada para lançar o fechamento do dia copiando das notinhas (fita do sistema, Cielo,
// Pix Cielo e máquina do Itaú). A foto/PDF fica aberta ao lado para copiar; o site soma as máquinas, separa os
// vales, calcula a diferença (dinheiro e cartões) e escreve os comentários no estilo das notas da planilha.
// Não usa IA e não tem custo. A foto não sai do aparelho.
// "Tirar foto e ler": o leitor grátis do celular lê as notinhas (lerFotoNotinhas) e preenche os campos, marcando
// "✓ lido" (conferido pelas somas da notinha) ou "? confira". O "recado do dia" (dinheiro, sangrias e o resto)
// preenche o dinheiro contado, as sangrias e o comentário (lerComentario). Nada é salvo sem tocar em Salvar.
import { useEffect, useMemo, useRef, useState } from "react";
import { fechamentoDoDia, salvarFechamentoCaixa } from "@/app/(sistema)/banco/acoesFechamento";
import { notaContaVariavel, notaDiferenca, notaDinheiro, notaSangria, TIPOS_SANGRIA, type Sangria } from "@/lib/fechamentoNotas";
import { brl } from "@/lib/formato";
import { ddmmaaaa } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { lerComentario, type CampoLido } from "@/lib/lerNotinhas";
import { Pill } from "./ui";

type Item = { id: number; nome: string; url: string; pdf: boolean };
type LinhaSangria = Sangria & { texto: string };

const ler = (t: string | undefined) => { const v = t?.trim() ? lerValor(t) : 0; return Number.isFinite(v) ? v : 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const n2 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** Seções na ordem das notinhas. [chave, rótulo, onde achar no papel] */
const SECOES: { id: string; titulo: string; papel: string; campos: [string, string, string?][] }[] = [
  {
    id: "sessao", titulo: "Fita do sistema", papel: "Relatório Completo de Sessão · parte de cima, em “Forma Pag.”",
    campos: [
      // Da fita só valem o total e o convênio: no caixa tudo que não é dinheiro fecha como débito, então as formas da fita não servem de comparação.
      ["s_total", "Total da sessão (venda do sistema)", "TOTAL DA SESSÃO"],
      ["s_convenio", "Convênio", "CONVENIO"], ["s_suprimento", "Suprimento", "em “Resumo Movimentação”"],
    ],
  },
  {
    id: "cielo", titulo: "Cielo", papel: "Relatório resumido por tipo de pagamento · use as linhas TOTAL",
    campos: [
      ["c_credito", "Crédito", "TOTAL de CRÉDITO"], ["c_debito", "Débito", "TOTAL de DÉBITO"], ["c_refeicao", "Refeição", "valor de REFEIÇÃO"],
      ["c_alimentacao", "Alimentação", "TOTAL de ALIMENTAÇÃO"], ["c_voucher", "Voucher", "TOTAL de VOUCHER"], ["c_total", "Total vendas (para conferir)", "TOTAL VENDAS"],
    ],
  },
  { id: "pix", titulo: "Pix Cielo", papel: "Relatório resumido Pix · em “Resumo”", campos: [["p_valor", "Valor dos pagamentos", "PAGAMENTOS"], ["p_qtd", "Quantidade", "QTDE"]] },
  {
    id: "itau", titulo: "Máquina do Itaú (Laranjinha)", papel: "Relatório resumido · deixe em branco o que não tiver",
    campos: [["l_debito", "Débito", "TOTAL de DÉBITO"], ["l_credito", "Crédito", "TOTAL de CRÉDITO"], ["l_voucher", "Voucher / vales", "TOTAL de VOUCHER"], ["l_total", "Total (para conferir)", "TOTAL no fim"]],
  },
  { id: "gaveta", titulo: "Dinheiro na gaveta", papel: "o que foi contado no fim do dia", campos: [["contado", "Dinheiro contado", ""]] },
];

/** Fica dentro do Fluxo de caixa: `fechar` volta para a tabela do mês. */
export function FechamentoCaixa({ hoje, dia, fechar }: { hoje: string; dia?: string; fechar: () => void }) {
  const [data, setData] = useState(dia ?? hoje);
  const [v, setV] = useState<Record<string, string>>({});
  const [sangrias, setSangrias] = useState<LinhaSangria[]>([]);
  const [itens, setItens] = useState<Item[]>([]);
  const [aberto, setAberto] = useState<number | null>(null);
  const [jaTem, setJaTem] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [fim, setFim] = useState<{ aviso: string; dif: number } | null>(null);
  const [lidos, setLidos] = useState<Record<string, CampoLido>>({});
  // Checks do dono: cada valor lido pela foto que ele já bateu com a notinha.
  const [conferidos, setConferidos] = useState<Record<string, boolean>>({});
  const [leitura, setLeitura] = useState<{ lendo: string; achou: string[]; avisos: string[]; sangriaFita: number | null } | null>(null);
  const [recado, setRecado] = useState("");
  const [recadoMsg, setRecadoMsg] = useState("");
  const proximo = useRef(1);
  const camera = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let vivo = true;
    fechamentoDoDia(data).then((r) => vivo && setJaTem(!!r?.temVenda)).catch(() => {});
    return () => { vivo = false; };
  }, [data]);

  function adicionar(lista: FileList | null) {
    if (!lista?.length) return;
    const arquivos = Array.from(lista);
    const novos = arquivos.map((f) => ({ id: proximo.current++, nome: f.name, url: URL.createObjectURL(f), pdf: f.type === "application/pdf" }));
    setItens((x) => [...x, ...novos]);
    setAberto((a) => a ?? novos[0].id);
    void lerArquivos(arquivos);
  }

  /** Lê as notinhas de cada foto/PDF e preenche os campos que ainda estão vazios (ou que vieram de outra leitura). */
  async function lerArquivos(arquivos: File[]) {
    const { lerFotoNotinhas } = await import("@/lib/ocrNotinhas");
    for (const f of arquivos) {
      setLeitura((l) => ({ achou: l?.achou ?? [], avisos: l?.avisos ?? [], sangriaFita: l?.sangriaFita ?? null, lendo: "Preparando a foto…" }));
      try {
        const r = await lerFotoNotinhas(f, (msg) => setLeitura((l) => (l ? { ...l, lendo: msg } : l)), (tsv, largura) => {
          // Guarda o que o celular leu, para mandar ao suporte se a leitura vier errada (só números das notinhas).
          lidoBruto.current.push(`#SEG ${f.type || "?"} ${Math.round(f.size / 1024)}KB largura=${largura} ${navigator.userAgent.slice(0, 90)}\n${tsv}`);
        });
        const fmt = (k: string, x: CampoLido) => (k === "p_qtd" ? String(x.valor) : n2(x.valor));
        setV((atual) => {
          const novo = { ...atual };
          for (const [k, x] of Object.entries(r.campos)) if (!atual[k]?.trim() || lidosRef.current[k]) novo[k] = fmt(k, x);
          return novo;
        });
        setLidos((l) => ({ ...l, ...r.campos }));
        setConferidos((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !(k in r.campos))));
        setLeitura((l) => ({
          lendo: "", sangriaFita: r.sangriaFita ?? l?.sangriaFita ?? null,
          achou: [...new Set([...(l?.achou ?? []), ...r.achou])],
          // Aviso de "não achei a notinha X" só vale se nenhuma foto teve aquela notinha.
          avisos: [...(l?.avisos ?? []).filter((a) => !r.achou.some((n) => a.includes(`"${n}"`))), ...r.avisos.filter((a) => !(l?.achou ?? []).some((n) => a.includes(`"${n}"`)))],
        }));
      } catch (e) {
        console.warn("leitura das notinhas falhou", e);
        setLeitura((l) => ({ achou: l?.achou ?? [], sangriaFita: l?.sangriaFita ?? null, lendo: "", avisos: [...(l?.avisos ?? []), `Não consegui ler "${f.name}". A foto continua aberta para você copiar.`] }));
      }
    }
  }
  const lidoBruto = useRef<string[]>([]);
  const [copiado, setCopiado] = useState("");
  async function copiarLido() {
    const txt = lidoBruto.current.join("\n");
    try { await navigator.clipboard.writeText(txt); setCopiado("Copiado! Agora cole na conversa com o Claude."); }
    catch { setCopiado("Não consegui copiar sozinho. Segure o dedo no texto abaixo, toque em Selecionar tudo e Copiar."); }
  }
  const lidosRef = useRef(lidos);
  useEffect(() => { lidosRef.current = lidos; }, [lidos]);

  /** Recado do dia: "dinheiro 650, sangria 50 gás, a Irene paga amanhã 22,89". */
  function usarRecado() {
    const r = lerComentario(recado);
    if (r.contado != null) setV((x) => ({ ...x, contado: n2(r.contado!) }));
    if (r.sangrias.length) setSangrias(r.sangrias.map((x) => ({ ...x, texto: n2(x.valor) })));
    if (r.resto) setV((x) => ({ ...x, comentario: r.resto }));
    const partes = [
      r.contado != null ? `dinheiro ${brl(r.contado)}` : "",
      r.sangrias.length ? `${r.sangrias.length} sangria${r.sangrias.length > 1 ? "s" : ""} (${brl(r.sangrias.reduce((s, x) => s + x.valor, 0))})` : "",
      r.resto ? "comentário" : "",
    ].filter(Boolean);
    setRecadoMsg((partes.length ? "Preenchi: " + partes.join(", ") + "." : "Não achei dinheiro nem sangria no recado.")
      + (r.naoEntendi.length ? ` Não entendi: "${r.naoEntendi.join("\", \"")}" — preencha à mão.` : "")
      + (r.sangrias.some((x) => x.tipo === "duvida") ? " Escolha o tipo das sangrias marcadas como \"Não sei ainda\"." : ""));
  }

  const c = useMemo(() => {
    const g = (k: string) => ler(v[k]);
    const sangria = r2(sangrias.reduce((s, x) => s + x.valor, 0));
    const contaVariavel = r2(sangrias.filter((x) => x.tipo === "conta_variavel").reduce((s, x) => s + x.valor, 0));
    const valesCielo = r2(g("c_refeicao") + g("c_alimentacao") + g("c_voucher"));
    const somaCielo = r2(g("c_credito") + g("c_debito") + valesCielo);
    const somaItau = r2(g("l_debito") + g("l_credito") + g("l_voucher"));
    const dinheiro = r2(g("contado") - g("s_suprimento"));
    const debito = r2(g("c_debito") + g("l_debito")), credito = r2(g("c_credito") + g("l_credito"));
    const alimentacao = r2(valesCielo + g("l_voucher")), pix = g("p_valor"), convenio = g("s_convenio"), venda = g("s_total");
    const conferido = r2(dinheiro + debito + credito + alimentacao + convenio + pix);
    const sistemaCartoes = null;
    const maquinas = r2(somaCielo + pix + somaItau);
    const sisDin = null;
    return {
      g, sangria, contaVariavel, valesCielo, somaCielo, somaItau, dinheiro, debito, credito, alimentacao, pix, convenio, venda, conferido,
      dif: r2(conferido + sangria - venda), sistemaCartoes, maquinas, sisDin,
      checaCielo: v.c_total?.trim() ? r2(g("c_total") - somaCielo) : null,
      checaItau: v.l_total?.trim() ? r2(g("l_total") - somaItau) : null,
    };
  }, [v, sangrias]);

  function notas() {
    const d = ddmm(data), g = c.g;
    const partes = (l: [number, string][]) => l.filter(([x]) => x > 0).map(([x, t]) => `- R$ ${n2(x)} – ${t}`);
    const junta = (titulo: string, total: number, l: [number, string][]) => {
      const p = partes(l);
      return p.length > 1 ? `${titulo} ${d} (total R$ ${n2(total)}):\n${p.join("\n")}` : p.length ? `${titulo} ${d} – ${p[0].replace(/^- /, "")}` : "";
    };
    const sis = [["Convênio", "s_convenio"]]
      .filter(([, k]) => g(k) > 0).map(([r, k]) => `${r} ${n2(g(k))}`).join(" | ");
    return {
      venda_sistema: `Venda do sistema ${d} – Relatório Completo de Sessão: R$ ${n2(c.venda)}` + (sis ? "\n" + sis : "") + (g("s_suprimento") ? `\nSuprimento de R$ ${n2(g("s_suprimento"))} (não é venda).` : ""),
      dinheiro: v.contado?.trim() ? notaDinheiro(data, g("contado"), g("s_suprimento"), c.sisDin, c.sangria) : "",
      debito: junta("Débito", c.debito, [[g("c_debito"), "máquina Cielo"], [g("l_debito"), "máquina do Itaú (Laranjinha)"]]),
      credito: junta("Crédito", c.credito, [[g("c_credito"), "máquina Cielo"], [g("l_credito"), "máquina do Itaú (Laranjinha)"]]),
      alimentacao: junta("Alimentação", c.alimentacao, [[g("c_refeicao"), "refeição na Cielo"], [g("c_alimentacao"), "alimentação na Cielo"], [g("c_voucher"), "voucher na Cielo"], [g("l_voucher"), "vales na máquina do Itaú (Laranjinha)"]])
        + (c.somaCielo ? `\nCielo total vendas (cartões + voucher): R$ ${n2(c.somaCielo)}.` : ""),
      convenio: c.convenio ? `Convênio ${d} – conforme fechamento do caixa.` : "",
      pix: c.pix ? `Pix ${d} – relatório Pix Cielo${g("p_qtd") ? ` (${g("p_qtd")} pagamentos)` : ""}.` : "",
      sangria: notaSangria(data, sangrias.map((s) => ({ ...s, descricao: s.descricao || "motivo não informado" }))),
      conta_variavel: notaContaVariavel(data, sangrias),
      diferenca: notaDiferenca({ conferido: c.conferido, sangria: c.sangria, venda: c.venda, dinheiro: c.dinheiro, sistemaDinheiro: c.sisDin, sistemaCartoes: c.sistemaCartoes, maquinas: c.maquinas, convenio: c.convenio,
        partes: [["Cielo", c.somaCielo], ["Pix", c.pix], ["Laranjinha", c.somaItau], ["dinheiro", c.dinheiro], ["sangria", c.sangria]],
        detalhe: [["Débito", r2(c.g("c_debito"))], ["Crédito", r2(c.g("c_credito"))], ["Alimentação", c.valesCielo], ["Pix", c.pix], ["Laranjinha", c.somaItau], ["Dinheiro", c.dinheiro]] })
        + (v.comentario?.trim() ? "\n" + v.comentario.trim() : ""),
    };
  }

  async function salvar() {
    if (!v.s_total?.trim()) { setErro("Falta o total da sessão (venda do sistema)."); return; }
    if (aConferir.length && !window.confirm(`Ainda falta conferir na notinha: ${aConferir.join(", ")}.\n\nSalvar mesmo assim?`)) return;
    if (!v.contado?.trim()) { setErro("Falta o dinheiro contado na gaveta."); return; }
    if (sangrias.some((s) => !s.valor)) { setErro("Tem sangria sem valor. Preencha ou tire da lista."); return; }
    setSalvando(true); setErro("");
    const r = await salvarFechamentoCaixa({
      data,
      valores: {
        dinheiro: c.dinheiro, debito: c.debito, credito: c.credito, alimentacao: c.alimentacao, convenio: c.convenio, pix: c.pix,
        venda_sistema: c.venda, sangria: c.sangria, conta_variavel: c.contaVariavel,
      },
      notas: notas(),
      compras: sangrias.filter((s) => s.tipo === "compra").map((s) => ({ valor: s.valor, descricao: s.descricao })),
    }).catch(() => ({ ok: false, erro: "Não consegui salvar. Confira a internet e tente de novo.", aviso: "" }));
    setSalvando(false);
    if (!r.ok) { setErro(r.erro ?? "Erro ao salvar."); return; }
    setFim({ aviso: r.aviso ?? "", dif: c.dif });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function recomecar() {
    itens.forEach((i) => URL.revokeObjectURL(i.url));
    setItens([]); setAberto(null); setV({}); setSangrias([]); setErro(""); setFim(null); setData(dia ?? hoje);
    setLidos({}); setConferidos({}); setLeitura(null); lidoBruto.current = []; setCopiado(""); setRecado(""); setRecadoMsg("");
  }

  if (fim) return (
    <div className="card c12"><div className="soon">
      <h3>Fechamento Caixa de {ddmmaaaa(data)} salvo</h3>
      <p>Diferença do dia: {(fim.dif > 0 ? "+" : "") + brl(fim.dif)} {fim.dif > 0 ? "(sobra)" : fim.dif < 0 ? "(falta)" : ""}. {fim.aviso && `(${fim.aviso})`}</p>
      <div className="ff-botoes" style={{ justifyContent: "center" }}>
        <button type="button" className="btn" onClick={fechar}>Ver na tabela do mês</button>
        <button type="button" className="btn-sec" onClick={recomecar}>Lançar outro dia</button>
      </div>
    </div></div>
  );

  const input = (k: string, rotulo: string, dica?: string) => {
    const l = lidos[k], ok = !!conferidos[k];
    return (
      <label key={k} className={"ff-campo" + (l ? " ff-lido-" + (ok ? "conferido" : l.estado) : "")}>
        <span className="ff-rot">{rotulo}
          {l && (
            <button type="button" className={"ff-check " + (ok ? "ok" : l.estado)} aria-pressed={ok}
              onClick={(e) => { e.preventDefault(); setConferidos((c) => ({ ...c, [k]: !c[k] })); }}>
              {ok ? "☑ Conferido" : l.estado === "lido" ? "☐ Conferir" : "☐ Confira!"}
            </button>
          )}
        </span>
        <input inputMode={k === "p_qtd" ? "numeric" : "decimal"} autoComplete="off" placeholder={k === "p_qtd" ? "0" : "0,00"} value={v[k] ?? ""}
          onChange={(e) => { setV((x) => ({ ...x, [k]: e.target.value })); if (lidos[k]) { setLidos(({ [k]: _fora, ...resto }) => resto); setConferidos(({ [k]: _c, ...resto }) => resto); } }} />
        {l?.nota && <small className="ff-nota">{l.nota}</small>}
        {dica && <small className="ff-nota">no papel: {dica}</small>}
      </label>
    );
  };
  const confere = (dif: number | null, nome: string) => dif === null ? null : Math.abs(dif) < 0.01
    ? <p className="ff-ok">✔ A soma bate com o total {nome}.</p>
    : <p className="ff-alerta">A soma dá {brl(Math.abs(dif))} {dif > 0 ? "a menos" : "a mais"} que o total {nome}. Confira os valores.</p>;
  const aberta = itens.find((i) => i.id === aberto);
  // Travas da leitura pela foto: campos ainda "? confira" e diferença grande com números lidos pelo celular.
  const nomeCampo = (k: string) => { const sec = SECOES.find((x) => x.campos.some(([j]) => j === k)); const cp = sec?.campos.find(([j]) => j === k); return cp ? `${cp[1]} (${sec!.titulo})` : k; };
  const aConferir = Object.entries(lidos).filter(([k, l]) => l.estado === "confira" && !conferidos[k] && v[k]?.trim()).map(([k]) => nomeCampo(k));
  const daFoto = Object.keys(lidos).filter((k) => v[k]?.trim());
  const jaConferidos = daFoto.filter((k) => conferidos[k]).length;
  const doCelular = Object.keys(lidos).filter((k) => v[k]?.trim());
  const difGrande = doCelular.length > 0 && c.venda > 0 && Math.abs(c.dif) >= 20;

  return (
    <>
      <div className="card c12">
        <div className="ch"><h2>Lançar fechamento de {ddmmaaaa(data)}</h2><button type="button" className="btn-sec" onClick={fechar}>Fechar</button></div>
        <div className="cb ff-cb">
          <p className="ff-p">Copie os números das notinhas do fim do dia, na ordem abaixo. O site soma as máquinas, separa os vales, explica a diferença e grava aqui no Fluxo de caixa e na planilha, com os comentários.</p>
          <div className="form-grade ff-form">
            <label className="c-4">Vendas de qual dia?<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value || hoje)} /></label>
          </div>
          {data === hoje && <p className="ff-alerta">Atenção: você escolheu <b>hoje</b>. O fechamento contado de manhã é das vendas de <b>ontem</b>: só deixe hoje se a loja já fechou e o caixa foi contado hoje à noite.</p>}
          {jaTem && <p className="ff-alerta">Este dia já tem fechamento lançado. Ao salvar, os valores de venda são substituídos (compras e custo fixo continuam como estão).</p>}
          <div className="ff-botoes">
            <button type="button" className="btn" onClick={() => camera.current?.click()} disabled={!!leitura?.lendo}>📷 Tirar foto e ler</button>
            <button type="button" className="btn-sec" onClick={() => arquivo.current?.click()} disabled={!!leitura?.lendo}>📎 Abrir foto ou PDF e ler</button>
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
            <input ref={arquivo} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
          </div>
          <p className="ff-dica">Pode pôr as notinhas lado a lado numa foto só (fita, Cielo, Pix e Itaú). Melhor ainda: o scanner do iPhone (app Arquivos › ••• › Escanear Documentos). O celular lê sozinho, de graça; a foto não sai do aparelho.</p>
          {leitura?.lendo && <p className="ff-lendo"><span className="ff-gira" aria-hidden="true" />{leitura.lendo}</p>}
          {leitura && !leitura.lendo && (
            <div className="ff-leitura">
              {leitura.achou.length > 0 && <p className="ff-ok">📷 Li: {leitura.achou.join(", ")}. Bata cada valor com a notinha e toque em “☐” para dar o check.</p>}
              {daFoto.length > 0 && (
                <p className={"ff-progresso" + (jaConferidos === daFoto.length ? " tudo" : "")}>
                  {jaConferidos === daFoto.length ? "☑ Tudo conferido!" : `☑ Conferidos ${jaConferidos} de ${daFoto.length}`}
                  <span><i style={{ width: `${(100 * jaConferidos) / daFoto.length}%` }} /></span>
                </p>
              )}
              {leitura.avisos.map((a) => <p key={a} className="ff-alerta">{a}</p>)}
              {lidoBruto.current.length > 0 && (
                <>
                  <div className="ff-botoes"><button type="button" className="btn-sec" onClick={copiarLido}>📋 Leu errado? Copiar o que o celular leu</button></div>
                  {copiado && <p className="ff-dica">{copiado}</p>}
                  {copiado.startsWith("Não") && <textarea readOnly rows={4} value={lidoBruto.current.join("\n")} />}
                </>
              )}
            </div>
          )}
          <label className="ff-coment ff-recado">Recado do dia <small>(dinheiro contado, sangrias e o que mais quiser anotar)</small>
            <textarea rows={2} value={recado} placeholder="Ex.: dinheiro 650, sangria 50 gás, sangria 30 Andréia, a Irene paga amanhã 22,89" onChange={(e) => setRecado(e.target.value)} />
          </label>
          <div className="ff-botoes"><button type="button" className="btn-sec" disabled={!recado.trim()} onClick={usarRecado}>Preencher pelo recado</button></div>
          {recadoMsg && <p className="ff-dica">{recadoMsg}</p>}
        </div>
      </div>

      <div className={"c12 ff-duo" + (aberta ? " com-foto" : "")}>
        {aberta && (
          <div className="card ff-foto">
            {itens.length > 1 && (
              <div className="ff-abas">{itens.map((i, n) => <button key={i.id} type="button" className={i.id === aberto ? "on" : ""} onClick={() => setAberto(i.id)}>{n + 1}</button>)}</div>
            )}
            {aberta.pdf
              ? <iframe src={aberta.url} title={aberta.nome} />
              /* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) da foto escolhida */
              : <a href={aberta.url} target="_blank" rel="noreferrer"><img src={aberta.url} alt={aberta.nome} /></a>}
            <div className="ff-botoes">
              <a className="btn-sec" href={aberta.url} target="_blank" rel="noreferrer">Abrir em tela cheia</a>
              <button type="button" className="btn-sec" onClick={() => { URL.revokeObjectURL(aberta.url); const resto = itens.filter((i) => i.id !== aberta.id); setItens(resto); setAberto(resto[0]?.id ?? null); }}>Fechar foto</button>
            </div>
          </div>
        )}

        <div className="ff-secoes">
          {SECOES.map((s, n) => (
            <div key={s.id} className="card">
              <div className="ch"><h2><span className="ff-num">{n + 1}</span>{s.titulo}</h2></div>
              <div className="cb ff-cb">
                <p className="ff-dica">{s.papel}</p>
                <div className="ff-campos">{s.campos.map(([k, r, d]) => input(k, r, d))}</div>
                {s.id === "sessao" && (
                  <>
                    {c.venda > 0 && (
                      <p className="ff-temos">Temos que ter: venda {brl(c.venda)}{c.convenio ? <> − convênio {brl(c.convenio)} (o cliente paga depois)</> : null}{c.sangria ? <> − sangrias {brl(c.sangria)}</> : null} = <b>{brl(r2(c.venda - c.convenio - c.sangria))}</b></p>
                    )}
                    {leitura?.sangriaFita != null && Math.abs(leitura.sangriaFita - c.sangria) >= 0.01 && (
                      <p className="ff-alerta">A fita mostra sangria de {brl(leitura.sangriaFita)} e as sangrias lançadas somam {brl(c.sangria)}. Confira.</p>
                    )}
                    <div className="ff-sub">Sangrias <small>(em “Resumo Sangria”, uma linha para cada)</small></div>
                    {sangrias.length === 0 && <p className="ff-dica">Sem sangria. Se teve, toque em “+ Adicionar sangria”.</p>}
                    <ul className="ff-sang">
                      {sangrias.map((x, i) => (
                        <li key={i}>
                          <input inputMode="decimal" placeholder="0,00" aria-label="Valor da sangria" value={x.texto}
                            onChange={(e) => setSangrias((l) => l.map((y, j) => (j === i ? { ...y, texto: e.target.value, valor: ler(e.target.value) } : y)))} />
                          <input placeholder="Para quê? Ex.: Andréia, gás, torta" aria-label="Motivo da sangria" value={x.descricao}
                            onChange={(e) => setSangrias((l) => l.map((y, j) => (j === i ? { ...y, descricao: e.target.value } : y)))} />
                          <select aria-label="Tipo da sangria" value={x.tipo} onChange={(e) => setSangrias((l) => l.map((y, j) => (j === i ? { ...y, tipo: e.target.value as Sangria["tipo"] } : y)))}>
                            {TIPOS_SANGRIA.map(([t, r]) => <option key={t} value={t}>{r}</option>)}
                          </select>
                          <button type="button" className="ff-x" aria-label="Tirar esta sangria" onClick={() => setSangrias((l) => l.filter((_, j) => j !== i))}>×</button>
                        </li>
                      ))}
                    </ul>
                    <div className="ff-botoes"><button type="button" className="btn-sec" onClick={() => setSangrias((l) => [...l, { valor: 0, texto: "", descricao: "", tipo: "duvida" }])}>+ Adicionar sangria</button></div>
                  </>
                )}
                {s.id === "cielo" && confere(c.checaCielo, "da Cielo")}
                {s.id === "cielo" && c.checaCielo === null && c.somaCielo > 0 && <p className="ff-alerta">Digite o “TOTAL VENDAS” da Cielo para o site conferir a soma.</p>}
                {s.id === "itau" && confere(c.checaItau, "da máquina do Itaú")}
              </div>
            </div>
          ))}

          <div className="card">
            <div className="ch"><h2><span className="ff-num">✔</span>Resultado do dia</h2></div>
            <div className="cb ff-cb">
              <div className="ff-tabela">
                {/* Convênio o cliente paga depois: fica fora do resultado (sai da venda e do que temos). */}
                {([["Débito", r2(c.g("c_debito"))], ["Crédito", r2(c.g("c_credito"))], ["Alimentação", c.valesCielo], ["Pix", c.pix], ["Laranjinha", c.somaItau], ["Dinheiro", c.dinheiro],
                  ["Total que temos", r2(c.conferido - c.convenio)], ["Temos que ter", r2(c.venda - c.convenio - c.sangria)], ["Sangria", c.sangria], ["Conta variável", c.contaVariavel]] as [string, number][])
                  .map(([r, x]) => <div key={r} className="kv"><span>{r}</span><b>{brl(x)}</b></div>)}
              </div>
              <div className="fech-res">
                <span>Diferença <Pill tipo={c.dif >= 0 ? "p-ok" : "p-bad"}>{(c.dif > 0 ? "+" : "") + brl(c.dif)}</Pill> <small>{c.dif > 0 ? "sobra" : c.dif < 0 ? "falta" : ""}</small></span>
              </div>
              {difGrande && (
                <div className="ff-trava">
                  <b>⚠ Diferença grande: {brl(Math.abs(c.dif))} {c.dif > 0 ? "de sobra" : "de falta"}.</b> Pode ser um número que o celular leu errado.
                  Antes de salvar, olhe na notinha {aConferir.length ? <>primeiro: <b>{aConferir.join(", ")}</b>; depois </> : ""}os valores que ainda estão sem ☑.
                </div>
              )}
              {!difGrande && aConferir.length > 0 && <div className="ff-trava">Falta conferir na notinha: <b>{aConferir.join(", ")}</b>.</div>}
              {c.venda > 0 && <pre className="ff-expl">{[v.contado?.trim() ? notaDinheiro(data, c.g("contado"), c.g("s_suprimento"), c.sisDin, c.sangria) : "", notas().diferenca].filter(Boolean).join("\n\n")}</pre>}
              <label className="ff-coment">Seu comentário (opcional)
                <textarea rows={2} value={v.comentario ?? ""} placeholder="Ex.: a Irene paga amanhã os R$ 22,89" onChange={(e) => setV((x) => ({ ...x, comentario: e.target.value }))} />
              </label>
              <div className="ff-botoes"><button type="button" className="btn" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar fechamento"}</button></div>
              {erro && <p className="entrada-msg erro">{erro}</p>}
              <p className="ff-dica">Débito, crédito e alimentação = Cielo. Laranjinha = tudo da máquina do Itaú. Convênio fica fora (o cliente paga depois). Diferença = total que temos − temos que ter (venda − convênio − sangria).</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
