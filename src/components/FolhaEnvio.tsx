"use client";
// Folha do mês: um cartão por funcionário, com o botão de anexar o holerite dele, os valores (em grade, sem rolar
// para o lado), o custo real calculado na hora e o botão de salvar. Embaixo, as guias de FGTS e INSS.
import { useActionState, useState, useTransition } from "react";
import { CAMPOS, custoReal, type Bases, type ValoresFolha } from "@/lib/holerite";
import { lerHoleritePessoa, salvarGuia, salvarPessoa, type PessoaLida, type Resposta } from "@/app/(sistema)/funcionarios/folha/acoes";

export type PessoaFolha = PessoaLida & { previsto: number; recebe13: boolean; recebeFerias: boolean; salvo: boolean };

const txt = (v: number) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const brl = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (s: string) => { const t = s.trim(); if (!t) return 0; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : 0; };
const Msg = ({ r }: { r: Resposta | null }) => (r ? <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600 }}>{r.texto}</span> : null);

export function FolhaEnvio({ mes, pessoas }: { mes: string; pessoas: PessoaFolha[] }) {
  return (
    <>
      {pessoas.map((p) => <CartaoPessoa key={mes + p.nome} mes={mes} p={p} />)}
      <Guia mes={mes} tipo="fgts" />
      <Guia mes={mes} tipo="inss" />
    </>
  );
}

function CartaoPessoa({ mes, p }: { mes: string; p: PessoaFolha }) {
  const [campos, setCampos] = useState<Record<keyof ValoresFolha, string>>(() => Object.fromEntries(CAMPOS.map(([k]) => [k, txt(p.valores[k])])) as Record<keyof ValoresFolha, string>);
  const [avisos, setAvisos] = useState(p.avisos);
  const [bases, setBases] = useState<Bases | null | undefined>(p.bases);
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [doHolerite, setDoHolerite] = useState(p.achou);
  const [leitura, setLeitura] = useState<Resposta | null>(null);
  const [lendo, iniciar] = useTransition();
  const [salvo, salvar, salvando] = useActionState<Resposta | null, FormData>(salvarPessoa, null);

  const valores = Object.fromEntries(CAMPOS.map(([k]) => [k, num(campos[k])])) as ValoresFolha;
  const real = custoReal(valores, p.recebe13, p.recebeFerias);
  const dif = real.total - p.previsto;

  function anexar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.set("mes", mes); fd.set("nome", p.nome); fd.set("pdf", f);
    iniciar(async () => {
      const r = await lerHoleritePessoa(fd);
      setLeitura({ ok: r.ok, texto: r.texto });
      if (r.ok && r.valores) {
        setCampos(Object.fromEntries(CAMPOS.map(([k]) => [k, txt(r.valores![k])])) as Record<keyof ValoresFolha, string>);
        setAvisos(r.avisos ?? []); setBases(r.bases); setArquivo(r.arquivo ?? null); setDoHolerite(true);
      }
    });
    e.target.value = "";
  }

  const b = bases;
  const listaBases = b ? ([["Salário base", b.salarioBase], ["Base INSS", b.inss], ["Base FGTS", b.fgts], ["Base IRRF", b.irrf], ["Total vencimentos", b.vencimentos], ["Total descontos", b.descontos]] as [string, number | null][]).filter((x) => x[1] != null) : [];

  return (
    <form action={salvar} className="card c6">
      <div className="ch" style={{ flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0 }}>{p.nome}</h2>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className={"pill " + (p.registrado ? "p-ok" : "p-warn")}>{p.registrado ? "Registrado" : "Sem registro"}</span>
          {p.salvo ? <span className="pill p-ok">Salvo</span> : <span className="pill p-mute">Falta lançar</span>}
          {doHolerite && <span className="pill p-info">do holerite</span>}
        </span>
      </div>
      <div className="cb" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", minHeight: 56, border: "2px dashed var(--brand)", borderRadius: 12, background: "#fff7ed", color: "var(--brand2)", cursor: lendo ? "wait" : "pointer" }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
            <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
          </svg>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <b style={{ fontSize: 15 }}>{lendo ? "Lendo o arquivo…" : (p.registrado ? "Anexar holerite de " : "Anexar recibo de ") + p.nome.split(" ")[0]}</b>
            <span style={{ fontSize: 12.5, color: "var(--ink2)" }}>{lendo ? "aguarde alguns segundos" : "Toque aqui e escolha o PDF" + (p.registrado ? "" : " (opcional: pode digitar os valores abaixo)")}</span>
          </span>
          <input type="file" accept="application/pdf,.pdf" onChange={anexar} disabled={lendo} style={{ display: "none" }} />
        </label>
        {leitura && <Msg r={leitura} />}

        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="nome" value={p.nome} />
        <input type="hidden" name="origem" value={doHolerite ? "holerite" : "manual"} />
        <input type="hidden" name="arquivo" value={arquivo ?? ""} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
          {CAMPOS.map(([k, rot]) => (
            <label key={k} className="campo">
              {rot}
              <input name={k} value={k === "fgts" && !p.registrado ? "" : campos[k]} inputMode="decimal" placeholder="0,00"
                onChange={(e) => setCampos((c) => ({ ...c, [k]: e.target.value }))}
                readOnly={k === "fgts" && !p.registrado} title={k === "fgts" && !p.registrado ? "Sem registro: não tem FGTS" : undefined}
                style={{ textAlign: "right" }} />
            </label>
          ))}
        </div>

        {listaBases.length > 0 && (
          <div className="sub2"><b>Bases do holerite:</b> {listaBases.map(([r, v]) => `${r} ${brl(v!)}`).join(" · ")}</div>
        )}
        {avisos.map((a) => <div key={a} className="sub2" style={{ color: "var(--bad)" }}>{a}</div>)}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, background: "var(--bg2, #faf7f4)", borderRadius: 10, padding: 10 }}>
          <div><div className="sub2">Custo real</div><b>{brl(real.total)}</b></div>
          <div><div className="sub2">Previsto</div><b>{brl(p.previsto)}</b></div>
          <div><div className="sub2">Diferença</div><b style={{ color: dif > 0.5 ? "var(--bad)" : "var(--ok)" }}>{(dif > 0 ? "+" : "") + brl(dif)}</b></div>
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando || lendo}>{salvando ? "Salvando…" : "Salvar"}</button>
          <Msg r={salvo} />
        </div>
      </div>
    </form>
  );
}

function Guia({ mes, tipo }: { mes: string; tipo: "fgts" | "inss" }) {
  const [r, enviar, enviando] = useActionState<Resposta | null, FormData>(salvarGuia, null);
  return (
    <form action={enviar} className="card c6">
      <div className="ch"><h2>Guia do {tipo.toUpperCase()}</h2><span className="sub2">Da folha deste mês · é paga até o dia 20 do mês seguinte</span></div>
      <div className="cb" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="tipo" value={tipo} />
        <label className="campo" style={{ flex: "1 1 200px" }}>PDF da guia (opcional)
          <input type="file" name="pdf" accept="application/pdf,.pdf" />
        </label>
        <label className="campo" style={{ width: 140 }}>Valor (R$)
          <input name="valor" inputMode="decimal" placeholder="lê do PDF" />
        </label>
        <button className="btn-sec" disabled={enviando}>{enviando ? "Enviando…" : "Salvar guia"}</button>
      </div>
      {r && <div className="cb" style={{ paddingTop: 0 }}><Msg r={r} /></div>}
    </form>
  );
}
