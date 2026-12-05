// Painel: a loja em 5 segundos.
// 1. Topo em destaque (faixa laranja): venda de ontem e venda do mês, com gráfico em onda;
// 2. cartões compactos, um número cada, com comparação (▲▼), mini gráfico e "i" (de onde vem o número);
// 3. gráficos: venda dos últimos 14 dias (com a semana anterior), formas de pagamento, saldo previsto, pagamentos;
// 4. Pendências: lista curta, o mais grave primeiro, cada item com o botão que resolve.
import { redirect } from "next/navigation";
import type { ItemAtencao } from "@/components/painel/Atencao";
import { PainelTela } from "@/components/painel/PainelTela";
import { brl } from "@/lib/formato";
import { ddmm, somarDias } from "@/lib/datas";
import { fechamentosDaLoja, lojaAtual, resumoDoDia } from "@/lib/dados";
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

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);

const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
function saudacao() {
  const h = Number(new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default async function Painel() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const { hoje, saldo, abertos, pendencias } = await resumoDoDia(loja.id);
  const mes = hoje.slice(0, 7);
  const ontem = somarDias(hoje, -1);

  const [fech, prev, pl, comp, prazos, notas, chk] = await Promise.all([
    seguro(fechamentosDaLoja(loja.id, somarMes(mes, -1) + "-01", hoje), []),
    seguro(previsaoDaLoja(loja, hoje, 10), null),
    seguro(painelDaLoja(loja.cnpj), null),
    seguro(comparativoDaLoja(loja.cnpj), null),
    ["dono", "gerente"].includes(loja.papel) ? prazosDoPainel(hoje) : Promise.resolve([] as Prazo[]),
    notasDoPainel(loja.id, hoje),
    montarChecklist(loja, hoje).catch(() => null),
  ]);

  const p = montarPainel({
    hoje, fechamentos: fech,
    comparativo: comp?.dados?.base.map((b) => ({ data: b.data, fat: b.fat, cli: b.cli })) ?? null,
    margem: pl?.dados?.margem ?? null, margemLidaEm: pl?.lidoEm,
    alertasOntem: (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem).length,
    previsao: prev ? { saldo: prev.saldo, dias: prev.dias, baseOutras: prev.baseOutras } : null,
    abertos: abertos.map((b) => ({ pagarEm: b.pagarEm, valor: b.valor })),
  });
  const atrasados = abertos.filter((b) => b.pagarEm < hoje);

  // ── Pendências (o mais grave primeiro) ──
  const itens: ItemAtencao[] = pendencias.filter((x) => !/saldo/i.test(x.titulo) || !/desatualizado/i.test(x.titulo)).map((x) => ({
    gravidade: x.gravidade, titulo: x.titulo, texto: x.texto, valor: /^[\d-]|R\$/.test(x.valor) ? x.valor : undefined,
    acao: { href: x.link, texto: x.link.includes("saldo") ? "Informar saldo" : "Abrir boletos" },
    boletos: /atrasad/.test(x.titulo) ? atrasados.slice(0, 8).map((b) => ({ id: b.id, fornecedor: b.fornecedor, valor: brl(b.valor), data: ddmm(b.pagarEm) })) : undefined,
  }));
  if (saldo && saldo.data < somarDias(hoje, -1)) itens.push({ gravidade: "warn", titulo: "Atualize o saldo do Itaú", texto: `O último saldo informado é de ${ddmm(saldo.data)}.`, acao: { href: "/#saldo", texto: "Atualizar" } });
  if (!p.lancado) itens.push({ gravidade: "warn", titulo: `Lançar o fechamento de ${diaCurto(ontem)}`, texto: "Com ele entram a venda, o caixa e a previsão do banco.", acao: { href: "/banco/fluxo", texto: "Lançar" } });
  if (p.pior && p.pior.saldo < 0) itens.push({ gravidade: "warn", titulo: `Saldo previsto abaixo de zero em ${diaCurto(p.pior.data)}`, texto: "Veja o dia a dia para planejar os pagamentos da semana.", valor: brl(p.pior.saldo), acao: { href: "/banco/previsao", texto: "Ver previsão" } });
  if (p.difOntem !== null && p.difOntem < -10) itens.push({ gravidade: "warn", titulo: `Conferir o caixa de ontem (faltou ${brl(-p.difOntem)})`, texto: "Confira a contagem do dinheiro e as sangrias do dia.", acao: { href: "/banco/fluxo", texto: "Ver fechamento" } });
  const alertas = (pl?.dados?.alertas ?? []).filter((a) => a.data === ontem);
  if (alertas.length) itens.push({ gravidade: "warn", titulo: `${alertas.length} produto${alertas.length > 1 ? "s" : ""} com prejuízo ou custo errado`, texto: alertas.slice(0, 3).map((a) => a.produto).join(", ") + (alertas.length > 3 ? "…" : ""), acao: { href: "/margem/alertas", texto: "Corrigir" } });
  if (notas.length) itens.push({ gravidade: notas.some((n) => n.dias >= 2) ? "bad" : "warn", titulo: `${notas.length} nota${notas.length > 1 ? "s" : ""} fiscal${notas.length > 1 ? "is" : ""} para lançar`, texto: notas.slice(0, 3).map((n) => n.nome ?? (n.fantasia || n.emitente)).join(", ") + (notas.length > 3 ? "…" : ""), valor: brl(notas.reduce((s, n) => s + n.valor, 0)), acao: { href: "/compras/notas", texto: "Ver notas" } });
  for (const z of prazos.filter((z) => z.gravidade !== "info")) itens.push({ gravidade: z.gravidade as "bad" | "warn", titulo: z.titulo, texto: z.texto, acao: { href: z.link, texto: ddmm(z.data) } });
  const chkPend = chk ? chk.blocos.filter((b) => situacao(b, chk.respostas[b.id]) === "pendente") : [];
  if (chkPend.length) itens.push({ gravidade: "warn", titulo: `Checklist do dia: ${chkPend.length} de ${chk!.blocos.length}`, texto: chkPend.map((b) => b.titulo.replace(/ \(.*\)$/, "")).join(" · "), acao: { href: "/checklist", texto: "Abrir" } });
  itens.sort((a, b) => (a.gravidade === b.gravidade ? 0 : a.gravidade === "bad" ? -1 : 1));

  return (
    <PainelTela
      nome={loja.nome} hoje={hoje} hora={horaAgora()} saudacao={saudacao()} p={p} itens={itens} conta={LOJA.banco.conta}
      saldo={saldo ? { rotulo: `Saldo Itaú · ${ddmm(saldo.data)}`, valor: brl(saldo.saldo), velho: saldo.data < somarDias(hoje, -1) } : null}
    />
  );
}
