"use client";
// Arquivos de um boleto (fatura, comprovante): ver, anexar (foto pelo celular ou arquivo do computador) e apagar.
// Também deixa mudar a categoria da conta (ex.: a Enel que veio da planilha como mercadoria), corrigir o lançamento e excluir.
import { useEffect, useRef, useState } from "react";
import { anexosDoBoleto, apagarAnexo, classificarBoleto, corrigirBoleto, enviarAnexo, excluirBoleto, salvarCodigoBarras, type Anexo } from "@/app/(sistema)/boletos/acoes";
import { lerArquivoConta } from "@/lib/lerArquivoConta";
import { MOTIVOS_EXCLUIR } from "@/lib/dda";
import { CATEGORIAS, ehMercadoria } from "@/lib/categorias";
import { LIMITE_ENVIO, prepararEnvio, tamanhoMB } from "@/lib/imagem";
import type { Boleto } from "@/lib/dados";

const ROTULO: Record<string, string> = { fatura: "Fatura / boleto", comprovante: "Comprovante de pagamento", outro: "Outro" };

/** `so="corrigir"`: mostra só o "Corrigir lançamento", já aberto (usado no cartão da nota fiscal). */
export function AnexosBoleto({ b, so }: { b: Boleto; so?: "corrigir" }) {
  const [anexos, setAnexos] = useState<Anexo[] | null>(null);
  const [tipo, setTipo] = useState(b.pago ? "comprovante" : "fatura");
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [lidoMsg, setLidoMsg] = useState("");
  const [temCodigo, setTemCodigo] = useState(!!b.codigoBarras);
  const [cat, setCat] = useState({ categoria: b.categoria, conta: b.conta, competencia: b.competencia });
  const [catMsg, setCatMsg] = useState("");
  const [exc, setExc] = useState({ aberto: false, motivo: "cancelado", obs: "", msg: "", ok: false, fazendo: false });
  async function excluir() {
    if (!confirm(`Excluir do site o boleto de ${b.fornecedor}, ${b.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}?`)) return;
    setExc((x) => ({ ...x, fazendo: true, msg: "" }));
    const r = await excluirBoleto(b.id, exc.motivo, exc.obs).catch(() => ({ ok: false, erro: "Não consegui excluir. Confira a internet.", aviso: undefined }));
    // A linha some da lista logo depois; o aviso da planilha precisa ser visto
    if (r.ok) alert("Boleto excluído do site." + (r.aviso ? "\n\nAtenção: " + r.aviso : ""));
    setExc((x) => ({ ...x, fazendo: false, ok: r.ok, msg: r.ok ? "Boleto excluído do site." + (r.aviso ? " Atenção: " + r.aviso : "") : r.erro ?? "Erro." }));
  }
  const camera = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function carregar() {
    const r = await anexosDoBoleto(b.id).catch(() => ({ ok: false, erro: "Não consegui abrir os arquivos. Confira a internet.", anexos: [] as Anexo[] }));
    if (!r.ok) setErro(r.erro ?? "Erro ao abrir os arquivos.");
    setAnexos(r.anexos);
  }
  useEffect(() => {
    if (so) return;
    let vivo = true;
    anexosDoBoleto(b.id).then((r) => {
      if (!vivo) return;
      if (!r.ok) setErro(r.erro ?? "Erro ao abrir os arquivos.");
      setAnexos(r.anexos);
    }).catch(() => { if (vivo) { setErro("Não consegui abrir os arquivos. Confira a internet."); setAnexos([]); } });
    return () => { vivo = false; };
  }, [b.id, so]);

  async function enviar(lista: FileList | null) {
    if (!lista?.length) return;
    setErro(""); setLidoMsg("");
    let achou = temCodigo;
    for (const f of Array.from(lista)) {
      // Boleto ainda sem código de barras: lê o código do arquivo (foto ou PDF) e guarda sozinho
      if (!achou && tipo === "fatura") {
        setOcupado("Lendo o código de barras de " + f.name + "…");
        const l = await lerArquivoConta(f, setOcupado);
        if (l.codigo) {
          const r = await salvarCodigoBarras(b.id, l.codigo).catch(() => ({ ok: false, erro: "Não consegui guardar o código." }));
          if (r.ok) { achou = true; setTemCodigo(true); setLidoMsg("✓ Código de barras lido do arquivo e guardado. Use “Copiar código” para pagar pelo app do banco."); }
          else setErro(r.erro ?? "Não consegui guardar o código.");
        }
      }
      setOcupado("Enviando " + f.name + "…");
      const fd = new FormData();
      const leve = await prepararEnvio(f);
      if (leve.size > LIMITE_ENVIO) { setErro(`"${f.name}" tem ${tamanhoMB(leve.size)} e o limite é 4 MB. Tire uma foto e envie a foto.`); break; }
      fd.append("boleto", b.id); fd.append("tipo", tipo); fd.append("arquivo", leve);
      const r = await enviarAnexo(fd).catch(() => ({ ok: false, erro: "Não consegui enviar. Confira a internet." }));
      if (!r.ok) { setErro(r.erro ?? "Erro ao enviar."); break; }
    }
    setOcupado("");
    await carregar();
  }

  async function apagar(a: Anexo) {
    if (!confirm(`Apagar o arquivo "${a.nome}"? Não dá para desfazer.`)) return;
    setOcupado("Apagando…");
    const r = await apagarAnexo(a.id);
    if (!r.ok) setErro(r.erro ?? "Erro ao apagar.");
    setOcupado("");
    await carregar();
  }

  async function salvarCategoria() {
    setCatMsg("Salvando…");
    const r = await classificarBoleto(b.id, cat.categoria, cat.conta, cat.competencia);
    setCatMsg(r.ok ? "Categoria salva." : r.erro ?? "Erro.");
  }
  const sugestoes = CATEGORIAS.find(([c]) => c === cat.categoria)?.[1] ?? [];
  // Corrigir o lançamento (fornecedor, nota, valor, vencimento, forma): muda no site e na planilha de Compras
  const inicial = { fornecedor: b.fornecedor, documento: b.documento, valor: b.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), vencimento: b.vencimento, forma: b.forma };
  const [cor, setCor] = useState({ aberto: !!so, ...inicial, msg: "", ok: false, fazendo: false });
  // Outras parcelas: este boleto fica sendo a 1ª
  const [parc, setParc] = useState<{ vencimento: string; valor: string }[]>([]);
  const num = (t: string) => Number(t.replace(/\./g, "").replace(",", ".")) || 0;
  const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const mais = (iso: string, d: number) => new Date(Date.parse(iso + "T12:00:00Z") + d * 864e5).toISOString().slice(0, 10);
  const somaParc = num(cor.valor) + parc.reduce((t, p) => t + num(p.valor), 0);
  function dividirIgual() {
    const n = parc.length + 1, cada = Math.floor((b.valor / n) * 100) / 100, ult = Math.round((b.valor - cada * (n - 1)) * 100) / 100;
    setCor((x) => ({ ...x, valor: fmt(cada) }));
    setParc((l) => l.map((p, k) => ({ ...p, valor: fmt(k === l.length - 1 ? ult : cada) })));
  }
  async function corrigir() {
    setCor((x) => ({ ...x, fazendo: true, msg: "" }));
    const r = await corrigirBoleto(b.id, { fornecedor: cor.fornecedor, documento: cor.documento, valor: cor.valor, vencimento: cor.vencimento, forma: cor.forma, parcelas: parc })
      .catch(() => ({ ok: false, erro: "Não consegui salvar. Confira a internet.", aviso: undefined }));
    setCor((x) => ({ ...x, fazendo: false, ok: r.ok, aberto: !r.ok, msg: r.ok ? (parc.length ? `Dividido em ${parc.length + 1} parcelas. ` : "") + "Corrigido no site" + (ehMercadoria(b.categoria) && !r.aviso ? " e na planilha de Compras." : ".") + (r.aviso ? " Atenção: " + r.aviso : "") : r.erro ?? "Erro." }));
  }

  return (
    <div className="anx">
      <div className="anx-bloco">
        <b>Corrigir lançamento</b>
        {!cor.aberto ? (
          <div><button type="button" className="btn-sec" onClick={() => setCor((x) => ({ ...x, aberto: true, ok: false, msg: "" }))}>✏️ Corrigir forma, valor, data, parcelas ou fornecedor</button></div>
        ) : (
          <div className="anx-cor">
            <label>Fornecedor<input value={cor.fornecedor} onChange={(e) => setCor((x) => ({ ...x, fornecedor: e.target.value }))} /></label>
            <label>Nº da nota<input value={cor.documento} onChange={(e) => setCor((x) => ({ ...x, documento: e.target.value }))} /></label>
            <label>{parc.length ? "Valor da 1ª parcela (R$)" : "Valor (R$)"}<input inputMode="decimal" value={cor.valor} onChange={(e) => setCor((x) => ({ ...x, valor: e.target.value }))} /></label>
            <label>{parc.length ? "Vencimento da 1ª parcela" : "Vencimento"}<input type="date" value={cor.vencimento} onChange={(e) => setCor((x) => ({ ...x, vencimento: e.target.value }))} /></label>
            <label>Forma de pagamento<select value={cor.forma} onChange={(e) => setCor((x) => ({ ...x, forma: e.target.value }))}>
              {["Boleto", "Pix", "Dinheiro", "Sangria"].map((f) => <option key={f}>{f}</option>)}
            </select></label>
            {parc.map((p, k) => (
              <div key={k} style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                <label style={{ flex: "1 1 140px" }}>Vencimento da {k + 2}ª parcela<input type="date" value={p.vencimento} onChange={(e) => setParc((l) => l.map((x, i) => (i === k ? { ...x, vencimento: e.target.value } : x)))} /></label>
                <label style={{ flex: "1 1 120px" }}>Valor (R$)<input inputMode="decimal" value={p.valor} onChange={(e) => setParc((l) => l.map((x, i) => (i === k ? { ...x, valor: e.target.value } : x)))} /></label>
                <button type="button" className="btn-sec" aria-label={`Tirar a ${k + 2}ª parcela`} style={{ minHeight: 40 }} onClick={() => setParc((l) => l.filter((_, i) => i !== k))}>✕</button>
              </div>
            ))}
            <div className="anx-cat" style={{ gridColumn: "1 / -1" }}>
              <button type="button" className="btn-sec" onClick={() => setParc((l) => [...l, { vencimento: mais(l.at(-1)?.vencimento ?? cor.vencimento, 7), valor: "" }])}>+ Parcela</button>
              {parc.length > 0 && <button type="button" className="btn-sec" onClick={dividirIgual}>Dividir {fmt(b.valor)} igual</button>}
            </div>
            {parc.length > 0 && <p className="anx-mute" style={{ gridColumn: "1 / -1", margin: 0, color: Math.abs(somaParc - b.valor) > 0.05 ? "var(--bad)" : undefined }}>
              {parc.length + 1} parcelas somam R$ {fmt(somaParc)}{Math.abs(somaParc - b.valor) > 0.05 ? ` · o lançamento era de R$ ${fmt(b.valor)}` : " ✓"}</p>}
            <div className="anx-cat">
              <button type="button" className="btn" disabled={cor.fazendo} onClick={corrigir}>{cor.fazendo ? "Salvando…" : "Salvar correção"}</button>
              <button type="button" className="anx-excluir" onClick={() => { setParc([]); setCor((x) => ({ ...x, ...inicial, aberto: false, msg: "" })); }}>cancelar</button>
            </div>
            {ehMercadoria(b.categoria) && <p className="anx-mute">A linha deste boleto na planilha de Compras (BASE DE NOTAS) é corrigida junto.</p>}
          </div>
        )}
        {cor.msg && <p className={"entrada-msg " + (cor.ok ? "ok" : "erro")}>{cor.msg}</p>}
      </div>
      {!so && <>
      <div className="anx-bloco">
        <b>Arquivos</b>
        {anexos === null ? <p className="anx-mute">Abrindo…</p> : anexos.length === 0 ? <p className="anx-mute">Nenhum arquivo anexado ainda.</p> : (
          <ul className="anx-lista">
            {anexos.map((a) => (
              <li key={a.id}>
                <a href={a.url} target="_blank" rel="noreferrer">📎 {a.nome}</a>
                <span className="anx-mute">{ROTULO[a.tipo] ?? a.tipo} · {new Date(a.criadoEm).toLocaleDateString("pt-BR")}</span>
                <button type="button" className="anx-x" aria-label={"Apagar " + a.nome} onClick={() => apagar(a)}>×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="anx-acoes">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo do arquivo">
            {Object.entries(ROTULO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
          <button type="button" className="btn-sec" disabled={!!ocupado} onClick={() => camera.current?.click()}>📷 Tirar foto</button>
          <button type="button" className="btn-sec" disabled={!!ocupado} onClick={() => arquivo.current?.click()}>📎 Escolher arquivo</button>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { enviar(e.target.files); e.target.value = ""; }} />
          <input ref={arquivo} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { enviar(e.target.files); e.target.value = ""; }} />
        </div>
        {ocupado && <p className="anx-mute">{ocupado}</p>}
        {lidoMsg && <p className="entrada-msg ok">{lidoMsg}</p>}
        {erro && <p className="entrada-msg erro">{erro}</p>}
      </div>
      <div className="anx-bloco">
        <b>Categoria</b>
        <div className="anx-cat">
          <select value={cat.categoria} onChange={(e) => setCat((x) => ({ ...x, categoria: e.target.value }))} aria-label="Categoria">
            {CATEGORIAS.map(([c]) => <option key={c}>{c}</option>)}
          </select>
          {!ehMercadoria(cat.categoria) && (
            <>
              <input list={"contas-" + b.id} placeholder="Conta (ex.: Energia elétrica)" value={cat.conta} onChange={(e) => setCat((x) => ({ ...x, conta: e.target.value }))} aria-label="Conta" />
              <datalist id={"contas-" + b.id}>{sugestoes.map((s) => <option key={s} value={s} />)}</datalist>
              <input type="month" value={cat.competencia} onChange={(e) => setCat((x) => ({ ...x, competencia: e.target.value }))} aria-label="Mês de consumo" title="Mês de consumo" />
            </>
          )}
          <button type="button" className="btn-sec" onClick={salvarCategoria}>Salvar categoria</button>
        </div>
        {catMsg && <p className="anx-mute">{catMsg}</p>}
      </div>
      {!b.pago && (
        <div className="anx-bloco">
          <b>Excluir boleto</b>
          {!exc.aberto ? (
            <div><button type="button" className="anx-excluir" onClick={() => setExc((x) => ({ ...x, aberto: true }))}>Excluir este boleto do site…</button></div>
          ) : exc.ok ? <p className="entrada-msg ok">{exc.msg}</p> : (
            <div className="anx-cat">
              <select value={exc.motivo} onChange={(e) => setExc((x) => ({ ...x, motivo: e.target.value }))} aria-label="Motivo">
                {MOTIVOS_EXCLUIR.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
              <input placeholder="Comentário (opcional)" value={exc.obs} onChange={(e) => setExc((x) => ({ ...x, obs: e.target.value }))} aria-label="Comentário" />
              <button type="button" className="btn-sec anx-excluir-btn" disabled={exc.fazendo} onClick={excluir}>{exc.fazendo ? "Excluindo…" : "Excluir"}</button>
              <button type="button" className="anx-excluir" onClick={() => setExc((x) => ({ ...x, aberto: false }))}>cancelar</button>
            </div>
          )}
          {exc.msg && !exc.ok && <p className="entrada-msg erro">{exc.msg}</p>}
        </div>
      )}
      </>}
    </div>
  );
}
