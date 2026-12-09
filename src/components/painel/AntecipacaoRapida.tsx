"use client";
// Lançar a antecipação do crédito (Cielo) direto no quadro "Conta da empresa" do Painel.
// A taxa vem preenchida mas fica aberta: no ato da antecipação, se a Cielo cobrar outra, é só mudar (ou digitar o líquido que caiu).
import { useActionState, useState, useTransition } from "react";
import { apagarAntecipacao, salvarAntecipacao, type Resultado } from "@/app/(sistema)/acoes-painel";

const num = (t: string) => Number(t.replace(/\./g, "").replace(",", ".")) || 0;
const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

export function AntecipacaoRapida({ hoje, taxaPadrao, recentes }: { hoje: string; taxaPadrao: number; recentes: { id: string; data: string; bruto: number; liquido: number }[] }) {
  const [aberto, setAberto] = useState(false);
  const [bruto, setBruto] = useState("");
  const [taxa, setTaxa] = useState(fmt(taxaPadrao));
  const [liq, setLiq] = useState<string | null>(null); // null: calcula pela taxa
  const liquido = liq ?? (num(bruto) ? fmt(Math.round(num(bruto) * (1 - num(taxa) / 100) * 100) / 100) : "");
  const custo = num(bruto) && num(liquido) ? Math.round((num(bruto) - num(liquido)) * 100) / 100 : 0;
  const [estado, acao, salvando] = useActionState<(Resultado & { id?: string }) | null, FormData>(async (antes, dados) => {
    const r = await salvarAntecipacao(antes, dados);
    if (r.ok) { setAberto(false); setBruto(""); setLiq(null); }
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
      <label>Valor bruto antecipado<input name="bruto" required inputMode="decimal" autoComplete="off" placeholder="15.917,90" value={bruto} onChange={(e) => { setBruto(e.target.value); setLiq(null); }} autoFocus /></label>
      <label>Taxa (%)<input inputMode="decimal" autoComplete="off" value={taxa} onChange={(e) => { setTaxa(e.target.value); setLiq(null); }} /></label>
      <label>Caiu no Itaú (líquido)<input name="liquido" required inputMode="decimal" autoComplete="off" value={liquido} onChange={(e) => setLiq(e.target.value)} /></label>
      <label>Data<input name="data" type="date" required defaultValue={hoje} max={hoje} /></label>
      {custo > 0 && <span className="antec-custo">Taxa da antecipação: R$ {fmt(custo)} ({fmt((custo / num(bruto)) * 100)}%) · vai para a DRE</span>}
      {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn-sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
