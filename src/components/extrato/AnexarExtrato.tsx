"use client";
// Banco › Conciliação: anexar o extrato OFX do Itaú.
import { useActionState, useState, useTransition } from "react";
import { anexarExtrato, buscarNoBanco, type ResultadoExtrato } from "@/app/(sistema)/banco/conciliacao/acoes";

/** Busca o extrato direto no Itaú pelo Open Finance (aparece só quando as chaves do Pluggy estão na Vercel). */
export function BuscarNoBanco() {
  const [r, setR] = useState<ResultadoExtrato | null>(null);
  const [buscando, iniciar] = useTransition();
  return (
    <div className="ex-anexo">
      <button type="button" className="btn" disabled={buscando} onClick={() => iniciar(async () => setR(await buscarNoBanco().catch(() => ({ ok: false, erro: "Não consegui falar com o banco. Tente de novo." }))))}>
        {buscando ? "Buscando no Itaú…" : "Buscar extrato no Itaú"}
      </button>
      <small className="hf-mute">Direto pelo Open Finance. O banco atualiza uma vez por dia; o OFX continua valendo.</small>
      {r && <span className={"entrada-msg " + (r.ok ? "ok" : "erro")}>{r.ok ? r.msg : r.erro}</span>}
    </div>
  );
}

export function AnexarExtrato() {
  const [estado, acao, enviando] = useActionState<ResultadoExtrato | null, FormData>(
    (a, d) => anexarExtrato(a, d).catch(() => ({ ok: false, erro: "Não consegui enviar. Confira a internet e tente de novo." })),
    null,
  );
  return (
    <form action={acao} className="ex-anexo">
      <label className="ex-arquivo">
        <input type="file" name="arquivo" required />
      </label>
      <button className="btn" disabled={enviando}>{enviando ? "Lendo o extrato…" : "Anexar extrato"}</button>
      {estado && <span className={"entrada-msg " + (estado.ok ? "ok" : "erro")}>{estado.ok ? estado.msg : estado.erro}</span>}
    </form>
  );
}
