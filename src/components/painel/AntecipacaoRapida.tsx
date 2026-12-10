"use client";
// Lançar a antecipação do crédito (Cielo) direto no quadro "Conta da empresa" do Painel.
// Só dois valores: quanto antecipou (bruto) e quanto caiu no Itaú. A diferença (custo da antecipação) o site calcula sozinho.
import { useActionState, useState, useTransition } from "react";
import { apagarAntecipacao, salvarAntecipacao, type Resultado } from "@/app/(sistema)/acoes-painel";

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

export function AntecipacaoRapida({ hoje, recentes }: { hoje: string; recentes: { id: string; data: string; bruto: number; liquido: number }[] }) {
  const [aberto, setAberto] = useState(false);
  const [bruto, setBruto] = useState("");
  const [liquido, setLiq] = useState("");
  const [estado, acao, salvando] = useActionState<(Resultado & { id?: string }) | null, FormData>(async (antes, dados) => {
    const r = await salvarAntecipacao(antes, dados);
    if (r.ok) { setAberto(false); setBruto(""); setLiq(""); }
    return r;
  }, null);
  const [desfazendo, desfazer] = useTransition();
  const lista = recentes.length > 0 && (
    <span className="antec-lista">
      {recentes.slice(0, 3).map((a) => (
        <span key={a.id}>Antecipou {ddmm(a.data)}: R$ {fmt(a.bruto)} → caiu R$ {fmt(a.liquido)}{" "}
          <button type="button" className="anx-excluir" disabled={desfazendo}
            onClick={() => { if (confirm(`Desfazer a antecipação de ${ddmm(a.data)} (R$ ${fmt(a.liquido)})?`)) desfazer(async () => { const r = await apagarAntecipacao(a.id); if (!r.ok) alert(r.erro); }); }}>desfazer</button>
        </span>
      ))}
    </span>
  );
  if (!aberto) return (
    <span className="saldo-rapido">
      <button type="button" className="btn-sec" style={{ minHeight: 38, padding: "8px 16px" }} onClick={() => setAberto(true)}>Lançar antecipação do crédito</button>
      {estado?.ok && <span className="entrada-msg ok"> Antecipação salva ✓</span>}
      {lista}
    </span>
  );
  return (
    <form action={acao} className="saldo-form saldo-rapido antec-form">
      <label>Valor que antecipou<input name="bruto" required inputMode="decimal" autoComplete="off" placeholder="5.081,43" value={bruto} onChange={(e) => setBruto(e.target.value)} autoFocus /></label>
      <label>Valor que caiu no Itaú<input name="liquido" required inputMode="decimal" autoComplete="off" placeholder="5.000,00" value={liquido} onChange={(e) => setLiq(e.target.value)} /></label>
      <label>Data<input name="data" type="date" required defaultValue={hoje} max={hoje} /></label>
      {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
