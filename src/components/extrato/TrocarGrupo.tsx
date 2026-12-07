"use client";
// Troca o grupo de um nome já classificado (ex.: um fornecedor que a planilha antiga marcou como pessoal).
// Vale para todos os lançamentos desse nome, agora e nos próximos extratos.
import { useState, useTransition } from "react";
import { responderNome } from "@/app/(sistema)/banco/conciliacao/acoes";
import { ENTRADAS, SAIDAS } from "@/lib/extrato/classificar";

export function TrocarGrupo({ descricao, grupo, entrada }: { descricao: string; grupo: string; entrada: boolean }) {
  const [valor, setValor] = useState(grupo);
  const [msg, setMsg] = useState("");
  const [salvando, iniciar] = useTransition();
  const opcoes = (entrada ? ENTRADAS : SAIDAS) as readonly string[];
  return (
    <span className="ex-troca">
      <select value={valor} disabled={salvando} aria-label="Trocar o que é" onChange={(e) => {
        const g = e.target.value; const antes = valor; setValor(g); setMsg("");
        iniciar(async () => {
          const r = await responderNome(descricao, g);
          if (!r.ok) { setValor(antes); setMsg(r.erro ?? "Não salvou."); } else setMsg("✓ salvo" + (r.msg ? " · " + r.msg : ""));
        });
      }}>
        {opcoes.map((g) => <option key={g} value={g}>{g}</option>)}
      </select>
      {msg && <small>{salvando ? "salvando…" : msg}</small>}
    </span>
  );
}
