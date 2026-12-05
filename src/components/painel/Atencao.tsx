"use client";
// "Pede atenção" do Painel: lista curta (o mais grave primeiro), cada item com o botão que resolve.
// Boletos atrasados abrem ali mesmo, com "Já paguei ✓" em cada um.
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { marcarPago } from "@/app/(sistema)/boletos/acoes";
import { Ico } from "../Icone";

export type ItemAtencao = {
  gravidade: "bad" | "warn";
  titulo: string;
  texto: string;
  valor?: string;
  acao: { href: string; texto: string };
  boletos?: { id: string; fornecedor: string; valor: string; data: string }[];
};

function BoletosRapidos({ boletos }: { boletos: NonNullable<ItemAtencao["boletos"]> }) {
  const router = useRouter();
  const [pagos, setPagos] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState("");
  const [indo, comecar] = useTransition();
  const pagar = (id: string) => comecar(async () => {
    setErro("");
    const r = await marcarPago(id, true).catch(() => ({ ok: false, erro: "Sem internet?" }));
    if (!r.ok) { setErro(r.erro ?? "Não consegui marcar."); return; }
    setPagos((s) => new Set(s).add(id));
    router.refresh();
  });
  return (
    <div className="at-bol">
      {boletos.map((b) => (
        <div key={b.id} className={"at-b" + (pagos.has(b.id) ? " pago" : "")}>
          <span>{b.data} · {b.fornecedor}</span>
          <b className="n">{b.valor}</b>
          {pagos.has(b.id)
            ? <span className="pill p-ok">pago ✓</span>
            : <button type="button" className="btn-pagar" style={{ margin: 0 }} disabled={indo} onClick={() => pagar(b.id)}>Já paguei ✓</button>}
        </div>
      ))}
      {erro && <span className="entrada-msg erro">{erro}</span>}
    </div>
  );
}

export function Atencao({ itens, max = 6 }: { itens: ItemAtencao[]; max?: number }) {
  const [todos, setTodos] = useState(false);
  const [abertos, setAbertos] = useState<Set<number>>(new Set());
  const lista = todos ? itens : itens.slice(0, max);
  if (!itens.length)
    return (
      <div className="task">
        <Ico nome="check" cor="g" />
        <div><b>Tudo em dia</b><p>Nenhuma pendência agora. Bom trabalho!</p></div>
      </div>
    );
  return (
    <>
      {lista.map((p, i) => (
        <div className="task at" key={p.titulo + i}>
          <Ico nome="alert" cor={p.gravidade === "bad" ? "r" : "y"} />
          <div>
            <b>{p.titulo}{p.valor ? <span className="at-v"> · {p.valor}</span> : null}</b>
            <p>{p.texto}</p>
            {p.boletos && abertos.has(i) && <BoletosRapidos boletos={p.boletos} />}
          </div>
          {p.boletos ? (
            <button type="button" className="btn-sec at-acao" onClick={() => setAbertos((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
              {abertos.has(i) ? "fechar" : "resolver"}
            </button>
          ) : (
            <Link className="btn-sec at-acao" href={p.acao.href}>{p.acao.texto} ›</Link>
          )}
        </div>
      ))}
      {itens.length > max && (
        <button type="button" className="btn-link at-mais" onClick={() => setTodos(!todos)}>
          {todos ? "mostrar menos" : `ver mais ${itens.length - max}`}
        </button>
      )}
    </>
  );
}
