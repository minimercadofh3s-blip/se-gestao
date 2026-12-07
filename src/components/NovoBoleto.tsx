"use client";
// Dois lançamentos em Boletos:
// - "Lançar boleto": compra de mercadoria (fornecedor) — continua indo para a planilha de Compras;
// - "Lançar conta de consumo": água, energia, telefone, internet, contabilidade, aluguel, impostos…
//   Escolhendo a conta, a categoria é preenchida sozinha (pode mudar).
// Ao escolher o arquivo (foto ou PDF), o sistema lê o código de barras / QR Code do Pix / texto do PDF,
// de graça e sem IA, e preenche os campos que conseguir. Os campos preenchidos ficam marcados para conferir.
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { lancarBoleto, type Resultado } from "@/app/(sistema)/boletos/acoes";
import { CATEGORIAS, MERCADORIA } from "@/lib/categorias";
import { LIMITE_ENVIO, prepararEnvio, tamanhoMB } from "@/lib/imagem";
import { lerArquivoConta } from "@/lib/lerArquivoConta";
import { linhaDigitavel, linhaFormatada, type LeituraConta } from "@/lib/leituraConta";

type Modo = "boleto" | "conta";
const GRUPOS = CATEGORIAS.filter(([c]) => c !== MERCADORIA);
/** Todas as contas sugeridas, com o grupo de cada uma. */
const CONTAS = GRUPOS.flatMap(([g, l]) => l.map((c) => [c, g] as const));
const grupoDa = (conta: string) => CONTAS.find(([c]) => c.toLowerCase() === conta.trim().toLowerCase())?.[1];

export function NovoBoleto() {
  const [modo, setModo] = useState<Modo | null>(null);
  // Se o envio falhar (internet caiu, arquivo grande demais), mostra a mensagem em vez da tela de erro.
  const [estado, acao, salvando] = useActionState<Resultado | null, FormData>(
    (antes, dados) => lancarBoleto(antes, dados).catch(() => ({ ok: false, erro: "Não consegui salvar. Confira a internet; se tiver arquivo, tente uma foto da conta (até 4 MB)." })),
    null,
  );
  const form = useRef<HTMLFormElement>(null);
  const [aviso, setAviso] = useState("");
  const [categoria, setCategoria] = useState("Contas de consumo");
  const [preparando, setPreparando] = useState(false);
  const [np, setNp] = useState(false); // pagamento não previsto (já pago)
  const hojeSP = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const [leitura, setLeitura] = useState("");
  const conta = modo === "conta";

  /** Coloca um valor no campo, se ele estiver vazio ou tiver sido preenchido pela leitura anterior. */
  function preencher(nome: string, valor: string | undefined): boolean {
    const el = form.current?.elements.namedItem(nome) as HTMLInputElement | HTMLSelectElement | null;
    if (!el || !valor || (el.value && !el.classList.contains("auto"))) return false;
    el.value = valor;
    el.classList.add("auto");
    return true;
  }

  function aplicar(l: LeituraConta) {
    const feitos: string[] = [];
    if (preencher("valor", l.valor?.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))) feitos.push("valor");
    if (preencher("vencimento", l.vencimento)) feitos.push("vencimento");
    if (preencher("fornecedor", l.empresa)) feitos.push(conta ? "empresa" : "fornecedor");
    if (conta) {
      if (preencher("conta", l.conta)) { feitos.push("conta"); const g = grupoDa(l.conta!); if (g) setCategoria(g); }
      if (preencher("competencia", l.competencia)) feitos.push("mês de consumo");
      if (preencher("documento", l.documento)) feitos.push("documento");
    }
    if (l.codigo) { preencher("forma", "Boleto"); const ld = linhaDigitavel(l.codigo); if (preencher("codigo_barras", ld ? linhaFormatada(ld) : l.codigo)) feitos.push("código de barras"); }
    if (!feitos.length) { setLeitura("Não consegui ler este arquivo. Digite os campos (o arquivo vai junto do mesmo jeito)."); return; }
    const faltam = ["valor", "vencimento"].filter((k) => !(form.current?.elements.namedItem(k) as HTMLInputElement | null)?.value);
    setLeitura(`Preenchi pelo ${l.fontes.join(" e ")}: ${feitos.join(", ")}. Confira os campos marcados.`
      + (l.vencimentoLido && feitos.includes("vencimento") ? " Confira bem o vencimento: ele foi lido da imagem." : "")
      + (faltam.length ? ` Falta digitar: ${faltam.join(" e ")}${l.codigo?.startsWith("8") && faltam.includes("vencimento") ? " (o código de barras de conta de consumo não traz a data)" : ""}.` : ""));
  }

  /** Lê o arquivo (código de barras, Pix, texto) e depois deixa ele leve para enviar (foto e PDF escaneado). */
  async function prepararArquivo(input: HTMLInputElement) {
    const f = input.files?.[0];
    setLeitura("");
    if (!f) return;
    setPreparando(true);
    setLeitura("Lendo o arquivo…");
    const l = await lerArquivoConta(f, setLeitura);
    setLeitura("Deixando o arquivo leve para enviar…");
    const menor = await prepararEnvio(f);
    if (menor !== f) { const dt = new DataTransfer(); dt.items.add(menor); input.files = dt.files; }
    aplicar(l);
    if (menor.size > LIMITE_ENVIO) {
      input.value = "";
      setLeitura((m) => `${m} Atenção: o arquivo tem ${tamanhoMB(menor.size)} e o limite é 4 MB, então ele não vai junto. Tire uma foto da conta e escolha a foto.`);
    }
    setPreparando(false);
  }

  /** Quem digita no campo assume: tira a marca de "preenchido pela leitura". */
  const tirarMarca = (e: FormEvent<HTMLFormElement>) => (e.target as HTMLElement).classList?.remove("auto");

  useEffect(() => {
    if (estado?.ok) {
      form.current?.reset();
      form.current?.querySelectorAll(".auto").forEach((el) => el.classList.remove("auto"));
      setTimeout(() => { setLeitura(""); setNp(false); }, 0);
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
        <button className="btn-sec" type="button" onClick={() => { setModo(null); setLeitura(""); setNp(false); }}>Fechar</button>
      </div>
      <form key={modo} ref={form} action={acao} className="form-grade" data-modo={modo} onInput={tirarMarca}>
        <label className="c-12 arquivo-ler">{conta ? "Fatura (foto ou PDF)" : "Boleto (foto ou PDF)"}
          <input name="anexo" type="file" accept="image/*,application/pdf" onChange={(e) => prepararArquivo(e.currentTarget)} />
          <span className="sub2">{leitura || "Escolha o arquivo primeiro: o sistema lê o código de barras e preenche o que conseguir."}</span>
        </label>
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
        <label className="c-12 np-marca">
          <input type="checkbox" name="nao_previsto" value="1" checked={np} onChange={(e) => setNp(e.target.checked)} />
          <span><b>Pagamento não previsto (já pago)</b><small>Ex.: serralheiro, conserto, compra de emergência. Entra como pago na data abaixo e aparece separado do que estava programado.</small></span>
        </label>
        <label className="c-4">{np ? "Data do pagamento" : "Vencimento"}<input key={np ? "np" : "v"} name="vencimento" type="date" required defaultValue={np ? hojeSP : undefined} max={np ? hojeSP : undefined} /></label>
        <label className="c-4">Valor (R$)<input name="valor" required inputMode="decimal" autoComplete="off" placeholder="1.234,56" /></label>
        <label className="c-4">Forma
          <select key={np ? "np" : "v"} name="forma" defaultValue={np ? "Pix" : "Boleto"}><option>Boleto</option><option>Pix</option><option>Sangria</option><option>Dinheiro</option></select>
        </label>
        {!np && <label className="c-12">Código de barras ou linha digitável<input name="codigo_barras" inputMode="numeric" autoComplete="off" placeholder="Opcional · com ele, o boleto pode ser pago pelo app do banco sem o papel em mãos" /></label>}
        <label className="c-12">Observação<input name="observacao" autoComplete="off" placeholder="Opcional" /></label>
        <div className="c-12" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando || preparando} style={{ minHeight: 42, padding: "10px 22px", fontSize: 14 }}>{salvando ? "Salvando…" : preparando ? "Lendo…" : conta ? "Salvar conta" : "Salvar boleto"}</button>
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
