"use client";
// Boletos › Comprovantes pagos (opcional): anexa o PDF com os comprovantes de vários boletos pagos de uma vez.
// Cada página vai para o boleto dela como "Comprovante de pagamento" e o boleto fica pago.
import { useActionState, useState } from "react";
import { importarComprovantes, type ResultadoComprovantes } from "@/app/(sistema)/boletos/acoes";
import { brl } from "@/lib/formato";
import { ddmm } from "@/lib/datas";

export function ImportarComprovantes() {
  const [r, acao, lendo] = useActionState<ResultadoComprovantes | null, FormData>(importarComprovantes, null);
  const [arquivo, setArquivo] = useState("");
  const [aberto, setAberto] = useState(false);
  return (
    <div className="card c12 dda-imp">
      <div className="ch">
        <h2>Comprovantes de pagamento</h2>
        <button type="button" className="btn-sec" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>{aberto ? "Fechar" : "Anexar comprovantes pagos"}</button>
      </div>
      {aberto && (
        <form action={acao} className="dda-form">
          <p>Opcional. Depois de pagar os boletos, salve no app do banco o PDF com os comprovantes e anexe aqui. Cada comprovante vai para o boleto dele (achado pelo código de barras ou pelo valor) e o boleto fica pago. Quem quiser conferir depois abre o 📎 do boleto.</p>
          <div className="dda-form-l">
            <label className="dda-arq">
              <input type="file" name="pdf" accept="application/pdf,.pdf" required onChange={(e) => setArquivo(e.target.files?.[0]?.name ?? "")} />
              <span className="btn-sec">Escolher PDF</span>
              <small>{arquivo || "Nenhum arquivo escolhido"}</small>
            </label>
            <button className="btn" disabled={lendo || !arquivo}>{lendo ? "Anexando…" : "Anexar comprovantes"}</button>
          </div>
          {r && !r.ok && <p className="entrada-msg erro">{r.erro}</p>}
        </form>
      )}
      {r?.ok && (
        <div className="dda-res">
          <div className="dda-res-top"><b>{r.lidos} {r.lidos === 1 ? "comprovante lido" : "comprovantes lidos"}</b> no PDF</div>
          <div className="dda-kpis tres">
            <div className="ok"><b>{r.anexados?.length ?? 0}</b><span>Anexados</span><small>{brl((r.anexados ?? []).reduce((s, x) => s + x.valor, 0))}</small></div>
            <div className="mute"><b>{r.jaTinham?.length ?? 0}</b><span>Já tinham comprovante</span><small>{brl((r.jaTinham ?? []).reduce((s, x) => s + x.valor, 0))}</small></div>
            <div className="bad"><b>{r.sobras?.length ?? 0}</b><span>Sem boleto no site</span><small>{brl((r.sobras ?? []).reduce((s, x) => s + (x.valor ?? 0), 0))}</small></div>
          </div>
          {r.aviso && <p className="entrada-msg erro">Atenção: {r.aviso}</p>}
          {!!r.anexados?.length && (
            <ul className="dda-lista">
              {r.anexados.map((a, i) => (
                <li key={i} className="dda-it"><div className="dda-it-l"><b>{a.fornecedor}</b><small>Página {a.pagina} · achado pelo {a.por === "codigo" ? "código de barras" : "valor"}{a.marcouPago ? " · marcado como pago" : ""}</small></div><div className="dda-it-r"><b>{brl(a.valor)}</b></div></li>
              ))}
            </ul>
          )}
          {!!r.sobras?.length && (
            <>
              <h3>Comprovantes sem boleto no site</h3>
              <p className="hf-mute">Foram pagos, mas não achei o boleto lançado. Confira se faltou lançar (ou se está em outro mês).</p>
              <ul className="dda-lista">
                {r.sobras.map((s, i) => (
                  <li key={i} className="dda-it"><div className="dda-it-l"><b>{s.beneficiario || "Beneficiário não lido"}</b><small>Página {s.pagina}{s.vencimento ? " · vence " + ddmm(s.vencimento) : ""}{s.pagoEm ? " · pago em " + ddmm(s.pagoEm) : ""}</small></div><div className="dda-it-r"><b>{s.valor != null ? brl(s.valor) : "—"}</b></div></li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
