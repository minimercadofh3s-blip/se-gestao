// Tela do Checklist (os blocos já calculados em lib/checklist).
import Link from "next/link";
import { Kpi, Pill, Titulo } from "@/components/ui";
import { ChecklistResposta } from "@/components/ChecklistResposta";
import { ddmm } from "@/lib/datas";
import { diaSemana, situacao, type Checklist } from "@/lib/checklist";

const ETIQUETA = {
  ok: <Pill tipo="p-ok">em dia</Pill>,
  respondido: <Pill tipo="p-ok">feito</Pill>,
  semdado: <Pill tipo="p-warn">sem dado</Pill>,
  pendente: <Pill tipo="p-bad">atenção</Pill>,
};
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function ChecklistTela({ c }: { c: Checklist }) {
  const hoje = c.hoje;
  const sits = c.blocos.map((b) => situacao(b, c.respostas[b.id]));
  const emDia = sits.filter((s) => s === "ok" || s === "respondido").length;
  const pendentes = sits.filter((s) => s === "pendente").length;
  const ordem = c.blocos.map((b, i) => ({ b, s: sits[i], n: i + 1 })).sort((x, y) => Number(y.s === "pendente") - Number(x.s === "pendente"));

  return (
    <>
      <Titulo titulo="Checklist" sub={`${diaSemana(hoje)[0].toUpperCase() + diaSemana(hoje).slice(1)} ${ddmm(hoje)} · confere ontem (${diaSemana(c.ontem)} ${ddmm(c.ontem)}) e hoje`} />
      <div className="grid">
        <Kpi icone="check" rotulo="Em dia" valor={`${emDia} de ${c.blocos.length}`} detalhe={pendentes ? <Pill tipo="p-bad">{pendentes} pedem atenção</Pill> : <Pill tipo="p-ok">tudo conferido</Pill>} cor={pendentes ? "r" : "g"} />
        {c.semTabela && <div className="aviso-exemplo c12">Para guardar as respostas, falta criar a tabela do checklist no banco de dados (etapa 13: rodar <b>supabase/migrations/0013_checklist.sql</b> no SQL Editor do Supabase). O checklist já funciona para ver; só não salva o “feito”.</div>}
        {ordem.map(({ b, s, n }) => {
          const r = c.respostas[b.id];
          return (
            <div className={"card c6 chk" + (s === "pendente" ? " chk-pend" : "")} key={b.id}>
              <div className="ch"><h2><span className="chk-n">{n}</span>{b.titulo}</h2>{ETIQUETA[s]}</div>
              <div className="cb">
                <ul className="chk-l">
                  {b.linhas.map((l, i) => <li key={i} className={l.alerta ? "al" : ""}>{l.texto}</li>)}
                </ul>
                {b.link && <Link className="btn-sec chk-link" href={b.link.href}>{b.link.texto} ›</Link>}
                {(s !== "ok" || r) && (
                  <ChecklistResposta item={b.id} pergunta={b.pergunta} feito={Boolean(r?.feito)} resposta={r?.resposta ?? ""}
                    quem={r ? `${(r.por ?? "").split("@")[0]} às ${hora(r.em)}` : ""} />
                )}
              </div>
            </div>
          );
        })}
        <p className="sub2 c12" style={{ margin: 0 }}>Os blocos se marcam sozinhos como “em dia” quando o site não acha nada a fazer. Os que pedem atenção ficam em cima: resolva pelo botão do bloco ou responda e marque como feito. As respostas valem para o dia de hoje.</p>
      </div>
    </>
  );
}
