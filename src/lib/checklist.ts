import "server-only";
// Checklist diário do gestor: os mesmos blocos da tarefa "Checklist diário de compras e pagamentos",
// calculados com os dados do site (boletos, fechamentos, notas, planilhas). Cada bloco diz se está em dia
// e, quando precisa, a pergunta que o gestor responde (a resposta fica em checklist_respostas).
import { boletosDaLoja, fechamentosDaLoja, type Boleto, type Loja } from "@/lib/dados";
import { ddmm, diaUtil, somarDias } from "@/lib/datas";
import { brl, pc, pct, soma } from "@/lib/formato";
import { conferido, diferenca, type Fechamento } from "@/lib/fluxo";
import { carregarNotas, precisaAtencao, type NotaTela } from "@/lib/notas";
import { semanasComNotas } from "@/lib/semanaComNotas";
import { previsaoDaLoja } from "@/lib/previsaoLoja";
import { semanasDeCompras } from "@/lib/planilhas/semanaCompras";
import { painelDaLoja } from "@/lib/planilhas/painel";
import { comparativoDaLoja } from "@/lib/planilhas/comparativo";
import { conciliacoesDaLoja } from "@/lib/planilhas/conciliacao";
import { roteirosDaLoja, semanaDeHoje } from "@/lib/planilhas/teto";
import { chaveFornecedor } from "@/lib/planilhas/lerCompras";
import { separarFornecedor } from "@/lib/planilhas/lerSemana";
import { contaDaEmpresa } from "@/lib/contaEmpresa";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type Bloco = {
  id: string;
  titulo: string;
  /** true = em dia (nada a fazer); false = pede atenção; null = sem dado para conferir */
  ok: boolean | null;
  linhas: { texto: string; alerta?: boolean }[];
  pergunta?: string;
  link?: { href: string; texto: string };
};
export type Resposta = { feito: boolean; resposta: string; por: string | null; em: string };
export type Checklist = { hoje: string; ontem: string; blocos: Bloco[]; respostas: Record<string, Resposta>; semTabela: boolean };

const LIMITE_VARIAVEIS = 5000;
const PROVISAO = 0.7;
const FIXAS_PADRAO = ["VENEZA", "COCA", "CANAA", "PANCO", "MAESTRO", "AVESABOR"];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const diaSemana = (iso: string) => DIAS[new Date(iso + "T12:00:00Z").getUTCDay()];
const lista = <T,>(l: T[], max: number, f: (x: T) => string) => [...l.slice(0, max).map(f), ...(l.length > max ? [`e mais ${l.length - max}`] : [])];
const nomeCurto = (f: string) => separarFornecedor(f).nome;
const perto = (a: number, b: number) => Math.abs(a - b) < 0.06;
const seguro = async <T,>(p: Promise<T>, padrao: T): Promise<T> => { try { return await p; } catch { return padrao; } };

/** Mesma chave de fornecedor nos dois lados (um contém o outro, ou os 5 primeiros caracteres batem). */
function mesmoFornecedor(a: string, b: string) {
  const x = chaveFornecedor(nomeCurto(a)), y = chaveFornecedor(nomeCurto(b));
  if (!x || !y) return false;
  return x.includes(y) || y.includes(x) || (x.length >= 5 && y.length >= 5 && x.slice(0, 5) === y.slice(0, 5));
}

export async function montarChecklist(loja: Loja, hoje: string): Promise<Checklist> {
  const ontem = somarDias(hoje, -1);
  const inicioMes = ontem.slice(0, 8) + "01";
  const segunda = new Date(hoje + "T12:00:00Z").getUTCDay() === 1;
  const supabase = await supabaseServidor();

  const [boletos, fech, semanasPl, notasR, prev, painel, comp, rot, conc, resp] = await Promise.all([
    seguro(boletosDaLoja(loja.id, somarDias(hoje, -90), somarDias(hoje, 30)), [] as Boleto[]),
    seguro(fechamentosDaLoja(loja.id, inicioMes < somarDias(ontem, -8) ? inicioMes : somarDias(ontem, -8), hoje), [] as Fechamento[]),
    seguro(semanasDeCompras(loja.id), { semanas: [], lidoEm: "", erro: "erro ao ler" }),
    seguro(carregarNotas(loja.id, somarDias(hoje, -60)), { notas: [] as NotaTela[], fornecedores: [], erro: null }),
    seguro(previsaoDaLoja(loja, hoje, 5), null),
    seguro(painelDaLoja(loja.cnpj), null),
    seguro(comparativoDaLoja(loja.cnpj), null),
    seguro(roteirosDaLoja(loja.cnpj, hoje), null),
    segunda ? seguro(conciliacoesDaLoja(loja.cnpj), null) : Promise.resolve(null),
    supabase.from("checklist_respostas").select("item, feito, resposta, por, em").eq("loja_id", loja.id).eq("dia", hoje),
  ]);
  const doSite = boletos.filter((b) => b.documento).map((b) => ({ id: b.id, fornecedor: b.fornecedor, documento: b.documento, vencimento: b.vencimento, valor: b.valor, pago: b.pago }));
  const semanas = semanasComNotas(semanasPl.semanas, notasR.notas, doSite);
  const fOntem = fech.find((f) => f.data === ontem);
  const blocos: Bloco[] = [];

  // 1. Compras de ontem: SEMANA × BASE DE NOTAS (Boletos), provisão do dia e variáveis da semana que vem
  {
    const compras = semanas.flatMap((s) => s.dias).find((d) => d.data === ontem)?.compras ?? [];
    const linhas: Bloco["linhas"] = lista(compras, 8, (c) => `${nomeCurto(c.fornecedor)} · ${brl(c.valor)} · ${c.aVista ? "à vista" : "vence " + c.venc}`).map((texto) => ({ texto }));
    const soSemana = compras.filter((c) => !c.aVista && !c.site).filter((c) => {
      const nf = /NF\s*([\d.]+)/i.exec(c.fornecedor)?.[1]?.replace(/\D/g, "");
      const cand = boletos.filter((b) => mesmoFornecedor(b.fornecedor, c.fornecedor) && b.vencimento >= somarDias(ontem, -5));
      if (cand.some((b) => perto(b.valor, c.valor))) return false;
      const porDoc = new Map<string, number>();
      for (const b of cand) porDoc.set(b.documento.replace(/\D/g, ""), (porDoc.get(b.documento.replace(/\D/g, "")) ?? 0) + b.valor);
      if (nf && porDoc.has(nf)) return false;
      return ![...porDoc.values()].some((v) => perto(v, c.valor));
    });
    for (const c of soSemana) linhas.push({ texto: `${nomeCurto(c.fornecedor)} (${brl(c.valor)}) está na SEMANA, mas não achei na BASE DE NOTAS`, alerta: true });

    const total = soma(compras.map((c) => c.valor));
    const venda = fOntem?.vendaSistema ?? 0;
    const prov = venda * PROVISAO;
    const passouProv = venda > 0 && total > prov;
    if (compras.length) linhas.push({ texto: venda ? `Total ${brl(total)} × provisão do dia ${brl(prov)} (70% da venda de ${brl(venda)}): ${passouProv ? "passou " + brl(total - prov) : "dentro"}` : `Total ${brl(total)} (venda de ontem ainda não lançada para comparar)`, alerta: passouProv });

    // variáveis que vencem na semana que vem (fixas = roteiro da semana + as de sempre)
    const seg = somarDias(hoje, 7 - ((new Date(hoje + "T12:00:00Z").getUTCDay() + 6) % 7));
    const dom = somarDias(seg, 6);
    const qual = rot ? semanaDeHoje(rot.roteiros, hoje) : null;
    const itensRot = qual ? rot!.roteiros.find((r) => r.mes === qual.mes)?.semanas.find((s) => s.n === qual.n)?.itens ?? [] : [];
    const fixas = [...FIXAS_PADRAO, ...itensRot.filter((i) => /fix/i.test(i.tipo)).flatMap((i) => i.fornecedor.split("/").map(chaveFornecedor))].filter((k) => k.length >= 3);
    const ehFixa = (f: string) => { const k = chaveFornecedor(f); return fixas.some((c) => k.includes(c) || c.includes(k)); };
    const varProx = boletos.filter((b) => b.pagarEm >= seg && b.pagarEm <= dom && !ehFixa(b.fornecedor) && !["Sangria", "Dinheiro", "Cartão"].includes(b.forma));
    const sobra = LIMITE_VARIAVEIS - soma(varProx.map((b) => b.valor));
    linhas.push({ texto: `Variáveis que vencem de ${ddmm(seg)} a ${ddmm(dom)}: ${brl(LIMITE_VARIAVEIS - sobra)} de ${brl(LIMITE_VARIAVEIS)} · ${sobra >= 0 ? "ainda cabem " + brl(sobra) : "passou " + brl(-sobra)}`, alerta: sobra < 0 });

    const ok = !soSemana.length && !passouProv && sobra >= 0;
    blocos.push({
      id: "compras", titulo: `Compras de ontem (${diaSemana(ontem)} ${ddmm(ontem)})`, ok,
      linhas: compras.length ? linhas : [{ texto: semanasPl.erro ? `Não consegui ler a aba SEMANA: ${semanasPl.erro}` : "Nenhuma compra lançada na SEMANA para ontem." }, ...linhas.slice(-1)],
      pergunta: ok ? undefined : [soSemana.length ? `${soSemana.map((c) => nomeCurto(c.fornecedor)).join(", ")} está só na SEMANA: pode lançar em Boletos?` : "", passouProv ? `A compra de ontem passou a provisão em ${brl(total - prov)}: foi combinada?` : "", sobra < 0 ? `As variáveis da semana que vem já passaram ${brl(-sobra)} do limite: o que segurar?` : ""].filter(Boolean).join(" "),
      link: { href: "/compras", texto: "Ver a semana de compras" },
    });
  }

  // 2. Boletos: atrasados e de hoje
  {
    const abertos = boletos.filter((b) => !b.pago);
    const atrasados = abertos.filter((b) => b.pagarEm < hoje);
    const deHoje = abertos.filter((b) => b.pagarEm === hoje);
    const linhas: Bloco["linhas"] = [];
    if (atrasados.length) {
      linhas.push({ texto: `${atrasados.length} em atraso, ${brl(soma(atrasados.map((b) => b.valor)))}:`, alerta: true });
      linhas.push(...lista(atrasados, 6, (b) => `${ddmm(b.pagarEm)} · ${b.fornecedor} · ${brl(b.valor)}`).map((texto) => ({ texto, alerta: true })));
    } else linhas.push({ texto: "Nenhum boleto atrasado." });
    linhas.push({ texto: deHoje.length ? `Hoje: ${deHoje.length} boleto${deHoje.length > 1 ? "s" : ""}, ${brl(soma(deHoje.map((b) => b.valor)))}` : "Nada para pagar hoje." });
    linhas.push(...lista(deHoje, 6, (b) => `${b.fornecedor} · ${brl(b.valor)}`).map((texto) => ({ texto })));
    const conferir = abertos.filter((b) => /CONFERIR|ATEN[CÇ][AÃ]O/i.test(b.observacao)).slice(0, 3);
    for (const b of conferir) linhas.push({ texto: `Conferir: ${b.fornecedor} ${brl(b.valor)} · ${b.observacao.length > 90 ? b.observacao.slice(0, 90) + "…" : b.observacao}`, alerta: true });
    blocos.push({
      id: "boletos", titulo: "Boletos", ok: !atrasados.length && !conferir.length, linhas,
      pergunta: atrasados.length ? `Os boletos atrasados (${[...new Set(atrasados.slice(0, 3).map((b) => b.fornecedor))].join(", ")}${atrasados.length > 3 ? "…" : ""}) foram pagos? Se sim, marque como pago em Boletos.` : conferir.length ? "Os itens marcados para conferir já foram vistos?" : undefined,
      link: { href: "/boletos", texto: "Abrir Boletos" },
    });
  }

  // 3. Banco × próximos 3 dias
  {
    if (!prev) {
      blocos.push({ id: "banco", titulo: "Banco × próximos 3 dias", ok: false, linhas: [{ texto: "Saldo do Itaú não informado: sem ele não dá para prever.", alerta: true }], pergunta: "Qual o saldo do Itaú hoje? Informe no Painel.", link: { href: "/#saldo", texto: "Informar saldo" } });
    } else {
      const ate = somarDias(hoje, 3);
      const proximos = prev.dias.filter((d) => d.data >= hoje && d.data <= ate);
      const pior = proximos.reduce((a, b) => (b.saldo < a.saldo ? b : a), proximos[0] ?? prev.dias.at(-1)!);
      const velho = prev.saldo.data < somarDias(hoje, -2);
      const linhas: Bloco["linhas"] = [
        { texto: `Saldo informado: ${brl(prev.saldo.saldo)} em ${ddmm(prev.saldo.data)}${velho ? " (mais de 2 dias)" : ""}`, alerta: velho },
        ...proximos.map((d) => ({ texto: `${diaSemana(d.data)} ${ddmm(d.data)}: entra ${brl(d.entradas)} · sai ${brl(d.saidas)} · fica ${brl(d.saldo)}`, alerta: d.saldo < 0 })),
      ];
      if (pior) linhas.push({ texto: `Menor saldo: ${brl(pior.saldo)} em ${diaSemana(pior.data)} ${ddmm(pior.data)}`, alerta: pior.saldo < 0 });
      blocos.push({
        id: "banco", titulo: "Banco × próximos 3 dias", ok: !velho && (!pior || pior.saldo >= 0), linhas,
        pergunta: velho ? "Qual o saldo do Itaú hoje? Informe no Painel." : pior && pior.saldo < 0 ? `O saldo fica negativo em ${ddmm(pior.data)}: o que vai fazer (segurar pagamento, cobrir a conta)?` : undefined,
        link: { href: velho ? "/#saldo" : "/cria-fluxo", texto: velho ? "Informar saldo" : "Ver previsão" },
      });
    }
  }

  // 3b. Conferência do saldo do Itaú: o saldo informado × o previsto (saldo anterior + vendas que caíram − pagos)
  {
    const c = await seguro(contaDaEmpresa(loja.id, hoje), null);
    const cf = c?.conf;
    if (cf) {
      const espera = cf.faltaFech.length > 0;
      const linhas: Bloco["linhas"] = [
        { texto: `Saldo de ${ddmm(cf.de)}: ${brl(cf.saldoDe)}` },
        { texto: `+ Pix ${brl(cf.entrou.pix)} · débito ${brl(cf.entrou.debito)} · crédito e vale ${brl(cf.entrou.creditoVale)}` },
        { texto: `− Pago pela conta: ${brl(cf.pago)}` },
        { texto: `= Previsto para ${ddmm(cf.para)}: ${brl(cf.previsto)} · você informou ${brl(cf.informado)}` },
        espera ? { texto: `Falta o fechamento de ${cf.faltaFech.map((d) => ddmm(d)).join(", ")} para conferir.`, alerta: true }
          : { texto: cf.bateu ? `Bateu (diferença de ${brl(cf.diferenca)}, dentro da taxa dos cartões)` : `Diferença: ${cf.diferenca > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(cf.diferenca))}`, alerta: !cf.bateu },
      ];
      blocos.push({
        id: "saldo-" + cf.para, titulo: `Saldo do Itaú em ${ddmm(cf.para)} × previsto`, ok: espera ? null : cf.bateu, linhas,
        pergunta: espera ? "Lance o fechamento que falta para o site conferir o saldo." : cf.bateu ? undefined
          : `O saldo do Itaú em ${ddmm(cf.para)} veio ${brl(Math.abs(cf.diferenca))} ${cf.diferenca > 0 ? "acima" : "abaixo"} do previsto. O que ${cf.diferenca > 0 ? "entrou" : "saiu"} da conta sem estar lançado (tarifa, pagamento, Pix, depósito)?`,
        link: { href: espera ? "/banco/fluxo" : "/boletos", texto: espera ? "Lançar fechamento" : "Abrir Boletos" },
      });
    }
  }

  // 4. CMV do mês (compras ÷ venda, até ontem)
  {
    const doMes = fech.filter((f) => f.data >= inicioMes && f.data <= ontem);
    const venda = soma(doMes.map((f) => f.vendaSistema)), compras = soma(doMes.map((f) => f.compras));
    const cmv = venda ? compras / venda : null;
    blocos.push({
      id: "cmv", titulo: "CMV do mês", ok: cmv == null ? null : cmv <= 0.7,
      linhas: cmv == null ? [{ texto: "Sem venda lançada no mês para calcular." }] : [
        { texto: `Compras ${brl(compras)} ÷ venda ${brl(venda)} = ${pc(cmv)} (limite 70%)`, alerta: cmv > 0.7 },
        { texto: cmv > 0.7 ? `Passou ${pc(cmv - 0.7)} do limite: ${brl(compras - venda * 0.7)} a mais em compras.` : `Dentro: ainda cabem ${brl(venda * 0.7 - compras)} no mês, pela venda até ontem.` },
      ],
      link: { href: "/compras/teto", texto: "Ver compras do mês" },
    });
  }

  // 5. Caixa de ontem e sangria
  {
    const lancado = fOntem && (fOntem.vendaSistema > 0 || conferido(fOntem) > 0);
    if (!lancado) {
      blocos.push({ id: "caixa", titulo: `Caixa de ontem (${ddmm(ontem)})`, ok: diaUtil(ontem) || new Date(ontem + "T12:00:00Z").getUTCDay() === 0 ? false : null, linhas: [{ texto: "Fechamento de caixa de ontem ainda não lançado.", alerta: true }], pergunta: "Lance o fechamento de caixa de ontem (dinheiro, cartões, Pix, venda do sistema e sangria).", link: { href: "/banco/fluxo", texto: "Lançar fechamento" } });
    } else {
      const f = fOntem!;
      const dif = diferenca(f);
      const difMes = soma(fech.filter((x) => x.data >= inicioMes && x.data <= ontem).map(diferenca));
      const pagoComSangria = soma(boletos.filter((b) => b.pagarEm === ontem && ["Sangria", "Dinheiro"].includes(b.forma)).map((b) => b.valor));
      const semDestino = f.sangria - pagoComSangria - f.contaVariavel;
      const linhas: Bloco["linhas"] = [
        { texto: `Venda do sistema ${brl(f.vendaSistema)} · conferido ${brl(conferido(f))}` },
        { texto: `Diferença: ${dif === 0 ? "bateu" : (dif > 0 ? "sobrou " : "faltou ") + brl(Math.abs(dif))} · no mês: ${brl(difMes)}`, alerta: dif < -10 },
        { texto: `Sangria ${brl(f.sangria)} · compras pagas na sangria ${brl(pagoComSangria)} · conta variável ${brl(f.contaVariavel)}` },
      ];
      if (semDestino > 1) linhas.push({ texto: `Sangria sem destino: ${brl(semDestino)}`, alerta: true });
      blocos.push({
        id: "caixa", titulo: `Caixa de ontem (${ddmm(ontem)})`, ok: dif >= -10 && semDestino <= 1, linhas,
        pergunta: [semDestino > 1 ? `A sangria de ${brl(semDestino)} de ontem foi para quê?` : "", dif < -10 ? `Faltou ${brl(-dif)} no caixa: já sabe o motivo?` : ""].filter(Boolean).join(" ") || undefined,
        link: { href: "/banco/caixa", texto: "Ver caixa da loja" },
      });
    }
  }

  // 6. Margem de ontem
  {
    const m = painel?.dados?.margem.find((x) => x.data === ontem);
    const alertas = (painel?.dados?.alertas ?? []).filter((a) => a.data === ontem);
    const linhas: Bloco["linhas"] = m ? [
      { texto: `Margem real ${m.margemReal != null ? pc(m.margemReal) : "—"} · venda ${brl(m.venda)}${m.custoErrado ? ` · ${m.custoErrado} itens com custo errado` : ""}` },
      ...lista(alertas, 5, (a) => `${a.produto}: custo ${a.custo != null ? brl(a.custo) : "—"}, preço ${a.preco != null ? brl(a.preco) : "—"}${a.tipo ? " · " + a.tipo.toLowerCase() : ""}`).map((texto) => ({ texto, alerta: true })),
    ] : [{ texto: painel?.erro ? `Não consegui ler a planilha de margem: ${painel.erro}` : "Margem de ontem ainda não está na planilha." }];
    blocos.push({
      id: "margem", titulo: "Margem de ontem", ok: m ? !alertas.length : null, linhas,
      pergunta: alertas.length ? "Os produtos com prejuízo ou custo errado já foram corrigidos no cadastro?" : undefined,
      link: { href: "/margem/alertas", texto: "Ver alertas de margem" },
    });
  }

  // 7. Venda de ontem × mesmo dia da semana anterior
  {
    const base = comp?.dados?.base ?? [];
    const doDia = (d: string) => base.find((b) => b.data === d && b.diaTodo)?.fat ?? base.filter((b) => b.data === d).at(-1)?.fat ?? fech.find((f) => f.data === d)?.vendaSistema ?? 0;
    const a = doDia(ontem), b = doDia(somarDias(ontem, -7));
    const v = a && b ? a / b - 1 : null;
    blocos.push({
      id: "venda", titulo: "Venda de ontem", ok: !a ? null : v == null ? true : v >= -0.1,
      linhas: a ? [{ texto: `${diaSemana(ontem)} ${ddmm(ontem)}: ${brl(a)}` }, { texto: b ? `${diaSemana(ontem)} anterior (${ddmm(somarDias(ontem, -7))}): ${brl(b)} → ${pct(v!)}` : "Sem a venda da semana anterior para comparar.", alerta: v != null && v < -0.1 }] : [{ texto: "Venda de ontem ainda não lançada." }],
      link: { href: "/vendas/comparativo", texto: "Ver comparativo" },
    });
  }

  // 8. Notas a lançar (SEFAZ / XML)
  {
    const pend = notasR.notas.filter(precisaAtencao);
    blocos.push({
      id: "notas", titulo: "Notas a lançar", ok: !pend.length,
      linhas: pend.length ? lista(pend, 6, (n) => `${n.nome ?? (n.fantasia || n.emitente)} · NF ${Number(n.numero).toLocaleString("pt-BR")} · ${brl(n.valor)}${n.emissao ? " · " + ddmm(n.emissao) : ""}`).map((texto) => ({ texto, alerta: true }))
        : [{ texto: "Todas as notas fiscais que chegaram pela Receita já estão lançadas." }, { texto: "Chegou nota em papel? Lance em Boletos." }],
      pergunta: pend.length ? "Essas notas chegaram? Marque em Compras › Notas fiscais (Chegou, não recebida ou cancelada)." : undefined,
      link: { href: "/compras/notas?ver=conferir", texto: "Abrir notas fiscais" },
    });
  }

  // 9. Só às segundas: conciliação bancária da semana anterior
  if (segunda) {
    const ult = conc?.lista.at(-1);
    const abertas = ult ? ult.pendencias.filter((p) => !/resolvid/i.test(p.status)) : [];
    blocos.push({
      id: "conciliacao", titulo: "Conciliação bancária (segunda-feira)", ok: false,
      linhas: [{ texto: `Semana de ${ddmm(somarDias(hoje, -7))} a ${ddmm(somarDias(hoje, -1))}: conferir o extrato do Itaú (ag. 6664, c/c 99096-4).` }, { texto: ult ? `${abertas.length} pendência${abertas.length === 1 ? "" : "s"} em aberto na conciliação.` : "Conciliação do mês não ligada ao site." , alerta: abertas.length > 0 }],
      pergunta: "Já mandou o extrato do Itaú da semana passada e conferiu a conciliação?",
      link: { href: "/banco/conciliacao", texto: "Abrir conciliação" },
    });
  }

  const respostas: Record<string, Resposta> = {};
  for (const r of resp.data ?? []) respostas[String(r.item)] = { feito: Boolean(r.feito), resposta: String(r.resposta ?? ""), por: r.por ? String(r.por) : null, em: String(r.em) };
  return { hoje, ontem, blocos, respostas, semTabela: Boolean(resp.error) };
}

/** Situação do bloco para a tela: em dia (automático), respondido pelo gestor, sem dado ou pendente. */
export function situacao(b: Bloco, r?: Resposta): "ok" | "respondido" | "semdado" | "pendente" {
  if (r?.feito) return "respondido";
  if (b.ok === true) return "ok";
  if (b.ok === null) return "semdado";
  return "pendente";
}
