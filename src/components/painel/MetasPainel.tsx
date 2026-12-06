"use client";
// Quadro "Metas do mês" do Painel: um cartão por meta (barra de progresso, situação em uma linha,
// comparação com o mesmo período do mês passado) e, ao tocar, o "por quê" e o "o que fazer".
import Link from "next/link";
import { useState } from "react";
import type { LinhaMeta } from "@/lib/metas";

const ROT = { bom: "no caminho", atencao: "perto", ruim: "abaixo", "": "" } as const;

function Meta({ l }: { l: LinhaMeta }) {
  const [aberto, setAberto] = useState(false);
  const temMais = l.porque.length > 0 || l.fazer.length > 0;
  return (
    <div className={"mt" + (l.estado ? " mt-" + l.estado : "")}>
      <div className="mt-n"><span>{l.nome}</span>{l.estado && <span className={"mt-est " + l.estado}>{ROT[l.estado]}</span>}</div>
      <div className="mt-v">{l.atual}{l.meta && <small> Meta {l.meta}</small>}</div>
      {l.progresso != null && <div className="mt-bar" aria-hidden="true"><b style={{ width: Math.min(100, Math.max(2, l.progresso * 100)) + "%" }} />{l.marca != null && <u style={{ left: l.marca * 100 + "%" }} title="onde deveria estar hoje" />}</div>}
      {l.vsAnt && <div className={"mt-vs " + (l.vsAnt.bom === null ? "" : l.vsAnt.bom ? "bom" : "ruim")}>{l.vsAnt.bom === null ? "=" : l.vsAnt.bom ? "▲" : "▼"} {l.vsAnt.texto}</div>}
      {l.frase && <p className="mt-f">{l.frase}</p>}
      {temMais && (
        <button type="button" className="btn-link mt-mais" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          {aberto ? "fechar" : "por quê e o que fazer"}
        </button>
      )}
      {aberto && (
        <div className="mt-pq">
          {l.porque.length > 0 && <><b>Por quê</b>{l.porque.map((t, i) => <p key={i}>{t}</p>)}</>}
          {l.fazer.length > 0 && <><b>O que fazer</b>{l.fazer.map((t, i) => <p key={i}>{t}</p>)}</>}
          {l.link && <Link href={l.link.href}>{l.link.texto} ›</Link>}
        </div>
      )}
    </div>
  );
}

export function MetasPainel({ nome, linhas, resumo, foco, definidas }: { nome: string; linhas: LinhaMeta[]; resumo: string | null; foco: string | null; definidas: boolean }) {
  const visiveis = definidas ? linhas.filter((l) => l.meta) : linhas.filter((l) => ["venda", "ticket", "clientes", "margem", "cmv", "caixa"].includes(l.chave));
  return (
    <div className="card c12 metas-p">
      <div className="ch">
        <div>
          <h2>{definidas ? resumo ?? `Metas de ${nome}` : `${nome[0].toUpperCase() + nome.slice(1)} até ontem`}</h2>
          <span className="sub2">{definidas ? "Comparando com o mesmo período do mês passado" : "Comparado com o mesmo período do mês passado. Defina as metas para acompanhar o ritmo."}</span>
        </div>
        {definidas ? (foco && <Link className="foco-chip" href="/vendas/metas">Foco: {foco}</Link>) : <Link className="btn" href="/vendas/metas">Definir metas de {nome} ›</Link>}
      </div>
      <div className="mts">{visiveis.map((l) => <Meta key={l.chave} l={l} />)}</div>
    </div>
  );
}
