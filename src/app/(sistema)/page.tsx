// Painel: a loja em 5 segundos.
// 1. Manchete do dia (venda, banco, pendências) escrita por regras, sem IA;
// 2. oito indicadores com comparação (▲▼) e "de onde vem?" em cada um;
// 3. gráficos: venda dos últimos 14 dias e saldo previsto do banco;
// 4. "Pede atenção": lista curta, o mais grave primeiro, cada item com o botão que resolve;
// 5. próximos pagamentos dia a dia (valores exatos).
import Link from "next/link";
import { redirect } from "next/navigation";
import { Titulo } from "@/components/ui";
import { SaldoBanco } from "@/components/SaldoBanco";
import { Indicador, type DadosIndicador } from "@/components/painel/Indicador";
import { Colunas, LinhaSaldo } from "@/components/painel/Graficos";
import { Atencao, type ItemAtencao } from "@/components/painel/Atencao";
import { brl } from "@/lib/formato";
import { ddmm, proximosDiasUteis, somarDias } from "@/lib/datas";
import { fechamentosDaLoja, lojaAtual, resumoDoDia, vendaTotalDosMeses, type Boleto } from "@/lib/dados";
import { mediaMeses } from "@/lib/fluxo";
import { somarMes } from "@/lib/meses";
import { previsaoDaLoja } from "@/lib/previsaoLoja";
import { painelDaLoja } from "@/lib/planilhas/painel";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";
import { diaCurto, manchete, montarPainel } from "@/lib/painelHome";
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
const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

export default async function Painel() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const { hoje, saldo, abertos, pendencias } = await resumoDoDia(loja.id);
  const mes = hoje.slice(0, 7);
  const ontem = somarDias(hoje, -1);

  const [fech, totais, prev, pl, comp, prazos, notas, chk] = await Promise.all([
    seguro(fechamentosDaLoja(loja.id, somarMes(mes, -1) + "-01", hoje), []),
    seguro(vendaTotalDosMeses(loja.id, [somarMes(mes, -3), somarMes(mes, -2), somarMes(mes, -1)]), []),
    seguro(previsaoDaLoja(loja, hoje, 10), null),
    seguro(painelDaLoja(loja.cnpj), null),
    seguro(comparativoDaLoja(loja.cnpj), null),
    ["dono", "gerente"].includes(loja.papel) ? prazosDoPainel(hoje) : Promise.resolve([] as Prazo[]),
    notasDoPainel(loja.id, hoje),
    montarChecklist(loja, hoje).catch(() => null),
  ]);

  const p = montarPainel({
    hoje, fechamentos: fech, vendaPrevistaMes: mediaMeses(totais),
    comparativo: comp?.dados?.base.map((b) => ({ data: b.data, fat: b.fat, cli: b.cli })) ?? null,
    margem: pl?.dados?.margem ?? null, margemLidaEm: pl?.lidoEm,
    alertasOntem: (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem).length,
    previsao: prev ? { saldo: prev.saldo, dias: prev.dias, baseOutras: prev.baseOutras } : null,
  });

  // ── Contas a pagar ──
  const em7 = somarDias(hoje, 7);
  const deHoje = abertos.filter((b) => b.pagarEm === hoje);
  const atrasados = abertos.filter((b) => b.pagarEm < hoje);
  const prox7 = abertos.filter((b) => b.pagarEm > hoje && b.pagarEm <= em7);
  const indPagar: DadosIndicador = {
    icone: "card", rotulo: "A pagar hoje", valor: brl(total(deHoje)),
    linhas: [
      { texto: deHoje.length ? qtd(deHoje.length) : "Nada para pagar hoje", tom: deHoje.length ? "" : "bom" },
      { texto: `Próximos 7 dias: ${brl(total(prox7))} (${qtd(prox7.length)})` },
    ],
    estado: deHoje.length ? "warn" : "ok",
    origem: ["Boletos em aberto lançados em Boletos, pela data de pagamento (vencimento em fim de semana ou feriado passa para o próximo dia útil)."],
    link: { href: "/boletos", texto: "Ver boletos" },
  };
  const indAtrasados: DadosIndicador = {
    icone: "alert", rotulo: "Boletos atrasados", valor: brl(total(atrasados)),
    linhas: [{ texto: atrasados.length ? `${qtd(atrasados.length)} · o mais antigo de ${ddmm(atrasados[0].pagarEm)}` : "Nenhum atrasado", tom: atrasados.length ? "ruim" : "bom" }],
    estado: atrasados.length ? "bad" : "ok",
    origem: ["Boletos com data de pagamento antes de hoje e ainda não marcados como pagos.", "Se já foram pagos, marque em \"Pede atenção\" › resolver, ou em Boletos."],
    link: { href: "/boletos", texto: "Ver boletos" },
  };

  // ── Pede atenção (o mais grave primeiro) ──
  const itens: ItemAtencao[] = pendencias.map((x) => ({
    gravidade: x.gravidade, titulo: x.titulo, texto: x.texto, valor: /^[\d-]|R\$/.test(x.valor) ? x.valor : undefined,
    acao: { href: x.link, texto: x.link.includes("saldo") ? "Informar saldo" : "Abrir boletos" },
    boletos: /atrasad/.test(x.titulo) ? atrasados.slice(0, 8).map((b) => ({ id: b.id, fornecedor: b.fornecedor, valor: brl(b.valor), data: ddmm(b.pagarEm) })) : undefined,
  }));
  if (!p.lancado) itens.push({ gravidade: "warn", titulo: `Fechamento de caixa de ${diaCurto(ontem)} não lançado`, texto: "Sem ele, venda, diferença de caixa e previsão ficam incompletas.", acao: { href: "/banco/fluxo", texto: "Lançar" } });
  if (p.pior && p.pior.saldo < 0) itens.push({ gravidade: "bad", titulo: `Banco fica negativo em ${diaCurto(p.pior.data)}`, texto: "Pela previsão, o saldo não cobre os pagamentos. Veja o dia a dia para decidir o que segurar.", valor: brl(p.pior.saldo), acao: { href: "/banco/previsao", texto: "Ver previsão" } });
  if (p.dif !== null && p.dif < -10) itens.push({ gravidade: "warn", titulo: `Faltou ${brl(-p.dif)} no caixa de ontem`, texto: "Confira a contagem do dinheiro e as sangrias do dia.", acao: { href: "/banco/fluxo", texto: "Ver fechamento" } });
  const alertas = (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem);
  if (alertas.length) itens.push({ gravidade: "warn", titulo: `${alertas.length} produto${alertas.length > 1 ? "s" : ""} com prejuízo ou custo errado ontem`, texto: alertas.slice(0, 3).map((a) => a.produto).join(", ") + (alertas.length > 3 ? "…" : ""), acao: { href: "/margem/alertas", texto: "Corrigir" } });
  if (p.cmv !== null && p.cmv > 0.7) itens.push({ gravidade: "warn", titulo: "Compras do mês passaram de 70% da venda", texto: "Segure as compras variáveis até a venda alcançar.", acao: { href: "/compras/mes", texto: "Ver compras" } });
  if (notas.length) itens.push({ gravidade: notas.some((n) => n.dias >= 2) ? "bad" : "warn", titulo: `${notas.length} nota${notas.length > 1 ? "s" : ""} fiscal${notas.length > 1 ? "is" : ""} para lançar`, texto: notas.slice(0, 3).map((n) => n.nome ?? (n.fantasia || n.emitente)).join(", ") + (notas.length > 3 ? "…" : ""), valor: brl(notas.reduce((s, n) => s + n.valor, 0)), acao: { href: "/compras/notas", texto: "Ver notas" } });
  for (const z of prazos.filter((z) => z.gravidade !== "info")) itens.push({ gravidade: z.gravidade as "bad" | "warn", titulo: z.titulo, texto: z.texto, acao: { href: z.link, texto: ddmm(z.data) } });
  const chkPend = chk ? chk.blocos.filter((b) => situacao(b, chk.respostas[b.id]) === "pendente") : [];
  if (chkPend.length) itens.push({ gravidade: "warn", titulo: `Checklist do dia: ${chkPend.length} de ${chk!.blocos.length} itens`, texto: chkPend.map((b) => b.titulo.replace(/ \(.*\)$/, "")).join(" · "), acao: { href: "/checklist", texto: "Abrir checklist" } });
  itens.sort((a, b) => (a.gravidade === b.gravidade ? 0 : a.gravidade === "bad" ? -1 : 1));

  const frases = manchete(p, saldo, hoje, itens.length);
  const dias = proximosDiasUteis(hoje, 6);
  const ate7 = abertos.filter((b) => b.pagarEm >= hoje && b.pagarEm <= em7);

  return (
    <>
      <Titulo titulo="Painel" sub={dataPorExtenso(hoje)} />
      <div className="grid">
        <section className="card c12 manchete" aria-label="Resumo do dia">
          {frases.map((f, i) => (
            <p key={i}>{f.map((t, j) => <span key={j} className={(t.forte ? "forte " : "") + (t.tom ?? "")}>{t.t}</span>)}</p>
          ))}
        </section>

        <Indicador {...p.indVenda} />
        <Indicador {...p.indMes} />
        <Indicador {...p.indTicket} />
        <Indicador {...p.indMargem} />
        <SaldoBanco
          rotulo={saldo ? `Saldo Itaú (${ddmm(saldo.data)})` : "Saldo Itaú"}
          valor={saldo ? brl(saldo.saldo) : "Não informado"}
          conta={LOJA.banco.conta}
          hoje={hoje}
        />
        <Indicador {...p.indPior} />
        <Indicador {...indPagar} />
        <Indicador {...indAtrasados} />

        <div className="card c7">
          <div className="ch"><h2>Venda dos últimos 14 dias</h2><span className="sub2">média {brl(p.mediaDia)}/dia</span></div>
          <Colunas colunas={p.colunas} titulo="Venda por dia nos últimos 14 dias" />
          <p className="gr-nota">Toque numa coluna para ver o valor exato. Em destaque: ontem.</p>
        </div>
        <div className="card c5">
          <div className="ch"><h2>Saldo previsto do banco</h2><Link className="sub2" href="/banco/previsao">dia a dia</Link></div>
          <LinhaSaldo pontos={p.pontos} titulo="Saldo previsto do banco nos próximos dias" />
          {p.pontos.length > 1 && <p className="gr-nota">Toque num dia para ver quanto entra e sai.</p>}
        </div>

        <div className="card c7">
          <div className="ch"><h2>Pede atenção</h2><span className="sub2">{itens.length ? (itens.length === 1 ? "1 item" : itens.length + " itens") : "tudo em dia"}</span></div>
          <Atencao itens={itens} />
        </div>
        <div className="card c5">
          <div className="ch"><h2>Próximos pagamentos</h2><Link className="sub2" href="/boletos">ver boletos</Link></div>
          <div className="cb">
            {dias.map((d) => {
              const l = abertos.filter((b) => b.pagarEm === d);
              return (
                <div className="kv" key={d}>
                  <span>{diaCurto(d)}{d === hoje ? " (hoje)" : ""} <span style={{ color: "var(--mute)" }}>· {qtd(l.length)}</span></span>
                  <b>{brl(total(l))}</b>
                </div>
              );
            })}
            <div className="kv tot"><span>Total 7 dias</span><b>{brl(total(ate7))}</b></div>
          </div>
        </div>
      </div>
    </>
  );
}
