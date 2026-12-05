"use client";
// Formulário para lançar um boleto novo (abre ao clicar em "Lançar boleto").
import { useActionState, useEffect, useRef, useState } from "react";
import { lancarBoleto, type Resultado } from "@/app/(sistema)/boletos/acoes";

export function NovoBoleto() {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(lancarBoleto, null);
  const form = useRef<HTMLFormElement>(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (estado?.ok) {
      form.current?.reset();
      setAviso(estado.aviso ? "Boleto lançado (a " + estado.aviso + ")." : "Boleto lançado.");
      const t = setTimeout(() => setAviso(""), 4000);
      return () => clearTimeout(t);
    }
  }, [estado]);

  if (!aberto)
    return (
      <div className="c12" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button className="btn" style={{ minHeight: 42, padding: "10px 18px", fontSize: 14 }} onClick={() => setAberto(true)}>+ Lançar boleto</button>
        {aviso && <span className="pill p-ok">{aviso}</span>}
      </div>
    );

  return (
    <div className="card c12">
      <div className="ch"><h2>Lançar boleto</h2><button className="btn-sec" type="button" onClick={() => setAberto(false)}>Fechar</button></div>
      <form ref={form} action={acao} className="form-grade">
        <label className="c-6">Fornecedor<input name="fornecedor" required autoComplete="off" placeholder="Ex.: Atacadão" /></label>
        <label className="c-6">Documento<input name="documento" autoComplete="off" placeholder="Ex.: NF 146512 · 1/3" /></label>
        <label className="c-4">Vencimento<input name="vencimento" type="date" required /></label>
        <label className="c-4">Valor (R$)<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="1.234,56" /></label>
        <label className="c-4">Forma
          <select name="forma" defaultValue="Boleto"><option>Boleto</option><option>Pix</option><option>Sangria</option><option>Dinheiro</option></select>
        </label>
        <label className="c-12">Observação<input name="observacao" autoComplete="off" placeholder="Opcional" /></label>
        <div className="c-12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando} style={{ minHeight: 42, padding: "10px 22px", fontSize: 14 }}>{salvando ? "Salvando…" : "Salvar boleto"}</button>
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          {aviso && <span className="pill p-ok">{aviso}</span>}
          <span className="sub2">Se vencer em fim de semana ou feriado, o sistema marca para pagar no próximo dia útil.</span>
        </div>
      </form>
    </div>
  );
}
