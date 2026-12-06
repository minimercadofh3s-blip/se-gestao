// Funcionários › Prazos: calendário trabalhista (férias, experiência, salário, FGTS/INSS, 13º e reajuste).
// Só o dono e o gerente veem (LGPD). Os avisos mais urgentes também aparecem no Painel.
import Link from "next/link";
import { Ico } from "@/components/Icone";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill } from "@/components/ui";
import { ddmmaaaa, hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { pagos13 } from "@/lib/folhaHistorico";
import { prazosTrabalhistas } from "@/lib/trabalhista";

const ROTULO = { bad: "Urgente", warn: "Atenção", info: "Agenda" } as const;
const PILL = { bad: "p-bad", warn: "p-warn", info: "p-mute" } as const;

export default async function Prazos() {
  const { dados, quadro, permitido, pessoas: equipe, faltaTabela } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;
  const hoje = hojeISO();
  const { pagos } = await pagos13(Number(hoje.slice(0, 4)));
  const lista = prazosTrabalhistas(equipe.map((p) => ({ nome: p.nome, registrado: p.registrado, admissao: p.admissao, feriasTiradas: p.feriasTiradas, recebe13: p.res13 > 0 })), hoje, pagos, 90);
  const n = (g: string) => lista.filter((x) => x.gravidade === g).length;

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="alert" rotulo="Urgentes" valor={n("bad")} detalhe="Prazo vencido ou muito perto" cor={n("bad") ? "r" : "g"} />
      <Kpi icone="cal" rotulo="Pedem atenção" valor={n("warn")} detalhe="Nos próximos dias" cor={n("warn") ? "y" : "g"} />
      <Kpi icone="list" rotulo="Na agenda" valor={n("info")} detalhe="Próximos 90 dias" />
      <Kpi icone="users" rotulo="Funcionários" valor={equipe.length} detalhe={equipe.filter((p) => !p.admissao).length ? <Pill tipo="p-warn">falta data de admissão</Pill> : "todos com admissão"} />

      <div className="card c12">
        <div className="ch"><h2>Prazos dos funcionários</h2><span className="sub2">Hoje é {ddmmaaaa(hoje)}</span></div>
        {faltaTabela && <div className="cb"><p style={{ color: "var(--bad)", margin: 0 }}>Falta a tabela de datas no Supabase: sem ela, não dá para avisar férias e experiência.</p></div>}
        {lista.length === 0 && (
          <div className="task"><Ico nome="check" cor="g" /><div><b>Nada pendente nos próximos 90 dias</b><p>Férias, 13º e guias em dia.</p></div></div>
        )}
        {lista.map((p) => (
          <div className="task" key={p.titulo + p.data}>
            <Ico nome={p.gravidade === "info" ? "cal" : "alert"} cor={p.gravidade === "bad" ? "r" : p.gravidade === "warn" ? "y" : ""} />
            <div><b>{p.titulo}</b><p>{p.texto}</p></div>
            <span className="n" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              <Pill tipo={PILL[p.gravidade]}>{ROTULO[p.gravidade]}</Pill>
              <Link href={p.link} className="sub2">{ddmmaaaa(p.data)} · abrir</Link>
            </span>
          </div>
        ))}
      </div>

      <div className="card c12">
        <div className="ch"><h2>Regras que o site acompanha</h2></div>
        <div className="cb sub2" style={{ lineHeight: 1.6 }}>
          • <b>Salário:</b> adiantamento no dia 15 e pagamento no dia 30 (em fevereiro, no último dia). Se cair em domingo ou feriado, paga antes.<br />
          • <b>FGTS e INSS:</b> guias da folha do mês, pagas até o dia 20 do mês seguinte; se o dia 20 não for dia útil, paga antes.<br />
          • <b>Férias:</b> depois de 12 meses de trabalho, a pessoa tem mais 12 meses para tirar. Passou disso, a loja paga em dobro.<br />
          • <b>Experiência:</b> contrato de até 90 dias (normalmente 45 + 45). Antes de cada prazo, decida se renova ou efetiva.<br />
          • <b>13º:</b> 1ª parcela até 30/11 e 2ª até 20/12 (antecipa se cair em fim de semana ou feriado).<br />
          • <b>Reajuste:</b> a data-base da convenção é em setembro; o site lembra em agosto e setembro.<br />
          Confirme as datas com o contador: a convenção coletiva pode ter regras próprias.
        </div>
      </div>
    </div>
  );
}
