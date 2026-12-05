// Painel: indicadores do dia, pendências por gravidade e próximos pagamentos (dados reais da loja).
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ico } from "@/components/Icone";
import { Kpi, Pill, Titulo } from "@/components/ui";
import { SaldoBanco } from "@/components/SaldoBanco";
import { brl } from "@/lib/formato";
import { ddmm, proximosDiasUteis, somarDias } from "@/lib/datas";
import { lojaAtual, resumoDoDia, type Boleto } from "@/lib/dados";
import { LOJA } from "@/lib/dados-exemplo";
import { carregarEquipe } from "@/lib/funcionarios";
import { pagos13 } from "@/lib/folhaHistorico";
import { prazosTrabalhistas, type Prazo } from "@/lib/trabalhista";
import { carregarNotas, diasDesde, precisaAtencao } from "@/lib/notas";
import { montarChecklist, situacao } from "@/lib/checklist";

/** Notas fiscais emitidas contra a loja que ainda não aparecem lançadas (nem em Boletos, nem na aba SEMANA). */
async function notasDoPainel(lojaId: string, hoje: string) {
  try {
    const { notas } = await carregarNotas(lojaId, somarDias(hoje, -60));
    return notas.filter(precisaAtencao).map((n) => ({ ...n, dias: n.emissao ? diasDesde(n.emissao, hoje) : 0 }));
  } catch {
    return [];
  }
}

/** Prazos dos funcionários para o Painel: vencidos e próximos 15 dias (só dono e gerente, LGPD). */
async function prazosDoPainel(hoje: string): Promise<Prazo[]> {
  try {
    const { permitido, dados, pessoas } = await carregarEquipe();
    if (!permitido || !dados) return [];
    const { pagos } = await pagos13(Number(hoje.slice(0, 4)));
    return prazosTrabalhistas(pessoas.map((p) => ({ nome: p.nome, registrado: p.registrado, admissao: p.admissao, feriasTiradas: p.feriasTiradas, recebe13: p.res13 > 0 })), hoje, pagos, 15)
      .filter((p) => p.gravidade !== "info" || p.data <= somarDias(hoje, 7));
  } catch {
    return [];
  }
}

const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function dataPorExtenso(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const t = `${DIAS_SEMANA[d.getUTCDay()]}, ${iso.slice(8, 10)} de ${MESES[d.getUTCMonth()]} de ${iso.slice(0, 4)}`;
  return t[0].toUpperCase() + t.slice(1);
}

const total = (l: Boleto[]) => l.reduce((s, b) => s + b.valor, 0);
const qtd = (n: number) => n + (n === 1 ? " boleto" : " boletos");

export default async function Painel() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const { hoje, saldo, abertos, pendencias } = await resumoDoDia(sessao.loja.id);

  const em7 = somarDias(hoje, 7);
  const deHoje = abertos.filter((b) => b.pagarEm === hoje);
  const atrasados = abertos.filter((b) => b.pagarEm < hoje);
  const prox7 = abertos.filter((b) => b.pagarEm > hoje && b.pagarEm <= em7);
  const dias = proximosDiasUteis(hoje, 6);
  const ate7 = abertos.filter((b) => b.pagarEm >= hoje && b.pagarEm <= em7);
  const [prazos, notas, chk] = await Promise.all([
    ["dono", "gerente"].includes(sessao.loja.papel) ? prazosDoPainel(hoje) : Promise.resolve([] as Prazo[]),
    notasDoPainel(sessao.loja.id, hoje),
    montarChecklist(sessao.loja, hoje).catch(() => null),
  ]);
  const chkPend = chk ? chk.blocos.filter((b) => situacao(b, chk.respostas[b.id]) === "pendente") : [];

  return (
    <>
      <Titulo titulo="Painel" sub={dataPorExtenso(hoje)} />
      <div className="grid">
        <SaldoBanco
          rotulo={saldo ? `Saldo Itaú (${ddmm(saldo.data)})` : "Saldo Itaú"}
          valor={saldo ? brl(saldo.saldo) : "Não informado"}
          conta={LOJA.banco.conta}
          hoje={hoje}
        />
        <Kpi icone="cal" rotulo="A pagar hoje" valor={brl(total(deHoje))}
          detalhe={deHoje.length ? <Pill tipo="p-warn">{qtd(deHoje.length)}</Pill> : <Pill tipo="p-ok">nada para hoje</Pill>} cor="y" />
        <Kpi icone="card" rotulo="Próximos 7 dias" valor={brl(total(prox7))} detalhe={qtd(prox7.length) + " até " + ddmm(em7)} />
        <Kpi icone="alert" rotulo="Atrasados" valor={brl(total(atrasados))}
          detalhe={atrasados.length ? <Pill tipo="p-bad">{qtd(atrasados.length)}</Pill> : <Pill tipo="p-ok">nenhum</Pill>}
          cor={atrasados.length ? "r" : "g"} />

        {chk && (
          <Link href="/checklist" className="card c12 chk-painel">
            <Ico nome="check" cor={chkPend.length ? "r" : "g"} />
            <div>
              <b>Checklist do dia: {chkPend.length ? `${chkPend.length} de ${chk.blocos.length} pedem atenção` : "tudo em dia"}</b>
              <p>{chkPend.length ? chkPend.map((b) => b.titulo.replace(/ \(.*\)$/, "")).join(" · ") : "Compras, boletos, banco, caixa, margem, venda e notas conferidos."}</p>
            </div>
            <span className="n">abrir ›</span>
          </Link>
        )}

        <div className="card c8">
          <div className="ch"><h2>Pendências</h2><span className="sub2">{pendencias.length ? (pendencias.length === 1 ? "1 item pede atenção" : pendencias.length + " itens pedem atenção") : "tudo em dia"}</span></div>
          {pendencias.length === 0 && (
            <div className="task">
              <Ico nome="check" cor="g" />
              <div><b>Nenhuma pendência agora</b><p>Boletos em dia e saldo do banco atualizado.</p></div>
            </div>
          )}
          {pendencias.map((p) => (
            <div className="task" key={p.titulo}>
              <Ico nome="alert" cor={p.gravidade === "bad" ? "r" : "y"} />
              <div><b>{p.titulo}</b><p>{p.texto}</p></div>
              <Link className="n" href={p.link}>{p.valor}</Link>
            </div>
          ))}
        </div>

        <div className="card c4">
          <div className="ch"><h2>Próximos pagamentos</h2><Link className="sub2" href="/boletos">ver boletos</Link></div>
          <div className="cb">
            {dias.map((d) => {
              const l = abertos.filter((b) => b.pagarEm === d);
              return (
                <div className="kv" key={d}>
                  <span>{ddmm(d)}{d === hoje ? " (hoje)" : ""} <span style={{ color: "var(--mute)" }}>· {qtd(l.length)}</span></span>
                  <b>{brl(total(l))}</b>
                </div>
              );
            })}
            <div className="kv tot"><span>Total 7 dias</span><b>{brl(total(ate7))}</b></div>
          </div>
        </div>

        {notas.length > 0 && (
          <div className="card c12">
            <div className="ch"><h2>Notas fiscais para conferir</h2><Link className="sub2" href="/compras/notas">ver notas</Link></div>
            {notas.slice(0, 6).map((n) => (
              <div className="task" key={n.chave}>
                <Ico nome="alert" cor={n.dias >= 2 ? "r" : "y"} />
                <div>
                  <b>{n.nome ?? (n.fantasia || n.emitente)} emitiu a NF {Number(n.numero).toLocaleString("pt-BR")}</b>
                  <p>{n.dias === 0 ? "Hoje" : n.dias === 1 ? "Ontem" : `Há ${n.dias} dias`}{n.situacao === "chegou" ? " · chegou, falta lançar em Boletos" : " · chegou? Ainda não aparece nas compras nem nos boletos"}{n.parcelas[0] ? ` · vence ${ddmm(n.parcelas[0].vencimento)}` : ""}</p>
                </div>
                <Link className="n" href="/compras/notas">{brl(n.valor)}</Link>
              </div>
            ))}
            {notas.length > 6 && <div className="cb sub2">e mais {notas.length - 6} nota{notas.length - 6 > 1 ? "s" : ""}…</div>}
          </div>
        )}

        {prazos.length > 0 && (
          <div className="card c12">
            <div className="ch"><h2>Prazos dos funcionários</h2><Link className="sub2" href="/funcionarios/prazos">ver todos</Link></div>
            {prazos.map((p) => (
              <div className="task" key={p.titulo + p.data}>
                <Ico nome={p.gravidade === "info" ? "cal" : "alert"} cor={p.gravidade === "bad" ? "r" : p.gravidade === "warn" ? "y" : ""} />
                <div><b>{p.titulo}</b><p>{p.texto}</p></div>
                <Link className="n" href={p.link}>{ddmm(p.data)}</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
