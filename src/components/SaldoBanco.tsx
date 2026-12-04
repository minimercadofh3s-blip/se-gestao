"use client";
// Cartão do saldo do banco no Painel, com o formulário para informar o saldo.
import { useActionState, useEffect, useState } from "react";
import { salvarSaldo, type Resultado } from "@/app/(sistema)/acoes-painel";
import { Ico } from "./Icone";

export function SaldoBanco({ rotulo, valor, conta, hoje }: { rotulo: string; valor: string; conta: string; hoje: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(salvarSaldo, null);

  useEffect(() => { if (estado?.ok) setAberto(false); }, [estado]);

  return (
    <div className="card kpi c3" id="saldo">
      <Ico nome="wallet" />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="l">{rotulo}</div>
        {!aberto ? (
          <>
            <div className="v">{valor}</div>
            <div className="d">
              conta {conta}
              <button type="button" className="btn-link" onClick={() => setAberto(true)}>Atualizar</button>
            </div>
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
    </div>
  );
}
