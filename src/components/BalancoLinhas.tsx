"use client";
// Contagens do balanço: campo para procurar (código, nome ou foto do código) e a lista em cartões,
// com Editar (inclusive "encontrei mais", que soma na contagem) e Apagar.
import { useRef, useState, useTransition } from "react";
import { apagarLinhaBalanco, editarLinhaBalanco } from "@/app/(sistema)/estoque/balanco/acoes";
import { lerCodigoProduto } from "@/lib/lerCodigoProduto";

export type LinhaBal = { linha: number; data: string; setor: string; codigo: string; produto: string; qtd: number; un: string; quem: string; obs: string };
const q = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Contagens que batem com a busca (código exato ou parte dele, ou palavras do nome). */
export function procurar(todas: LinhaBal[], busca: string): LinhaBal[] {
  const b = normal(busca.trim());
  if (!b) return [];
  const palavras = b.split(/\s+/);
  return todas.filter((l) => (l.codigo && /\d/.test(b) && l.codigo.includes(b.replace(/\D/g, ""))) || palavras.every((p) => normal(l.produto).includes(p)));
}

function Editar({ l, setores, unidades, somarInicial, fechar }: { l: LinhaBal; setores: string[]; unidades: string[]; somarInicial: string; fechar: () => void }) {
  const [setor, setSetor] = useState(l.setor);
  const [codigo, setCodigo] = useState(l.codigo);
  const [produto, setProduto] = useState(l.produto);
  const [qtd, setQtd] = useState(q(l.qtd));
  const [mais, setMais] = useState(somarInicial);
  const [un, setUn] = useState(l.un || "UN");
  const [obs, setObs] = useState(l.obs);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  const base = num(qtd), extra = mais.trim() ? num(mais) : 0;
  const total = Number.isFinite(base) && Number.isFinite(extra) ? base + extra : NaN;
  function salvar() {
    if (!qtd.trim() || !Number.isFinite(total)) return setErro("Confira a quantidade.");
    iniciar(async () => {
      const r = await editarLinhaBalanco(l.linha, l.codigo, { setor, codigo, produto, qtd: total, un, obs });
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <div className="form-grade bal-edita">
      <label className="c-6">Quantidade contada
        <input value={qtd} onChange={(e) => setQtd(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" className="bal-qtd" />
      </label>
      <label className="c-6">Encontrei mais (soma)
        <input value={mais} onChange={(e) => setMais(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" className="bal-qtd" placeholder="0" autoFocus />
      </label>
      {extra > 0 && Number.isFinite(total) && <p className="c-12 bal-soma">Vai ficar: {q(base)} + {q(extra)} = <b>{q(total)} {un}</b></p>}
      <div className="c-12 bal-un"><span>Unidade</span>
        <div className="seg">{unidades.map((u) => <button key={u} type="button" className={u === un ? "on" : ""} onClick={() => setUn(u)}>{u}</button>)}</div>
      </div>
      <label className="c-6">Setor
        <select value={setor} onChange={(e) => setSetor(e.target.value)}>{setores.map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="c-6">Código de barras
        <input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/[^\dA-Za-z-]/g, ""))} inputMode="numeric" />
      </label>
      <label className="c-6">Produto
        <input value={produto} onChange={(e) => setProduto(e.target.value)} placeholder="Ex.: Coca-Cola 2L" />
      </label>
      <label className="c-6">Observação
        <input value={obs} onChange={(e) => setObs(e.target.value)} />
      </label>
      <div className="c-12 bal-acoes">
        <button type="button" className="btn" onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar mudança"}</button>
        <button type="button" className="btn-sec" onClick={fechar} disabled={salvando}>Cancelar</button>
      </div>
      {erro && <p className="c-12 bal-msg erro">{erro}</p>}
    </div>
  );
}

export function BalancoLinhas({ todas, setores, unidades, busca, setBusca, editando, setEditando, somarInicial }: {
  todas: LinhaBal[]; setores: string[]; unidades: string[];
  busca: string; setBusca: (b: string) => void; editando: number | null; setEditando: (l: number | null) => void; somarInicial: string;
}) {
  const [apagando, iniciar] = useTransition();
  const [lendo, setLendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const foto = useRef<HTMLInputElement>(null);
  const achados = procurar(todas, busca);
  const linhas = busca.trim() ? achados : [...todas].reverse().slice(0, 30);

  async function lerFoto(f: File | undefined) {
    if (!f) return;
    setLendo(true); setAviso("");
    const c = await lerCodigoProduto(f);
    setLendo(false);
    if (foto.current) foto.current.value = "";
    if (c) setBusca(c); else setAviso("Não consegui ler o código. Tire outra foto mais de perto ou digite o número.");
  }

  return (
    <>
      <div className="bal-busca">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar: código ou nome do produto" autoComplete="off" enterKeyHint="search" />
        <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => lerFoto(e.target.files?.[0])} />
        <button type="button" className="btn-sec" onClick={() => foto.current?.click()} disabled={lendo} aria-label="Procurar pela foto do código">{lendo ? "Lendo…" : "📷"}</button>
        {busca && <button type="button" className="btn-sec" onClick={() => { setBusca(""); setEditando(null); }}>Limpar</button>}
      </div>
      {aviso && <p className="bal-msg erro" style={{ margin: "0 18px 8px" }}>{aviso}</p>}
      {busca.trim() && <p className="sub2" style={{ margin: "0 18px 8px" }}>{achados.length ? `${achados.length} ${achados.length === 1 ? "contagem encontrada" : "contagens encontradas"}` : "Esse produto ainda não foi contado."}</p>}
      {!busca.trim() && !todas.length && <p className="sub2" style={{ padding: "0 18px 16px" }}>Nenhum produto contado ainda.</p>}
      <ul className="bal-lista">
        {linhas.map((l) => (
          <li key={l.linha} id={"bal-" + l.linha}>
            <div className="bal-item">
              <div className="bal-item-txt">
                <b>{l.produto || l.codigo || "—"}</b>
                <span className="sub2">{[l.setor, l.produto ? l.codigo : "", l.quem, l.obs].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="bal-item-qtd"><b>{q(l.qtd)}</b> {l.un}</div>
            </div>
            {editando === l.linha
              ? <Editar l={l} setores={setores} unidades={unidades} somarInicial={somarInicial} fechar={() => setEditando(null)} />
              : (
                <div className="bal-acoes">
                  <button type="button" className="btn-sec" onClick={() => setEditando(l.linha)}>Editar</button>
                  <button type="button" className="btn-sec bal-apagar" disabled={apagando}
                    onClick={() => confirm(`Apagar ${l.produto || l.codigo} (${q(l.qtd)} ${l.un})?`) && iniciar(async () => { const r = await apagarLinhaBalanco(l.linha, l.codigo); if ("erro" in r) alert(r.erro); })}>Apagar</button>
                </div>
              )}
          </li>
        ))}
      </ul>
    </>
  );
}
