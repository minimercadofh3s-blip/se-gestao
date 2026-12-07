"use client";
// Cartão do saldo do banco no Painel (formato compacto), com o formulário para informar o saldo.
import { useActionState, useState } from "react";
import Link from "next/link";
import { salvarSaldo, type Resultado } from "@/app/(sistema)/acoes-painel";

export function SaldoBanco({ rotulo, valor, conta, hoje, velho = false, conciliar }: {
  rotulo: string; valor: string; conta: string; hoje: string; velho?: boolean;
  /** Lançamentos do extrato que ainda esperam resposta na Conciliação, e até que dia vai o extrato. */
  conciliar?: { pendentes: number; ate: string } | null;
}) {
  const [aberto, setAberto] = useState(false);
  // Fecha o formulário assim que o saldo é salvo.
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(async (antes, dados) => {
    const r = await salvarSaldo(antes, dados);
    if (r.ok) setAberto(false);
    return r;
  }, null);

  return (
    <div className={"card tile c2" + (aberto ? " tile-form" : "") + (velho ? " tile-warn" : "")} id="saldo">
      <div className="tile-topo"><span>{rotulo}</span></div>
      {!aberto ? (
        <>
          <div className="tile-v">{valor}</div>
          <div className="tile-d">
            <span className={"tile-nota" + (velho ? " ruim" : "")}>{velho ? "desatualizado · " : ""}c/c {conta}</span>
          </div>
          {conciliar && (
            <Link className={"tile-conc" + (conciliar.pendentes ? "" : " ok")} href="/banco/conciliacao">
              {conciliar.pendentes ? `Conciliar ${conciliar.pendentes} ${conciliar.pendentes === 1 ? "lançamento" : "lançamentos"} ›` : "Extrato conciliado ✓"}
              <small style={{ display: "block", fontWeight: 500, color: "var(--mute)" }}>Extrato até {conciliar.ate.slice(8, 10)}/{conciliar.ate.slice(5, 7)}/{conciliar.ate.slice(0, 4)}</small>
            </Link>
          )}
          <button type="button" className="btn-link tile-acao" onClick={() => setAberto(true)}>Atualizar saldo</button>
        </>
      ) : (
        <form action={acao} className="saldo-form">
          <input name="saldo" required inputMode="decimal" autoComplete="off" placeholder="Saldo: 1.561,00" aria-label="Saldo em reais" autoFocus />
          <input name="data" type="date" required defaultValue={hoje} max={hoje} aria-label="Data do saldo" />
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
