"use client";
// Formulário para lançar um boleto novo (abre ao clicar em "Lançar boleto").
import { useActionState, useEffect, useRef, useState } from "react";
import { lancarBoleto, type Resultado } from "@/app/(sistema)/boletos/acoes";
import { CATEGORIAS, ehMercadoria, MERCADORIA } from "@/lib/categorias";
import { reduzirFoto } from "@/lib/imagem";

export function NovoBoleto() {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(lancarBoleto, null);
  const form = useRef<HTMLFormElement>(null);
  const [aviso, setAviso] = useState("");
  const [categoria, setCategoria] = useState(MERCADORIA);
  const [preparando, setPreparando] = useState(false);
  const sugestoes = CATEGORIAS.find(([c]) => c === categoria)?.[1] ?? [];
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
      form.current?.reset(); // a categoria escolhida continua (ajuda a lançar várias contas seguidas)
      const msg = estado.aviso ? "Boleto lançado (a " + estado.aviso + ")." : "Boleto lançado.";
      const t0 = setTimeout(() => setAviso(msg), 0);
      const t = setTimeout(() => setAviso(""), 4000);
      return () => { clearTimeout(t0); clearTimeout(t); };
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
        <label className="c-4">Categoria
          <select name="categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS.map(([c]) => <option key={c} value={c}>{c === MERCADORIA ? "Mercadoria (fornecedor)" : c}</option>)}
          </select>
        </label>
        {!ehMercadoria(categoria) && (
          <>
            <label className="c-4">Conta<input name="conta" list="contas-sugeridas" autoComplete="off" placeholder={sugestoes[0] ? "Ex.: " + sugestoes[0] : "Qual conta é"} /></label>
            <datalist id="contas-sugeridas">{sugestoes.map((x) => <option key={x} value={x} />)}</datalist>
            <label className="c-4">Mês de consumo<input name="competencia" type="month" /></label>
          </>
        )}
        <label className="c-6">{ehMercadoria(categoria) ? "Fornecedor" : "Empresa"}<input name="fornecedor" required autoComplete="off" placeholder={ehMercadoria(categoria) ? "Ex.: Atacadão" : "Ex.: Enel, Sabesp, Vivo"} /></label>
        <label className="c-6">Documento<input name="documento" autoComplete="off" placeholder="Ex.: NF 146512 · 1/3" /></label>
        <label className="c-4">Vencimento<input name="vencimento" type="date" required /></label>
        <label className="c-4">Valor (R$)<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="1.234,56" /></label>
        <label className="c-4">Forma
          <select name="forma" defaultValue="Boleto"><option>Boleto</option><option>Pix</option><option>Sangria</option><option>Dinheiro</option></select>
        </label>
        <label className="c-8">Observação<input name="observacao" autoComplete="off" placeholder="Opcional" /></label>
        <label className="c-4">Fatura / boleto (foto ou PDF)<input name="anexo" type="file" accept="image/*,application/pdf" onChange={(e) => prepararArquivo(e.currentTarget)} /></label>
        <div className="c-12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando || preparando} style={{ minHeight: 42, padding: "10px 22px", fontSize: 14 }}>{salvando ? "Salvando…" : "Salvar boleto"}</button>
          {estado && !estado.ok && <span className="entrada-msg erro">{estado.erro}</span>}
          {aviso && <span className="pill p-ok">{aviso}</span>}
          <span className="sub2">Se vencer em fim de semana ou feriado, o sistema marca para pagar no próximo dia útil.{!ehMercadoria(categoria) && " Contas da loja não vão para a planilha de Compras."}</span>
        </div>
      </form>
    </div>
  );
}
