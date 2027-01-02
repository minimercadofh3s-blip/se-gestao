"use client";
// Tela do balanço: contar produto, resumo (vem do servidor) e as contagens com o campo de procurar.
// Se o código lido já foi contado, avisa e leva direto para a contagem existente, para somar ali e não lançar duas vezes.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BalancoContagem } from "./BalancoContagem";
import { BalancoLinhas, type LinhaBal } from "./BalancoLinhas";

export function BalancoTela({ todas, setores, unidades, nomes, planilha, erro, children }: {
  todas: LinhaBal[]; setores: string[]; unidades: string[]; nomes: Record<string, string>; planilha: { titulo: string; url: string }; erro: string | null; children: ReactNode;
}) {
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<number | null>(null);
  const [somar, setSomar] = useState("");

  function irParaContagem(codigo: string, qtd: string) {
    const achada = [...todas].reverse().find((l) => l.codigo === codigo);
    setBusca(codigo); setSomar(qtd); setEditando(achada?.linha ?? null);
    setTimeout(() => document.getElementById("bal-contagens")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  return (
    <>
      <BalancoContagem setores={setores} unidades={unidades} nomes={nomes} todas={todas} irParaContagem={irParaContagem} />
      {children}
      <div className="card c12" id="bal-contagens">
        <div className="ch"><h2>Contagens</h2>
          <span className="bal-links"><Link className="btn-sec" href="/estoque/balanco/pdf">PDF da contagem</Link><a className="sub2" href={planilha.url} target="_blank" rel="noreferrer">Abrir a planilha</a></span>
        </div>
        {erro ? <p className="bal-msg erro" style={{ margin: "0 18px 16px" }}>{erro}</p>
          : <BalancoLinhas todas={todas} setores={setores} unidades={unidades} busca={busca} setBusca={(b) => { setBusca(b); setSomar(""); }} editando={editando} setEditando={(l) => { setEditando(l); if (l === null) setSomar(""); }} somarInicial={somar} />}
      </div>
    </>
  );
}
