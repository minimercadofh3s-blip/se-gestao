"use client";
// Dois lançamentos em Boletos:
// - "Lançar boleto": compra de mercadoria (fornecedor) — continua indo para a planilha de Compras;
// - "Lançar conta de consumo": água, energia, telefone, internet, contabilidade, aluguel, impostos…
//   Escolhendo a conta, a categoria é preenchida sozinha (pode mudar).
import { useActionState, useEffect, useRef, useState } from "react";
import { lancarBoleto, type Resultado } from "@/app/(sistema)/boletos/acoes";
import { CATEGORIAS, MERCADORIA } from "@/lib/categorias";
import { reduzirFoto } from "@/lib/imagem";

type Modo = "boleto" | "conta";
const GRUPOS = CATEGORIAS.filter(([c]) => c !== MERCADORIA);
/** Todas as contas sugeridas, com o grupo de cada uma. */
const CONTAS = GRUPOS.flatMap(([g, l]) => l.map((c) => [c, g] as const));
const grupoDa = (conta: string) => CONTAS.find(([c]) => c.toLowerCase() === conta.trim().toLowerCase())?.[1];

export function NovoBoleto() {
  const [modo, setModo] = useState<Modo | null>(null);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(lancarBoleto, null);
  const form = useRef<HTMLFormElement>(null);
  const [aviso, setAviso] = useState("");
  const [categoria, setCategoria] = useState("Contas de consumo");
  const [preparando, setPreparando] = useState(false);
  const conta = modo === "conta";

  /** Reduz a foto escolhida antes de enviar (troca o arquivo do campo pela versão menor). */
  async function prepararArquivo(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f || !f.type.startsWith("image/")) return;
    setPreparando(true);
    const menor = await reduzirFoto(f);
    if (menor !== f) { const dt = new DataTransfer(); dt.items.add(menor); input.files = dt.files; }
    setPreparando(false);
  }

  useEffect(() => {
    if (estado?.ok) {
      form.current?.reset();
      const nome = form.current?.dataset.modo === "conta" ? "Conta lançada" : "Boleto lançado";
      const msg = estado.aviso ? `${nome} (${estado.aviso}).` : nome + ".";
      const t0 = setTimeout(() => setAviso(msg), 0);
      const t = setTimeout(() => setAviso(""), 4000);
      return () => { clearTimeout(t0); clearTimeout(t); };
    }
  }, [estado]);

  if (!modo)
    return (
      <div className="c12" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button className="btn" style={{ minHeight: 42, padding: "10px 18px", fontSize: 14 }} onClick={() => setModo("boleto")}>+ Lançar boleto</button>
        <button className="btn" style={{ minHeight: 42, padding: "10px 18px", fontSize: 14 }} onClick={() => setModo("conta")}>+ Lançar conta de consumo</button>
        {aviso && <span className="pill p-ok">{aviso}</span>}
      </div>
    );

  return (
    <div className="card c12">
      <div className="ch">
        <h2>{conta ? "Lançar conta de consumo" : "Lançar boleto (fornecedor)"}</h2>
        <button className="btn-sec" type="button" onClick={() => setModo(null)}>Fechar</button>
      </div>
      <form key={modo} ref={form} action={acao} className="form-grade" data-modo={modo}>
        {conta ? (
          <>
            <label className="c-4">Conta
              <input name="conta" list="contas-sugeridas" required autoComplete="off" placeholder="Ex.: Energia elétrica, Água, Contador"
                onChange={(e) => { const g = grupoDa(e.target.value); if (g) setCategoria(g); }} />
            </label>
            <datalist id="contas-sugeridas">{CONTAS.map(([c]) => <option key={c} value={c} />)}</datalist>
            <label className="c-4">Categoria
              <select name="categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {GRUPOS.map(([c]) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="c-4">Mês de consumo<input name="competencia" type="month" /></label>
            <label className="c-6">Empresa<input name="fornecedor" required autoComplete="off" placeholder="Ex.: Enel, Sabesp, Vivo, RCA Contábil" /></label>
            <label className="c-6">Documento<input name="documento" autoComplete="off" placeholder="Ex.: nº da fatura ou do boleto" /></label>
          </>
        ) : (
          <>
            <input type="hidden" name="categoria" value={MERCADORIA} />
            <label className="c-6">Fornecedor<input name="fornecedor" required autoComplete="off" placeholder="Ex.: Atacadão" /></label>
            <label className="c-6">Documento<input name="documento" autoComplete="off" placeholder="Ex.: NF 146512 · 1/3" /></label>
          </>
        )}
        <label className="c-4">Vencimento<input name="vencimento" type="date" required /></label>
        <label className="c-4">Valor (R$)<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="1.234,56" /></label>
        <label className="c-4">Forma
          <select name="forma" defaultValue="Boleto"><option>Boleto</option><option>Pix</option><option>Sangria</option><option>Dinheiro</option></select>
        </label>
        <label className="c-8">Observação<input name="observacao" autoComplete="off" placeholder="Opcional" /></label>
        <label className="c-4">{conta ? "Fatura (foto ou PDF)" : "Boleto (foto ou PDF)"}<input name="anexo" type="file" accept="image/*,application/pdf" onChange={(e) => prepararArquivo(e.currentTarget)} /></label>
        <div className="c-12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando || preparando} style={{ minHeight: 42, padding: "10px 22px", fontSize: 14 }}>{salvando ? "Salvando…" : conta ? "Salvar conta" : "Salvar boleto"}</button>
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          {aviso && <span className="pill p-ok">{aviso}</span>}
          <span className="sub2">
            Se vencer em fim de semana ou feriado, o sistema marca para pagar no próximo dia útil.
            {conta ? " Conta de consumo não entra no teto de compras nem na planilha de Compras." : " O boleto também vai para a planilha de Compras."}
          </span>
        </div>
      </form>
    </div>
  );
}
