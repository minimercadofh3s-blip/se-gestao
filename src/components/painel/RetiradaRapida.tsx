"use client";
// Retirada pessoal / pró-labore, direto no Painel: desconta do banco (Pix) ou do dinheiro da loja. Fica fora da DRE.
import { useActionState, useState, useTransition } from "react";
import { apagarRetirada, salvarRetirada, type Resultado } from "@/app/(sistema)/acoes-painel";

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

export function RetiradaRapida({ hoje, recentes, origem }: { hoje: string; recentes: { id: string; dia: string; valor: number; dinheiro: boolean }[]; origem: "conta" | "dinheiro" }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(async (antes, dados) => {
    const r = await salvarRetirada(antes, dados);
    if (r.ok) setAberto(false);
    return r;
  }, null);
  const [desfazendo, desfazer] = useTransition();
  const lista = recentes.length > 0 && (
    <span className="antec-lista">
      {recentes.slice(0, 3).map((d) => (
        <span key={d.id}>Retirou {ddmm(d.dia)}: R$ {fmt(d.valor)} {d.dinheiro ? "do dinheiro" : "do banco"}{" "}
          <button type="button" className="anx-excluir" disabled={desfazendo}
            onClick={() => { if (confirm(`Desfazer a retirada de ${ddmm(d.dia)} (R$ ${fmt(d.valor)})?`)) desfazer(async () => { const r = await apagarRetirada(d.id); if (!r.ok) alert(r.erro); }); }}>desfazer</button>
        </span>
      ))}
    </span>
  );
  if (!aberto) return (
    <span className="saldo-rapido">
      <button type="button" className="btn-sec" style={{ minHeight: 38, padding: "8px 16px" }} onClick={() => setAberto(true)}>👤 Retirada pessoal / pró-labore</button>
      {estado?.ok && <span className="entrada-msg ok"> Retirada salva ✓</span>}
      {lista}
    </span>
  );
  return (
    <form action={acao} className="saldo-form saldo-rapido antec-form">
      <label>Saiu de onde?<select name="origem" defaultValue={origem}><option value="conta">Do banco (Pix / transferência)</option><option value="dinheiro">Do dinheiro da loja (gaveta / cofre)</option></select></label>
      <label>Valor que tirou<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="2.000,00" autoFocus /></label>
      <label>Data<input name="data" type="date" required defaultValue={hoje} max={hoje} /></label>
      <label>Observação (opcional)<input name="obs" autoComplete="off" placeholder="Ex.: parte da antecipação" /></label>
      <span className="antec-custo">Desconta de onde saiu (banco ou dinheiro da loja). Não entra na DRE.</span>
      {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
