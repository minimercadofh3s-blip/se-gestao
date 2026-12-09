"use client";
// Lançar o saldo do Itaú direto no quadro "Conta da empresa" do Painel (o mesmo salvarSaldo do cartão "Saldo Itaú").
import { useActionState, useState } from "react";
import { salvarSaldo, type Resultado } from "@/app/(sistema)/acoes-painel";

export function SaldoRapido({ hoje }: { hoje: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(async (antes, dados) => {
    const r = await salvarSaldo(antes, dados);
    if (r.ok) setAberto(false);
    return r;
  }, null);
  if (!aberto) return (
    <span className="saldo-rapido">
      <button type="button" className="btn" style={{ minHeight: 38, padding: "8px 16px" }} onClick={() => setAberto(true)}>Lançar saldo do Itaú</button>
      {estado?.ok && <span className="entrada-msg ok"> Saldo salvo ✓</span>}
    </span>
  );
  return (
    <form action={acao} className="saldo-form saldo-rapido">
      <input name="saldo" required inputMode="decimal" autoComplete="off" placeholder="Saldo: 1.561,00" aria-label="Saldo em reais" autoFocus />
      <input name="data" type="date" required defaultValue={hoje} max={hoje} aria-label="Data do saldo" />
      {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
