"use client";
// Arquivos de um boleto (fatura, comprovante): ver, anexar (foto pelo celular ou arquivo do computador) e apagar.
// Também deixa mudar a categoria da conta (ex.: a Enel que veio da planilha como mercadoria).
import { useEffect, useRef, useState } from "react";
import { anexosDoBoleto, apagarAnexo, classificarBoleto, enviarAnexo, salvarCodigoBarras, type Anexo } from "@/app/(sistema)/boletos/acoes";
import { lerArquivoConta } from "@/lib/lerArquivoConta";
import { CATEGORIAS, ehMercadoria } from "@/lib/categorias";
import { LIMITE_ENVIO, prepararEnvio, tamanhoMB } from "@/lib/imagem";
import type { Boleto } from "@/lib/dados";

const ROTULO: Record<string, string> = { fatura: "Fatura / boleto", comprovante: "Comprovante de pagamento", outro: "Outro" };

export function AnexosBoleto({ b }: { b: Boleto }) {
  const [anexos, setAnexos] = useState<Anexo[] | null>(null);
  const [tipo, setTipo] = useState(b.pago ? "comprovante" : "fatura");
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [lidoMsg, setLidoMsg] = useState("");
  const [temCodigo, setTemCodigo] = useState(!!b.codigoBarras);
  const [cat, setCat] = useState({ categoria: b.categoria, conta: b.conta, competencia: b.competencia });
  const [catMsg, setCatMsg] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function carregar() {
    const r = await anexosDoBoleto(b.id).catch(() => ({ ok: false, erro: "Não consegui abrir os arquivos. Confira a internet.", anexos: [] as Anexo[] }));
    if (!r.ok) setErro(r.erro ?? "Erro ao abrir os arquivos.");
    setAnexos(r.anexos);
  }
  useEffect(() => {
    let vivo = true;
    anexosDoBoleto(b.id).then((r) => {
      if (!vivo) return;
      if (!r.ok) setErro(r.erro ?? "Erro ao abrir os arquivos.");
      setAnexos(r.anexos);
    }).catch(() => { if (vivo) { setErro("Não consegui abrir os arquivos. Confira a internet."); setAnexos([]); } });
    return () => { vivo = false; };
  }, [b.id]);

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

  return (
    <div className="anx">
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
    </div>
  );
}
