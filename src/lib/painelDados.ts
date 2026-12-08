// Painel: a loja em 5 segundos.
// 1. Topo em destaque (faixa laranja): venda de ontem e venda do mês, com gráfico em onda;
// 2. cartões compactos, um número cada, com comparação (▲▼), mini gráfico e "i" (de onde vem o número);
// 3. gráficos: venda dos últimos 14 dias (com a semana anterior), formas de pagamento, saldo previsto, pagamentos;
// 4. Pendências: lista curta, o mais grave primeiro, cada item com o botão que resolve.
import "server-only";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { ItemAtencao } from "@/components/painel/Atencao";
import type { ItemDado } from "@/components/painel/PainelTela";
import { montarHoraHora } from "@/lib/horaHora";
import { avaliarMetas, FOCOS } from "@/lib/metas";
import { guardarPrevisaoSemana, metasDoMes } from "@/lib/metasDados";
import { paraGuardar, segundaDa, semanaDaPrevisao } from "@/lib/capacidade";
import { brl } from "@/lib/formato";
import { ddmm, somarDias } from "@/lib/datas";
import { boletosDaLoja, fechamentosDaLoja, resumoDoDia, type Loja } from "@/lib/dados";
import { somarMes } from "@/lib/meses";
import { previsaoDaLoja } from "@/lib/previsaoLoja";
import { painelDaLoja } from "@/lib/planilhas/painel";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";
import { diaCurto, montarPainel } from "@/lib/painelHome";
import { LOJA } from "@/lib/dados-exemplo";
import { carregarEquipe } from "@/lib/funcionarios";
import { pagos13 } from "@/lib/folhaHistorico";
import { prazosTrabalhistas, type Prazo } from "@/lib/trabalhista";
import { carregarNotas, diasDesde, precisaAtencao } from "@/lib/notas";
import { montarChecklist, situacao } from "@/lib/checklist";
import { extratoDaLoja } from "@/lib/extrato/dados";
import { MARCA_CONCILIACAO } from "@/lib/extrato/marcas";
import { configDaLoja } from "@/lib/criaFluxoDados";
import { dinheiroDaLoja } from "@/lib/dinheiroLoja";
import { planoDoMes } from "@/lib/criaFluxo";
import { construcaoDoCaixa, historiaDaSemana } from "@/lib/construcaoCaixa";
import { cookies } from "next/headers";
import { COOKIE_QUADROS, lerOcultos } from "@/lib/quadrosPainel";
import { codificar, type ResumoFoto, type Tom } from "@/lib/resumoFoto";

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

const nomeMesLongo = (mes: string) => ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][Number(mes.slice(5, 7)) - 1];
const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

const horaNumero = () => Number(new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
function saudacao() {
  const h = Number(new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** Tudo o que o Painel mostra, já calculado (a tela do Painel e o SE Gestão no WhatsApp usam o mesmo). */
export async function dadosDoPainel(loja: Loja) {
  const { hoje, saldo, abertos, pendencias } = await resumoDoDia(loja.id);
  const mes = hoje.slice(0, 7);
  const ontem = somarDias(hoje, -1);

  const [fech, prev, pl, comp, prazos, notas, chk, mt, ext, ck, bolMes] = await Promise.all([
    seguro(fechamentosDaLoja(loja.id, somarMes(mes, -1) + "-01", hoje), []),
    seguro(previsaoDaLoja(loja, hoje, 14), null),
    seguro(painelDaLoja(loja.cnpj), null),
    seguro(comparativoDaLoja(loja.cnpj), null),
    ["dono", "gerente"].includes(loja.papel) ? prazosDoPainel(hoje) : Promise.resolve([] as Prazo[]),
    notasDoPainel(loja.id, hoje),
    montarChecklist(loja, hoje).catch(() => null),
    seguro(metasDoMes(loja.id, mes), { metas: null, falta: false }),
    seguro(extratoDaLoja(loja, somarDias(hoje, -35), hoje), null),
    cookies(),
    seguro(boletosDaLoja(loja.id, mes + "-01", hoje), []),
  ]);
  // ── Construção do caixa (DCC em números): desde a abertura do Cria Fluxo, semana atual × plano ──
  const construcao = await (async () => {
    const { cfg } = await seguro(configDaLoja(loja.id), { cfg: null as never, salvo: false, falta: true });
    if (!cfg?.abertura) return null;
    const inicio = cfg.abertura.startsWith(mes) ? somarDias(cfg.abertura, 1) : mes + "-01";
    const semanas = planoDoMes({ mes, inicio, saldoAbertura: (cfg.saldoBanco ?? 0) + (cfg.caixaFisico ?? 0), pctMeta: cfg.pctMeta, prolaboreSemana: cfg.prolaboreSemana, fechamentos: fech, hoje, dias: [] });
    return construcaoDoCaixa({
      hoje, abertura: cfg.abertura < mes + "-01" ? somarDias(mes + "-01", -1) : cfg.abertura, pctMeta: cfg.pctMeta, semanas,
      saldos: ext?.saldos ?? [], fechamentos: fech,
      pagosEmDinheiro: bolMes.filter((b) => /^(dinheiro|sangria)/i.test(b.forma)).map((b) => ({ data: b.pagarEm, valor: b.valor })),
    });
  })();
  // Boletos que ainda vão sair nesta semana (só para mostrar ao lado: o plano não conhece a agenda).
  const aPagarSemana = construcao ? Math.round(bolMes.filter((b) => !b.pago && b.pagarEm >= hoje && b.pagarEm <= construcao.fim && !/^(dinheiro|sangria)/i.test(b.forma)).reduce((s, b) => s + b.valor, 0) * 100) / 100 : 0;
  if (construcao) {
    const { cfg } = await seguro(configDaLoja(loja.id), { cfg: null as never, salvo: false, falta: true });
    const dia = (b: (typeof bolMes)[number]) => b.saiu?.data ?? b.pagarEm;
    construcao.historia = historiaDaSemana({
      ini: construcao.ini, fim: construcao.fim, hoje, pctMeta: cfg?.pctMeta ?? 0, metaSemana: construcao.meta, fechamentos: fech,
      pagos: bolMes.filter((b) => b.pago && b.forma !== "Cartão").map((b) => ({ data: dia(b), valor: b.saiu?.valor ?? b.valor, forma: b.forma })),
    });
  }
  if (construcao?.historia) construcao.historia.aPagar = aPagarSemana;
  if (construcao && aPagarSemana) {
    construcao.aPagarSemana = aPagarSemana;
    construcao.vaiFechar = Math.round((construcao.vaiFechar - aPagarSemana) * 100) / 100;
    construcao.faltam = Math.round(Math.max(0, construcao.meta - construcao.construido + aPagarSemana) * 100) / 100;
  }
  // ── Conta da empresa agora: último saldo do Itaú − boletos pagos depois dele (Pix e cartões não entram: só se sabe no outro dia).
  // Boleto do mesmo dia do saldo entra só se foi lançado depois do saldo e ainda não aparece no extrato. ──
  const contaAgora = saldo ? await (async () => {
    const D = saldo.data;
    const bols = await seguro(boletosDaLoja(loja.id, somarDias(D, -20), hoje), []);
    const dia = (b: (typeof bols)[number]) => b.saiu?.data ?? b.pagarEm;
    // Fora: o que foi pago em dinheiro do caixa e o que a conciliação lançou a partir do próprio extrato (já está no saldo).
    // Pagamento do mesmo dia do saldo: se foi lançado como pago ANTES de você digitar o saldo, ele já saiu da conta
    // quando você olhou o app do banco (está dentro do saldo). Só o que foi lançado depois é descontado.
    const supabase = await supabaseServidor();
    const { data: sb } = await supabase.from("saldos_banco").select("atualizado_em").eq("loja_id", loja.id).eq("data", D).maybeSingle();
    const saldoEm = sb?.atualizado_em ? Date.parse(String(sb.atualizado_em)) : null;
    const mesmoDia = bols.filter((b) => b.pago && dia(b) === D && !b.saiu?.extrato).map((b) => b.id);
    const lancadoEm = new Map<string, number>();
    if (saldoEm && mesmoDia.length) {
      const { data: ts } = await supabase.from("boletos").select("id, atualizado_em").eq("loja_id", loja.id).in("id", mesmoDia);
      for (const t of ts ?? []) lancadoEm.set(String(t.id), Date.parse(String(t.atualizado_em)));
    }
    const depoisDoSaldo = (id: string) => !saldoEm || !lancadoEm.has(id) || lancadoEm.get(id)! > saldoEm;
    const pagos = bols.filter((b) => b.pago && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma) && !b.observacao.includes(MARCA_CONCILIACAO)
      && (dia(b) > D || (dia(b) === D && !b.saiu?.extrato && depoisDoSaldo(b.id))) && dia(b) <= hoje);
    const boletos = Math.round(pagos.reduce((s, b) => s + (b.saiu?.valor ?? b.valor), 0) * 100) / 100;
    return { data: D, saldo: saldo.saldo, boletos, qtd: pagos.length,
      lista: pagos.map((b) => ({ dia: dia(b), nome: b.fornecedor, forma: b.forma, valor: b.saiu?.valor ?? b.valor })).sort((a, b) => (a.dia < b.dia ? -1 : 1)), agora: Math.round((saldo.saldo - boletos) * 100) / 100 };
  })() : null;
  // ── Dinheiro da loja agora (mesma conta do Caixa da loja e do Cria Fluxo): ver dinheiroLoja.ts ──
  const dinheiroLoja = await seguro(dinheiroDaLoja(loja.id, hoje, fech), null);
  // Cartão do Itaú: quantos lançamentos do extrato ainda esperam resposta na Conciliação
  const conciliar = ext && !ext.falta && ext.lancamentos.length
    ? { pendentes: ext.lancamentos.filter((l) => l.origem === "pergunta").length, ate: ext.lancamentos.at(-1)!.data }
    : null;
  const ocultos = lerOcultos(ck.get(COOKIE_QUADROS)?.value);
  // Pagamentos não previstos do mês (lançados como "Pagamento não previsto" em Boletos)
  const np = bolMes.filter((b) => b.naoPrevisto);
  const naoPrevistos = np.length ? { valor: np.reduce((s, b) => s + b.valor, 0), qtd: np.length, mes } : null;

  const comparativo = comp?.dados?.base.map((b) => ({ data: b.data, fat: b.fat, cli: b.cli })) ?? null;

  // ── Clientes e ticket: o mês até ontem × os mesmos dias do mês passado (como na DRE) ──
  const porDiaV = new Map<string, { fat: number; cli: number }>();
  for (const b of comp?.dados?.base ?? []) if (b.diaTodo || !porDiaV.has(b.data)) porDiaV.set(b.data, { fat: b.fat, cli: b.cli });
  const somaOp = (de: string, ate: string) => {
    const o = { fat: 0, cli: 0, dias: 0 };
    for (const [d, x] of porDiaV) if (d >= de && d <= ate && x.cli > 0) { o.fat += x.fat; o.cli += x.cli; o.dias++; }
    return o.dias ? o : null;
  };
  const mesAnt = somarMes(mes, -1);
  const fimAnt = (() => { const n = Number(ontem.slice(8, 10)); const ult = new Date(Date.UTC(Number(mesAnt.slice(0, 4)), Number(mesAnt.slice(5, 7)), 0)).getUTCDate(); return `${mesAnt}-${String(Math.min(n, ult)).padStart(2, "0")}`; })();
  const opMes = ontem.startsWith(mes) ? somaOp(mes + "-01", ontem) : null;
  const opAnt = opMes ? somaOp(mesAnt + "-01", fimAnt) : null;
  const operacao = opMes ? { op: opMes, base: opAnt, nomeBase: `1 a ${Number(fimAnt.slice(8, 10))}/${mesAnt.slice(5, 7)}`, rotulo: `Clientes e ticket · ${nomeMesLongo(mes)} até ontem` } : null;
  const p = montarPainel({
    hoje, fechamentos: fech, comparativo,
    margem: pl?.dados?.margem ?? null, margemLidaEm: pl?.lidoEm,
    alertasOntem: (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem).length,
    previsao: prev ? { saldo: prev.saldo, dias: prev.dias, baseOutras: prev.baseOutras } : null,
    abertos: abertos.map((b) => ({ pagarEm: b.pagarEm, valor: b.valor })),
  });
  const atrasados = abertos.filter((b) => b.pagarEm < hoje);

  // ── Hoje hora a hora ──
  const hora = horaNumero();
  const ph = pl?.dados?.porHora;
  const hh = ph ? montarHoraHora({ hoje, hora, inicio: ph.inicio, dias: ph.dias }) : null;

  // ── Metas do mês ──
  const av = avaliarMetas({ hoje, metas: mt.metas, dados: { fechamentos: fech, comparativo, margem: pl?.dados?.margem ?? null } });
  const definidas = !!mt.metas && Object.keys(mt.metas.valores).length > 0;

  // ── Capacidade de pagamento: esta semana e a que vem (a desta semana fica guardada para o fechamento) ──
  const seg = segundaDa(hoje);
  const semanas = prev ? [semanaDaPrevisao(prev.dias, seg, prev.saldo.saldo), semanaDaPrevisao(prev.dias, somarDias(seg, 7), prev.saldo.saldo)] : [];
  if (semanas[0] && !mt.falta) await seguro(guardarPrevisaoSemana(loja.id, seg, paraGuardar(semanas[0])), undefined);

  // ── Faixa "Dados": o que está em dia e, se não está, como resolver ──
  const dados: ItemDado[] = [];
  if (!hh) dados.push({ ok: false, texto: "Venda por hora não ligada" });
  else if (hh.parou) dados.push({ ok: false, texto: `Venda por hora parou às ${hh.ultimaHora}h. O computador da loja está ligado?`, link: { href: "#hora", texto: "Como resolver" } });
  else if (hh.temHoje) dados.push({ ok: true, texto: `Venda hora a hora · até ${hh.ultimaHora}h` });
  else dados.push({ ok: hora < 8, texto: hora < 8 ? "Venda de hoje chega a partir das 7h" : "Venda de hoje ainda não chegou. O computador da loja está ligado?" });
  dados.push(p.lancado ? { ok: true, texto: "Fechamento de ontem" } : { ok: false, texto: "Fechamento de ontem não lançado", link: { href: "/banco/fluxo", texto: "Lançar" } });
  const margemOntem = (pl?.dados?.margem ?? []).some((m) => m.data === ontem && m.margemReal != null);
  dados.push(margemOntem ? { ok: true, texto: "Margem de ontem" } : { ok: false, texto: "Margem de ontem não chegou (rotina das 19h10 no computador da loja)" });
  if (!saldo) dados.push({ ok: false, texto: "Saldo do Itaú não informado", link: { href: "/#saldo", texto: "Informar" } });
  else dados.push(saldo.data < somarDias(hoje, -1) ? { ok: false, texto: `Saldo Itaú é de ${ddmm(saldo.data)}`, link: { href: "/#saldo", texto: "Atualizar" } } : { ok: true, texto: `Saldo Itaú · ${ddmm(saldo.data)}` });
  if (mt.falta) dados.push({ ok: false, texto: "Metas: falta criar a tabela no banco", link: { href: "/vendas/metas", texto: "Como resolver" } });

  // ── Pendências (o mais grave primeiro) ──
  const itens: ItemAtencao[] = pendencias.filter((x) => !/saldo/i.test(x.titulo) || !/desatualizado/i.test(x.titulo)).map((x) => ({
    gravidade: x.gravidade, titulo: x.titulo, texto: x.texto, valor: /^[\d-]|R\$/.test(x.valor) ? x.valor : undefined,
    acao: { href: x.link, texto: x.link.includes("saldo") ? "Informar saldo" : "Abrir boletos" },
    boletos: /atrasad/.test(x.titulo) ? atrasados.slice(0, 8).map((b) => ({ id: b.id, fornecedor: b.fornecedor, valor: brl(b.valor), data: ddmm(b.pagarEm) })) : undefined,
  }));
  if (saldo && saldo.data < somarDias(hoje, -1)) itens.push({ gravidade: "warn", titulo: "Atualize o saldo do Itaú", texto: `O último saldo informado é de ${ddmm(saldo.data)}.`, acao: { href: "/#saldo", texto: "Atualizar" } });
  if (!p.lancado) itens.push({ gravidade: "warn", titulo: `Lançar o fechamento de ${diaCurto(ontem)}`, texto: "Com ele entram a venda, o caixa e a previsão do banco.", acao: { href: "/banco/fluxo", texto: "Lançar" } });
  if (p.pior && p.pior.saldo < 0) itens.push({ gravidade: "warn", titulo: `Saldo previsto abaixo de zero em ${diaCurto(p.pior.data)}`, texto: "Veja o dia a dia para planejar os pagamentos da semana.", valor: brl(p.pior.saldo), acao: { href: "/cria-fluxo", texto: "Ver previsão" } });
  if (p.difOntem !== null && p.difOntem < -10) itens.push({ gravidade: "warn", titulo: `Conferir o caixa de ontem (faltou ${brl(-p.difOntem)})`, texto: "Confira a contagem do dinheiro e as sangrias do dia.", acao: { href: "/banco/fluxo", texto: "Ver fechamento" } });
  const alertas = (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem);
  if (alertas.length) itens.push({ gravidade: "warn", titulo: `${alertas.length} produto${alertas.length > 1 ? "s" : ""} com prejuízo ou custo errado`, texto: alertas.slice(0, 3).map((a) => a.produto).join(", ") + (alertas.length > 3 ? "…" : ""), acao: { href: "/margem/alertas", texto: "Corrigir" } });
  if (notas.length) itens.push({ gravidade: notas.some((n) => n.dias >= 2) ? "bad" : "warn", titulo: `${notas.length} nota${notas.length > 1 ? "s" : ""} fiscal${notas.length > 1 ? "is" : ""} para lançar`, texto: notas.slice(0, 3).map((n) => n.nome ?? (n.fantasia || n.emitente)).join(", ") + (notas.length > 3 ? "…" : ""), valor: brl(notas.reduce((s, n) => s + n.valor, 0)), acao: { href: "/compras/notas", texto: "Ver notas" } });
  for (const z of prazos.filter((z) => z.gravidade !== "info")) itens.push({ gravidade: z.gravidade as "bad" | "warn", titulo: z.titulo, texto: z.texto, acao: { href: z.link, texto: ddmm(z.data) } });
  const chkPend = chk ? chk.blocos.filter((b) => situacao(b, chk.respostas[b.id]) === "pendente") : [];
  if (chkPend.length) itens.push({ gravidade: "warn", titulo: `Checklist do dia: ${chkPend.length} de ${chk!.blocos.length}`, texto: chkPend.map((b) => b.titulo.replace(/ \(.*\)$/, "")).join(" · "), acao: { href: "/checklist", texto: "Abrir" } });
  itens.sort((a, b) => (a.gravidade === b.gravidade ? 0 : a.gravidade === "bad" ? -1 : 1));

  // ── Resumo para o WhatsApp (o botão abre o WhatsApp do aparelho com o texto pronto; quem envia é a pessoa) ──
  const linhaVenda = (d: (typeof p.vendas)[number]) => d.falta ? `${d.rotulo}: sem dado` : `${d.rotulo}: ${d.valor}${d.delta ? ` (${d.delta.sobe ? "▲" : "▼"} ${d.delta.texto})` : ""}`;
  const deHoje = abertos.filter((b) => b.pagarEm === hoje);
  const somaV = (l: { valor: number }[]) => l.reduce((s, b) => s + b.valor, 0);
  const whats = [
    `📊 *${loja.nome}* · ${diaCurto(hoje)}`,
    hh?.temHoje ? `Hoje até ${hh.hora}h: ${brl(hh.vendido)}${hh.variacaoTxt ? ` (${(hh.variacao ?? 0) >= 0 ? "▲" : "▼"} ${hh.variacaoTxt} vs ${hh.nomeAnt})` : ""}` : "",
    linhaVenda(p.vendas[0]),
    linhaVenda(p.vendas[1]),
    `💳 Boletos hoje: ${deHoje.length ? `${brl(somaV(deHoje))} (${deHoje.length})` : "nenhum"}${atrasados.length ? ` · ⚠️ atrasados: ${brl(somaV(atrasados))} (${atrasados.length})` : ""}`,
    saldo ? `🏦 Saldo Itaú (${ddmm(saldo.data)}): ${brl(saldo.saldo)}${p.pior ? ` · menor saldo previsto: ${brl(p.pior.saldo)} em ${diaCurto(p.pior.data)}` : ""}` : "🏦 Saldo Itaú: não informado",
    p.difOntem !== null && Math.abs(p.difOntem) >= 1 ? `🧾 Caixa de ontem: ${p.difOntem >= 0 ? "sobrou" : "faltou"} ${brl(Math.abs(p.difOntem))}` : "",
    itens.length ? `✅ Pendências (${itens.length}):\n${itens.slice(0, 5).map((x) => "• " + x.titulo).join("\n")}` : "✅ Sem pendências",
  ].filter(Boolean).join("\n");
  // O mesmo resumo em forma de imagem (dashboard)
  const tomDe = (d: (typeof p.vendas)[number]): Tom => (d.delta?.bom == null ? "" : d.delta.bom ? "bom" : "ruim");
  const kpi = (d: (typeof p.vendas)[number], rot: string) => ({ rot, v: d.falta ? "—" : d.valor, delta: d.delta ? `${d.delta.sobe ? "▲" : "▼"} ${d.delta.texto}` : undefined, tom: tomDe(d) });
  const resumo: ResumoFoto = {
    loja: loja.nome, data: diaCurto(hoje) + "/" + hoje.slice(0, 4), hora: horaAgora(),
    kpis: [
      hh?.temHoje
        ? { rot: `Hoje até ${hh.hora}h`, v: brl(hh.vendido), delta: hh.variacaoTxt ? `${(hh.variacao ?? 0) >= 0 ? "▲" : "▼"} ${hh.variacaoTxt} vs ${hh.nomeAnt}` : undefined, tom: (hh.variacao ?? 0) >= 0 ? "bom" as Tom : "ruim" as Tom }
        : { rot: "Hoje", v: "—", sub: "venda ainda não chegou" },
      kpi(p.vendas[0], "Ontem · " + diaCurto(ontem)),
      kpi(p.vendas[1], "Mês até agora"),
    ],
    barras: p.colunas.filter((c) => c.valor).slice(-7).map((c) => ({ rot: c.dica[0] ?? c.rotulo, v: c.valor!, ref: c.ref ?? null, ontem: !!c.destaque })),
    linhas: [
      { rot: "Boletos de hoje", v: deHoje.length ? `${brl(somaV(deHoje))} (${deHoje.length})` : "nenhum" },
      { rot: "Atrasados", v: atrasados.length ? `${brl(somaV(atrasados))} (${atrasados.length})` : "nenhum", tom: atrasados.length ? "ruim" : "bom" },
      { rot: saldo ? `Saldo Itaú · ${ddmm(saldo.data)}` : "Saldo Itaú", v: saldo ? brl(saldo.saldo) : "não informado" },
      ...(p.pior ? [{ rot: `Menor saldo · ${diaCurto(p.pior.data)}`, v: brl(p.pior.saldo), tom: (p.pior.saldo < 0 ? "ruim" : "") as Tom }] : []),
      ...(p.difOntem !== null ? [{ rot: "Caixa de ontem", v: Math.abs(p.difOntem) < 1 ? "bateu" : `${p.difOntem > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(p.difOntem))}`, tom: (p.difOntem < -10 ? "ruim" : "") as Tom }] : []),
      ...(naoPrevistos ? [{ rot: "Não previstos no mês", v: brl(naoPrevistos.valor) }] : []),
    ],
    pend: itens.slice(0, 5).map((x) => x.titulo),
  };
  return {
    props: {
      nome: loja.nome, hoje, hora: horaAgora(), saudacao: saudacao(), p, itens, conta: LOJA.banco.conta,
      hh, semanas, dados, operacao, conciliar, ocultos, naoPrevistos, whats, foto: codificar(resumo),
      metas: { nome: nomeMesLongo(mes), linhas: av.linhas, resumo: av.resumo, definidas, foco: FOCOS.find((f) => f.id === mt.metas?.foco)?.titulo ?? null },
      contaAgora, construcao, dinheiroLoja,
      saldo: saldo ? { rotulo: `Saldo Itaú · ${ddmm(saldo.data)}`, valor: brl(saldo.saldo), velho: saldo.data < somarDias(hoje, -1) } : null,
    },
    whats, resumo,
  };
}
