"use client";
// Botão "Enviar para o sistema": junta as contagens por produto na aba "Para o sistema" da planilha,
// prontas para lançar no retaguarda. Pode apertar de novo depois de contar mais (ele refaz os totais).
import { useState, useTransition } from "react";
import { enviarBalancoParaSistema } from "@/app/(sistema)/estoque/balanco/acoes";

type Envio = { enviadoEm: string; produtos: number; lancados: number; semCodigo: number; conferir: number };

export function BalancoEnviar({ envio, temContagem, url }: { envio: Envio | null; temContagem: boolean; url: string }) {
  const [enviando, iniciar] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const tudo = envio && envio.produtos > 0 && envio.lancados === envio.produtos;
  function enviar() {
    if (envio && !confirm("Enviar de novo? Os totais são refeitos com tudo o que foi contado até agora.")) return;
    setMsg(null);
    iniciar(async () => {
      const r = await enviarBalancoParaSistema();
      setMsg("erro" in r ? { ok: false, t: r.erro } : { ok: true, t: `Pronto! ${r.produtos} produtos prontos para lançar no sistema.` });
    });
  }
  return (
    <div className="card c12 bal-enviar">
      <div className="ch"><h2>Enviar para o sistema</h2>{envio && <a className="sub2" href={url} target="_blank" rel="noreferrer">Ver a lista</a>}</div>
      <div className="bal-enviar-corpo">
        {!envio && <p>Terminou de contar? Toque no botão. O SE Gestão junta tudo por produto (o mesmo produto contado em lugares diferentes vira um total só) e deixa pronto para lançar no sistema.</p>}
        {envio && (
          <>
            <p className={"bal-status" + (tudo ? " ok" : "")}>{tudo ? "✓ Tudo lançado no sistema" : envio.lancados ? `Lançando: ${envio.lancados} de ${envio.produtos} produtos` : "Aguardando lançamento no sistema"}</p>
            <p className="sub2">Enviado em {envio.enviadoEm} · {envio.produtos} produtos</p>
            {(envio.semCodigo > 0 || envio.conferir > 0) && (
              <p className="sub2">{[envio.semCodigo ? `${envio.semCodigo} sem código` : "", envio.conferir ? `${envio.conferir} em unidades diferentes (conferir)` : ""].filter(Boolean).join(" · ")}</p>
            )}
          </>
        )}
        <button type="button" className={envio ? "btn-sec" : "btn"} onClick={enviar} disabled={enviando || !temContagem}>
          {enviando ? "Enviando…" : envio ? "Enviar de novo (contei mais)" : "Enviar para o sistema"}
        </button>
        {msg && <p className={"bal-msg" + (msg.ok ? " ok" : " erro")}>{msg.t}</p>}
      </div>
    </div>
  );
}
