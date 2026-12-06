"use client";
// Banco › Conciliação: anexar o extrato OFX do Itaú.
import { useActionState } from "react";
import { anexarExtrato, type ResultadoExtrato } from "@/app/(sistema)/banco/conciliacao/acoes";

export function AnexarExtrato() {
  const [estado, acao, enviando] = useActionState<ResultadoExtrato | null, FormData>(
    (a, d) => anexarExtrato(a, d).catch(() => ({ ok: false, erro: "Não consegui enviar. Confira a internet e tente de novo." })),
    null,
  );
  return (
    <form action={acao} className="ex-anexo">
      <label className="ex-arquivo">
        <input type="file" name="arquivo" accept=".ofx,.OFX,application/x-ofx" required />
      </label>
      <button className="btn" disabled={enviando}>{enviando ? "Lendo o extrato…" : "Anexar extrato"}</button>
      {estado && <span className={"entrada-msg " + (estado.ok ? "ok" : "erro")}>{estado.ok ? estado.msg : estado.erro}</span>}
    </form>
  );
}
