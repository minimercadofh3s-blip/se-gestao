"use client";
// Últimas contagens do balanço: cada uma num cartão, com Editar (setor, produto, quantidade, unidade, observação) e Apagar.
import { useState, useTransition } from "react";
import { apagarLinhaBalanco, editarLinhaBalanco } from "@/app/(sistema)/estoque/balanco/acoes";

export type LinhaBal = { linha: number; data: string; setor: string; codigo: string; produto: string; qtd: number; un: string; quem: string; obs: string };
const q = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

function Editar({ l, setores, unidades, fechar }: { l: LinhaBal; setores: string[]; unidades: string[]; fechar: () => void }) {
  const [setor, setSetor] = useState(l.setor);
  const [codigo, setCodigo] = useState(l.codigo);
  const [produto, setProduto] = useState(l.produto);
  const [qtd, setQtd] = useState(q(l.qtd));
  const [un, setUn] = useState(l.un || "UN");
  const [obs, setObs] = useState(l.obs);
  const [erro, setErro] = useState("");
  const [salvando, iniciar] = useTransition();
  function salvar() {
    const n = Number(qtd.replace(/\./g, "").replace(",", "."));
    if (!qtd.trim() || !Number.isFinite(n)) return setErro("Coloque a quantidade.");
    iniciar(async () => {
      const r = await editarLinhaBalanco(l.linha, l.codigo, { setor, codigo, produto, qtd: n, un, obs });
      if ("erro" in r) return setErro(r.erro);
      fechar();
    });
  }
  return (
    <div className="form-grade bal-edita">
      <label className="c-6">Setor
        <select value={setor} onChange={(e) => setSetor(e.target.value)}>{setores.map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="c-6">Quantidade
        <input value={qtd} onChange={(e) => setQtd(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" className="bal-qtd" autoFocus />
      </label>
      <div className="c-12 bal-un"><span>Unidade</span>
        <div className="seg">{unidades.map((u) => <button key={u} type="button" className={u === un ? "on" : ""} onClick={() => setUn(u)}>{u}</button>)}</div>
      </div>
      <label className="c-6">Código de barras
        <input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/[^\dA-Za-z-]/g, ""))} inputMode="numeric" />
      </label>
      <label className="c-6">Produto
        <input value={produto} onChange={(e) => setProduto(e.target.value)} placeholder="Ex.: Coca-Cola 2L" />
      </label>
      <label className="c-12">Observação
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

export function BalancoLinhas({ linhas, setores, unidades }: { linhas: LinhaBal[]; setores: string[]; unidades: string[] }) {
  const [editando, setEditando] = useState<number | null>(null);
  const [apagando, iniciar] = useTransition();
  if (!linhas.length) return <p className="sub2" style={{ padding: "0 18px 16px" }}>Nenhum produto contado ainda.</p>;
  return (
    <ul className="bal-lista">
      {linhas.map((l) => (
        <li key={l.linha}>
          <div className="bal-item">
            <div className="bal-item-txt">
              <b>{l.produto || l.codigo || "—"}</b>
              <span className="sub2">{[l.setor, l.produto ? l.codigo : "", l.quem, l.obs].filter(Boolean).join(" · ")}</span>
            </div>
            <div className="bal-item-qtd"><b>{q(l.qtd)}</b> {l.un}</div>
          </div>
          {editando === l.linha
            ? <Editar l={l} setores={setores} unidades={unidades} fechar={() => setEditando(null)} />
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
  );
}
