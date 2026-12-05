"use client";
// Folha do mês: enviar holerites (PDF), conferir/ajustar os valores lidos, salvar; e enviar as guias de FGTS e INSS.
import { useActionState } from "react";
import { CAMPOS } from "@/lib/holerite";
import { lerArquivos, salvarFolha, salvarGuia, type PessoaLida, type Resposta, type RespostaLeitura } from "@/app/(sistema)/funcionarios/folha/acoes";

const txt = (v: number) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const Msg = ({ r }: { r: Resposta | null }) => (r ? <span style={{ color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600 }}>{r.texto}</span> : null);

export function FolhaEnvio({ mes, base }: { mes: string; base: PessoaLida[] }) {
  const [leitura, ler, lendo] = useActionState<RespostaLeitura | null, FormData>(lerArquivos, null);
  const [salvo, salvar, salvando] = useActionState<Resposta | null, FormData>(salvarFolha, null);
  const pessoas = leitura?.ok && leitura.mes === mes && leitura.pessoas ? leitura.pessoas : base;
  const versao = leitura?.ok ? (leitura.arquivos ?? []).join("|") : "base";

  return (
    <>
      <form action={ler} className="card c12">
        <div className="ch"><h2>1. Enviar os holerites</h2><span className="sub2">PDF gerado pelo contador · pode ser um por funcionário ou todos num arquivo só</span></div>
        <div className="cb" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <input type="hidden" name="mes" value={mes} />
          <label className="campo" style={{ flex: "1 1 260px" }}>Holerites em PDF
            <input type="file" name="pdfs" accept="application/pdf,.pdf" multiple required />
          </label>
          <button className="btn" disabled={lendo}>{lendo ? "Lendo…" : "Ler holerites"}</button>
        </div>
        {leitura && <div className="cb" style={{ paddingTop: 0 }}><Msg r={leitura} /></div>}
      </form>

      <form action={salvar} className="card c12" key={versao}>
        <div className="ch"><h2>2. Conferir e salvar</h2><span className="sub2">ajuste o que precisar · quem não tem holerite (recibo), preencha à mão</span></div>
        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="arquivos" value={leitura?.ok ? (leitura.arquivos ?? []).join(",") : ""} />
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th>{CAMPOS.map(([k, r]) => <th key={k} className="n">{r}</th>)}</tr></thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.nome}>
                <td style={{ minWidth: 170 }}>
                  <b>{p.nome}</b>
                  <input type="hidden" name="nome" value={p.nome} />
                  <input type="hidden" name="origem" value={p.achou ? "holerite" : "manual"} />
                  <span className="s">
                    <span className={"pill " + (p.registrado ? "p-ok" : "p-warn")}>{p.registrado ? "Registrado" : "Sem registro"}</span>{" "}
                    {p.achou && <span className="pill p-info">lido do holerite</span>}
                  </span>
                  {p.avisos.map((a) => <span key={a} className="s" style={{ color: "var(--warn, #b45309)" }}>{a}</span>)}
                </td>
                {CAMPOS.map(([k, r]) => (
                  <td key={k} className="n">
                    <input name={k} defaultValue={txt(p.valores[k])} inputMode="decimal" placeholder="0,00" className="adm"
                      style={{ width: 96, textAlign: "right" }} aria-label={r + " de " + p.nome} disabled={k === "fgts" && !p.registrado} />
                    {k === "fgts" && !p.registrado && <input type="hidden" name="fgts" value="" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table></div>
        <div className="cb" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar folha"}</button>
          <Msg r={salvo} />
          <span className="sub2">INSS e IR são descontos do funcionário: não somam no custo da loja. O FGTS é pago pela loja e soma.</span>
        </div>
      </form>

      <Guia mes={mes} tipo="fgts" />
      <Guia mes={mes} tipo="inss" />
    </>
  );
}

function Guia({ mes, tipo }: { mes: string; tipo: "fgts" | "inss" }) {
  const [r, enviar, enviando] = useActionState<Resposta | null, FormData>(salvarGuia, null);
  return (
    <form action={enviar} className="card c6">
      <div className="ch"><h2>Guia do {tipo.toUpperCase()}</h2><span className="sub2">PDF e/ou valor</span></div>
      <div className="cb" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="tipo" value={tipo} />
        <label className="campo" style={{ flex: "1 1 200px" }}>PDF da guia (opcional)
          <input type="file" name="pdf" accept="application/pdf,.pdf" />
        </label>
        <label className="campo" style={{ width: 140 }}>Valor (R$)
          <input name="valor" inputMode="decimal" placeholder="lê do PDF" />
        </label>
        <button className="btn btn-sec" disabled={enviando}>{enviando ? "Enviando…" : "Salvar guia"}</button>
      </div>
      {r && <div className="cb" style={{ paddingTop: 0 }}><Msg r={r} /></div>}
    </form>
  );
}
