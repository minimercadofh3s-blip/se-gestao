"use client";
// Balanço: tira a foto do código de barras (ou digita), põe a quantidade e salva na planilha do balanço.
// Setor e "quem contou" ficam guardados no aparelho, para não precisar escolher de novo a cada produto.
import { useEffect, useRef, useState, useTransition } from "react";
import { lerCodigoProduto } from "@/lib/lerCodigoProduto";
import { salvarContagem } from "@/app/(sistema)/estoque/balanco/acoes";
import type { LinhaBal } from "./BalancoLinhas";

export function BalancoContagem({ setores, unidades, nomes, todas, irParaContagem }: { setores: string[]; unidades: string[]; nomes: Record<string, string>; todas: LinhaBal[]; irParaContagem: (codigo: string, qtd: string) => void }) {
  const [setor, setSetor] = useState("");
  const [quem, setQuem] = useState("");
  const [codigo, setCodigo] = useState("");
  const [produto, setProduto] = useState("");
  const [qtd, setQtd] = useState("");
  const [un, setUn] = useState("UN");
  const [obs, setObs] = useState("");
  const [msg, setMsg] = useState<{ t: string; erro?: boolean } | null>(null);
  const [lendo, setLendo] = useState(false);
  const [salvando, iniciar] = useTransition();
  const foto = useRef<HTMLInputElement>(null);
  const campoQtd = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Lê do aparelho o setor e quem conta (escolhidos da última vez)
    const s = localStorage.getItem("balanco-setor"), q = localStorage.getItem("balanco-quem");
    if (s && setores.includes(s)) setSetor(s); // eslint-disable-line react-hooks/set-state-in-effect
    if (q) setQuem(q);
  }, [setores]);

  function achou(c: string) {
    setCodigo(c);
    if (nomes[c] && !produto) setProduto(nomes[c]);
    setTimeout(() => campoQtd.current?.focus(), 50);
  }

  async function lerFoto(f: File | undefined) {
    if (!f) return;
    setLendo(true); setMsg(null);
    const c = await lerCodigoProduto(f);
    setLendo(false);
    if (foto.current) foto.current.value = "";
    if (c) { achou(c); setMsg({ t: "Código lido: " + c }); }
    else setMsg({ t: "Não consegui ler o código. Tire outra foto mais de perto, com o código reto e sem reflexo, ou digite o número.", erro: true });
  }

  function salvar() {
    const n = Number(qtd.replace(/\./g, "").replace(",", "."));
    if (!setor) return setMsg({ t: "Escolha o setor.", erro: true });
    if (!codigo && !produto.trim()) return setMsg({ t: "Tire a foto do código, digite o código ou escreva o nome do produto.", erro: true });
    if (!qtd.trim() || !Number.isFinite(n)) return setMsg({ t: "Coloque a quantidade.", erro: true });
    localStorage.setItem("balanco-setor", setor);
    localStorage.setItem("balanco-quem", quem);
    iniciar(async () => {
      const r = await salvarContagem({ setor, codigo, produto, qtd: n, un, quem, obs });
      if ("erro" in r) return setMsg({ t: r.erro, erro: true });
      setMsg({ t: `Salvo: ${produto || codigo} · ${qtd} ${un}` });
      setCodigo(""); setProduto(""); setQtd(""); setObs(""); setUn("UN");
    });
  }

  const jaContadas = codigo ? todas.filter((l) => l.codigo === codigo) : [];

  return (
    <div className="card c12">
      <div className="ch"><h2>Contar produto</h2><span className="sub2">Foto do código, quantidade e Salvar</span></div>
      <div className="form-grade bal-form">
        <label className="c-6">Setor
          <select value={setor} onChange={(e) => setSetor(e.target.value)}>
            <option value="">Escolha…</option>
            {setores.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="c-6">Quem está contando
          <input value={quem} onChange={(e) => setQuem(e.target.value)} placeholder="Seu nome" autoComplete="off" />
        </label>

        <div className="c-12">
          <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => lerFoto(e.target.files?.[0])} />
          <button type="button" className="btn bal-foto" onClick={() => foto.current?.click()} disabled={lendo}>
            {lendo ? "Lendo o código…" : "📷 Tirar foto do código de barras"}
          </button>
        </div>

        <label className="c-6">Código de barras
          <input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/[^\dA-Za-z-]/g, ""))} onBlur={() => codigo && nomes[codigo] && !produto && setProduto(nomes[codigo])} inputMode="numeric" placeholder="ou digite o número" autoComplete="off" />
        </label>
        <label className="c-6">Produto <span className="sub2">(opcional com código)</span>
          <input value={produto} onChange={(e) => setProduto(e.target.value)} placeholder="Ex.: Coca-Cola 2L" autoComplete="off" />
        </label>

        {jaContadas.length > 0 && (
          <div className="c-12 bal-ja">
            <b>Esse produto já foi contado</b>
            <span>{jaContadas.map((l) => `${l.qtd.toLocaleString("pt-BR")} ${l.un} em ${l.setor}`).join(" · ")}</span>
            <button type="button" className="btn" onClick={() => { irParaContagem(codigo, qtd); setCodigo(""); setProduto(""); setQtd(""); setMsg(null); }}>Somar na contagem que já existe</button>
            <span className="sub2">Ou salve aqui embaixo, se for mesmo uma contagem separada (outro lugar da loja).</span>
          </div>
        )}

        <label className="c-6">Quantidade
          <input ref={campoQtd} value={qtd} onChange={(e) => setQtd(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" placeholder="0" autoComplete="off" className="bal-qtd" onKeyDown={(e) => e.key === "Enter" && salvar()} />
        </label>
        <div className="c-6 bal-un">
          <span>Unidade</span>
          <div className="seg">
            {unidades.map((u) => <button key={u} type="button" className={u === un ? "on" : ""} onClick={() => setUn(u)}>{u}</button>)}
          </div>
        </div>

        <label className="c-12">Observação <span className="sub2">(opcional)</span>
          <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: 3 vencidos separados" autoComplete="off" />
        </label>

        <div className="c-12">
          <button type="button" className="btn bal-salvar" onClick={salvar} disabled={salvando || lendo}>{salvando ? "Salvando…" : "Salvar contagem"}</button>
          {msg && <p className={"bal-msg" + (msg.erro ? " erro" : "")} role="status">{msg.t}</p>}
        </div>
      </div>
    </div>
  );
}
