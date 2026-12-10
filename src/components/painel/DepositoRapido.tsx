"use client";
// Depositar o dinheiro da loja no Itaú, direto no Painel: o valor sai do Dinheiro da loja e entra na Conta da empresa.
import { useActionState, useState, useTransition } from "react";
import { apagarDeposito, salvarDeposito, type Resultado } from "@/app/(sistema)/acoes-painel";

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

export function DepositoRapido({ hoje, recentes }: { hoje: string; recentes: { id: string; dia: string; valor: number }[] }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(async (antes, dados) => {
    const r = await salvarDeposito(antes, dados);
    if (r.ok) setAberto(false);
    return r;
  }, null);
  const [desfazendo, desfazer] = useTransition();
  const lista = recentes.length > 0 && (
    <span className="antec-lista">
      {recentes.slice(0, 3).map((d) => (
        <span key={d.id}>Depositou {ddmm(d.dia)}: R$ {fmt(d.valor)}{" "}
          <button type="button" className="anx-excluir" disabled={desfazendo}
            onClick={() => { if (confirm(`Desfazer o depósito de ${ddmm(d.dia)} (R$ ${fmt(d.valor)})?`)) desfazer(async () => { const r = await apagarDeposito(d.id); if (!r.ok) alert(r.erro); }); }}>desfazer</button>
        </span>
      ))}
    </span>
  );
  if (!aberto) return (
    <span className="saldo-rapido">
      <button type="button" className="btn-sec" style={{ minHeight: 38, padding: "8px 16px" }} onClick={() => setAberto(true)}>🏦 Depositar no banco</button>
      {estado?.ok && <span className="entrada-msg ok"> Depósito salvo ✓</span>}
      {lista}
    </span>
  );
  return (
    <form action={acao} className="saldo-form saldo-rapido antec-form">
      <label>Valor depositado no Itaú<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="1.500,00" autoFocus /></label>
      <label>Data<input name="data" type="date" required defaultValue={hoje} max={hoje} /></label>
      <span className="antec-custo">Sai do dinheiro da loja e entra na conta da empresa.</span>
      {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
