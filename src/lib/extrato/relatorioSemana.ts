// Banco › Conciliação › relatório da semana em forma de checklist.
// Cruza o extrato (já classificado), os boletos e o fechamento de caixa (vendas por forma de pagamento)
// e devolve uma lista curta de itens: o que confere sozinho já vem marcado; o resto pede ✓ ou ✗ do gestor.
// Função pura: recebe tudo pronto e não lê nada.
import { proximoDiaUtil, somarDias } from "../datas";
import type { LancClass } from "./resumo";

export type Nivel = "ok" | "atencao" | "problema" | "info";
/** O que o botão ✓ faz além de guardar a resposta. */
export type AcaoCheck = { tipo: "marcarPagos"; ids: string[] } | { tipo: "responderNome"; descricao: string; grupo: string };
export type ItemRelatorio = {
  chave: string;
  nivel: Nivel;
  titulo: string;
  detalhe?: string;
  /** Item que pede resposta (✓ / ✗). Os outros só informam. */
  pergunta?: { sim: string; nao: string; acaoSim?: AcaoCheck;
    /** Respostas rápidas no lugar do ✓: cada botão responde o que é o nome (e o site lembra nas próximas semanas). */
    escolhas?: { rotulo: string; descricao: string; grupo: string }[];
    /** Respostas rápidas que só guardam o texto (não mudam nada no extrato). */
    opcoes?: string[] };
  /** Conta passo a passo (entrou, saiu, sobrou). */
  conta?: { rotulo: string; valor: number; nota?: string; total?: boolean }[];
  /** Tabela dia a dia; cada linha pode abrir as linhas do extrato que entraram na soma. */
  tabela?: { /** Título do que abre em cada linha (padrão: Pix recebidos) e se mostra o nome junto do valor. */ abreTitulo?: string; abreComNome?: boolean; cab: string[]; linhas: { c: string[]; alerta?: boolean; abre?: { texto: string; valor: string }[] }[]; total?: string[] };
};
export type Resposta = { resposta: "ok" | "nao"; comentario: string | null; por: string | null; em: string };

export type BoletoRel = { id: string; fornecedor: string; documento: string; valor: number; pagarEm: string; vencimento: string; forma: string; pago: boolean; baixaExtrato?: string; juros?: number };
export type DiaCaixa = { data: string; dinheiro: number; debito: number; credito: number; alimentacao: number; convenio: number; pix: number; vendaSistema: number; sangria: number };

const r2 = (n: number) => Math.round(n * 100) / 100;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const somaV = (l: { valor: number }[]) => r2(l.reduce((s, x) => s + x.valor, 0));
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const CPF = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;

export function relatorioDaSemana(p: {
  ini: string; fim: string; hoje: string;
  lancamentos: LancClass[]; // só os da semana
  saldoInicial: number | null; saldoFinal: number | null;
  boletos: BoletoRel[]; // de ~40 dias antes até o fim da semana
  caixa: DiaCaixa[]; // de 4 dias antes até o fim da semana
  /** Saldos lançados (Painel ou extrato), para mostrar dia a dia onde a conta deixa de bater. */
  saldos?: { data: string; saldo: number }[];
}): ItemRelatorio[] {
  const { ini, fim, hoje, lancamentos: L, caixa } = p;
  const itens: ItemRelatorio[] = [];
  const ent = L.filter((l) => l.valor > 0), sai = L.filter((l) => l.valor < 0);
  const doGrupo = (g: string) => L.filter((l) => l.grupo === g);
  const naSemana = (d: string) => d >= ini && d <= fim;

  // 1. Saldo da semana
  if (p.saldoInicial != null && p.saldoFinal != null) {
    const dif = r2(p.saldoInicial + somaV(ent) + somaV(sai) - p.saldoFinal);
    if (Math.abs(dif) < 0.01) {
      itens.push({ chave: "saldo", nivel: "ok", titulo: `Saldo bateu: começou com ${brl(p.saldoInicial)} e terminou com ${brl(p.saldoFinal)}`, detalhe: `Entrou ${brl(somaV(ent))}, saiu ${brl(-somaV(sai))}.` });
    } else {
      // Dia a dia: o saldo pela conta (saldo de partida + extrato) contra cada saldo lançado no período.
      const ss = [...(p.saldos ?? [])].sort((a, b) => (a.data < b.data ? -1 : 1));
      const dPartida = [...ss].reverse().find((x) => x.data < ini)?.data;
      const dChegada = [...ss].reverse().find((x) => x.data <= fim)?.data;
      const ultimoExtrato = L.reduce((m, l) => (l.data > m ? l.data : m), "");
      let saldo = p.saldoInicial, primeiro: { dia: string; dif: number; conta: number; lancado: number } | null = null;
      const semLanc: string[] = [];
      const linhas: NonNullable<ItemRelatorio["tabela"]>["linhas"] = [];
      for (let d = ini; d <= fim; d = somarDias(d, 1)) {
        const doDia = L.filter((l) => l.data === d);
        const e = somaV(doDia.filter((l) => l.valor > 0)), s_ = somaV(doDia.filter((l) => l.valor < 0));
        saldo = r2(saldo + e + s_);
        const lanc = ss.find((x) => x.data === d);
        const df = lanc ? r2(lanc.saldo - saldo) : null;
        const sem = new Date(d + "T12:00:00Z").getUTCDay();
        if (!doDia.length && sem !== 0 && sem !== 6 && d <= (ultimoExtrato || fim)) semLanc.push(dm(d));
        if (df != null && Math.abs(df) >= 0.01 && !primeiro) primeiro = { dia: d, dif: df, conta: saldo, lancado: lanc!.saldo };
        linhas.push({
          c: [`${SEMANA[sem]} ${dm(d)}`, e ? brl(e) : "—", s_ ? brl(-s_) : "—", brl(saldo), lanc ? brl(lanc.saldo) : "—", df == null ? "" : Math.abs(df) < 0.01 ? "bateu" : (df > 0 ? "+" : "") + brl(df)],
          alerta: df != null && Math.abs(df) >= 0.01,
          abre: doDia.length ? doDia.map((l) => ({ texto: l.nome || l.descricao, valor: brl(l.valor) })) : undefined,
        });
      }
      const partes = [
        `Começou com ${brl(p.saldoInicial)}${dPartida ? ` (saldo de ${dm(dPartida)})` : ""}, entrou ${brl(somaV(ent))}, saiu ${brl(-somaV(sai))}: pela conta daria ${brl(r2(p.saldoInicial + somaV(ent) + somaV(sai)))}, mas o saldo lançado${dChegada ? ` em ${dm(dChegada)}` : ""} é ${brl(p.saldoFinal)}.`,
        primeiro ? `A diferença aparece em ${dm(primeiro.dia)}: pela conta seriam ${brl(primeiro.conta)} e o saldo lançado nesse dia é ${brl(primeiro.lancado)} (${primeiro.dif > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(primeiro.dif))}).` : "",
        ultimoExtrato && ultimoExtrato < fim ? `O extrato anexado vai só até ${dm(ultimoExtrato)}: o que entrou e saiu depois disso ainda não está na conta. Anexe o extrato até ${dm(fim)}.` : "",
        semLanc.length ? `Dia útil sem nenhum lançamento no extrato: ${semLanc.join(", ")} (faltou exportar esse dia?).` : "",
        "Saldo lançado no Painel vale para a hora em que foi lançado: se algo entrou ou saiu depois, a diferença aparece nesse dia e volta a bater no dia seguinte.",
      ].filter(Boolean);
      itens.push({ chave: "saldo", nivel: "problema", titulo: `Saldo não bateu: diferença de ${brl(dif)}`, detalhe: partes.join(" "),
        tabela: { abreTitulo: "lançamentos do extrato neste dia", abreComNome: true, cab: ["Dia", "Entrou", "Saiu", "Saldo pela conta", "Saldo lançado", "Diferença"], linhas },
        pergunta: { sim: "Ciente", nao: "Vou conferir" } });
    }
  }

  // 2. Débito: cai no dia útil seguinte à venda
  const cx = new Map(caixa.map((c) => [c.data, c]));
  const cx_ = (d: string) => cx.get(d)?.pix ?? 0;
  const debEsperado = r2(caixa.filter((c) => naSemana(proximoDiaUtil(somarDias(c.data, 1)))).reduce((s, c) => s + c.debito, 0));
  const debReal = somaV(doGrupo("Cartão débito (Cielo)").filter((l) => !/PIX RECEBIDO/i.test(l.descricao)));
  if (debEsperado > 0) {
    const falta = r2(debEsperado - debReal), pct = falta / debEsperado;
    itens.push(pct <= 0.03 && pct >= -0.03
      ? { chave: "debito", nivel: "ok", titulo: `Débito confere: era para entrar ${brl(debEsperado)}, entrou ${brl(debReal)}`, detalhe: falta > 0 ? `Diferença de ${brl(falta)} (${(pct * 100).toFixed(1).replace(".", ",")}%): é a taxa da maquininha.` : undefined }
      : { chave: "debito", nivel: "atencao", titulo: `Débito: era para entrar ${brl(debEsperado)}, entrou ${brl(debReal)} (${falta > 0 ? "faltou" : "sobrou"} ${brl(Math.abs(falta))})`,
          detalhe: "Venda no débito cai no dia útil seguinte. Confira se a venda no débito do fechamento de caixa está certa ou se a Cielo segurou algum valor.", pergunta: { sim: "Confere", nao: "Não confere" } });
  }

  // 3. Pix das vendas: cai na hora. Compara dia a dia o Pix do QR do caixa ("PIX RECEBIDO …" com o dia da venda no texto)
  // com a coluna Pix do fechamento. O Itaú lança na segunda o Pix do fim de semana, mas o site já põe cada um no dia da venda.
  const pixDoGrupo = doGrupo("Pix das vendas");
  const pixQr = pixDoGrupo.filter((l) => /^PIX RECEBIDO/i.test(l.descricao));
  const pixOutros = pixDoGrupo.filter((l) => !/^PIX RECEBIDO/i.test(l.descricao));
  const diasPix = [...new Set([...caixa.filter((c) => naSemana(c.data)).map((c) => c.data), ...pixQr.map((l) => l.data)])].sort();
  const pixCaixa = r2(caixa.filter((c) => naSemana(c.data)).reduce((s, c) => s + c.pix, 0));
  const pixBanco = somaV(pixQr);
  const confere = (cx: number, bc: number) => Math.abs(bc - cx) <= Math.max(2, cx * 0.015);
  if (pixCaixa > 0 || pixBanco > 0) {
    const dif = r2(pixBanco - pixCaixa), ok = Math.abs(dif) <= Math.max(20, pixCaixa * 0.015);
    const linhas = diasPix.map((d) => {
      const cx = r2(cx_(d)), ls = pixQr.filter((l) => l.data === d), bc = somaV(ls);
      return { c: [`${SEMANA[new Date(d + "T12:00:00Z").getUTCDay()]} ${dm(d)}`, brl(cx), brl(bc), brl(r2(bc - cx))], alerta: !confere(cx, bc),
        abre: ls.map((l) => ({ texto: l.descricao.replace(/\s+\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}.*$/, ""), valor: brl(l.valor) })) };
    });
    const tabela = { cab: ["Dia", "Caixa", "Banco", "Dif."], linhas, total: ["Total", brl(pixCaixa), brl(pixBanco), brl(dif)] };
    const taxa = dif < 0 && ok ? ` A diferença de ${brl(-dif)} (${((-dif / pixCaixa) * 100).toFixed(1).replace(".", ",")}%) é a taxa que o banco desconta de cada Pix.` : "";
    const explica = "Banco = Pix pago no QR do caixa. O Pix de sábado e domingo cai na segunda, mas vem com o dia da venda no texto: o site põe cada um no dia certo. Toque no dia para ver cada Pix que caiu.";
    itens.push(ok
      ? { chave: "pix", nivel: "ok", titulo: `Pix das vendas confere dia a dia: ${brl(pixCaixa)} no fechamento, ${brl(pixBanco)} no banco`, detalhe: explica + taxa, tabela }
      : { chave: "pix", nivel: "atencao", titulo: `Pix das vendas: ${brl(pixCaixa)} no fechamento e ${brl(pixBanco)} no banco (${dif > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(dif))})`,
          detalhe: explica + " O dia marcado em laranja é onde está a diferença. Costuma ser Pix lançado na forma errada no fechamento (ex.: como débito).", tabela, pergunta: { sim: "Confere", nao: "Não confere" } });
  }
  // Pix que entrou como venda, mas não pelo QR do caixa (não está no fechamento)
  for (const l of pixOutros) {
    itens.push({ chave: "pixfora|" + l.chave, nivel: "atencao", titulo: `Pix de ${brl(l.valor)} em ${dm(l.data)} fora do caixa: ${l.nome || l.descricao}`,
      detalhe: `No extrato: "${l.descricao}". Ele não veio do QR do caixa e não está no fechamento, por isso fica fora da conta do Pix das vendas. O que foi?`,
      pergunta: { sim: "Venda fora do caixa", nao: "Não sei", escolhas: [
        { rotulo: "Venda fora do caixa", descricao: l.descricao, grupo: "Pix das vendas" },
        { rotulo: "Aporte ou transferência", descricao: l.descricao, grupo: "Aporte ou transferência" },
        { rotulo: "Outra entrada", descricao: l.descricao, grupo: "Outra entrada" }] } });
  }

  // 4. Antecipação de cartão (a Cielo manda por Pix): é crédito das próximas semanas
  for (const l of ent.filter((x) => /PIX RECEBIDO CIELO|ANTECIP/i.test(x.descricao))) {
    itens.push({ chave: "antecip|" + l.chave, nivel: "atencao", titulo: `Antecipação de cartão: ${brl(l.valor)} em ${dm(l.data)}`,
      detalhe: "Não é venda da semana: é o crédito das próximas semanas recebido antes, com desconto. Nas próximas semanas vai cair menos cartão de crédito.",
      pergunta: { sim: "Fui eu que pedi", nao: "Não pedi" } });
  }

  // 5. Dinheiro das vendas: não passa pelo banco. Conta passo a passo: o que entrou, o que saiu anotado e o que ficou sem destino.
  const dias = caixa.filter((c) => naSemana(c.data));
  const din = r2(dias.reduce((s, c) => s + c.dinheiro, 0)), sangria = r2(dias.reduce((s, c) => s + c.sangria, 0));
  const depositos = doGrupo("Depósito de dinheiro"), deposito = somaV(depositos);
  const comprasDin = p.boletos.filter((b) => b.forma === "Dinheiro" && naSemana(b.pagarEm)), compraDin = somaV(comprasDin);
  if (din > 0) {
    const resta = r2(din - sangria - compraDin - deposito);
    const conta: NonNullable<ItemRelatorio["conta"]> = [
      { rotulo: "Entrou no caixa em dinheiro", valor: din, nota: "coluna Dinheiro do fechamento" },
      { rotulo: "− Sangria anotada", valor: -sangria, nota: "coluna Sangria do fechamento" },
      ...(compraDin ? [{ rotulo: "− Compras pagas em dinheiro", valor: -compraDin, nota: comprasDin.map((b) => b.fornecedor).join(", ") }] : []),
      { rotulo: "− Foi para o banco", valor: -deposito, nota: deposito ? depositos.map((l) => `${dm(l.data)} ${l.nome || l.descricao}`).join(" · ") : "nenhum depósito na semana" },
      { rotulo: resta >= 0 ? "= Ficou sem destino anotado" : "= Saiu mais do que entrou", valor: resta, total: true },
    ];
    const titulo = resta > 50 ? `Dinheiro: ${brl(resta)} entraram e não sabemos para onde foram` : resta < -50 ? `Dinheiro: saiu ${brl(-resta)} a mais do que entrou` : `Dinheiro da semana confere`;
    const detalhe = resta > 50
      ? "Esse dinheiro entrou nas vendas, mas não foi anotado como sangria, nem lançado como compra paga em dinheiro, nem depositado. Não quer dizer que falta: o site só não sabe onde está. Se pagou compra em dinheiro, lance em Compras com a forma Dinheiro e ele sai daqui sozinho."
      : resta < -50 ? "Sangria, compras em dinheiro e depósito somam mais do que o dinheiro das vendas. Pode ser depósito de dinheiro de outra semana ou sangria anotada duas vezes." : undefined;
    itens.push({ chave: "dinheiro", nivel: Math.abs(resta) > 500 ? "atencao" : Math.abs(resta) > 50 ? "info" : "ok", titulo, detalhe, conta,
      pergunta: resta > 50 ? { sim: "Sei onde está", nao: "Não sei onde está", opcoes: ["Está no cofre / troco", "Paguei compra em dinheiro (vou lançar)"] }
        : resta < -50 ? { sim: "Ciente", nao: "Vou conferir" } : undefined });
  }

  // 6. Diferença de caixa da semana
  if (dias.length) {
    const dif = r2(dias.reduce((s, c) => s + c.dinheiro + c.debito + c.credito + c.alimentacao + c.convenio + c.pix - c.vendaSistema + c.sangria, 0));
    const pior = dias.map((c) => ({ d: c.data, v: r2(c.dinheiro + c.debito + c.credito + c.alimentacao + c.convenio + c.pix - c.vendaSistema + c.sangria) })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
    itens.push({ chave: "caixa", nivel: Math.abs(dif) > 100 ? "atencao" : "ok", titulo: `Diferença de caixa da semana: ${dif >= 0 ? "sobra" : "falta"} de ${brl(Math.abs(dif))}`,
      detalhe: pior && Math.abs(pior.v) > 50 ? `Maior diferença em ${dm(pior.d)}: ${brl(pior.v)}.` : undefined });
  }

  // 7. Boletos que venceram na semana e não saíram do banco
  const abertos = p.boletos.filter((b) => b.forma === "Boleto" && !b.pago && !b.baixaExtrato && naSemana(b.pagarEm) && b.pagarEm < hoje);
  for (const b of abertos) {
    itens.push({ chave: "aberto|" + b.id, nivel: "problema", titulo: `${b.fornecedor}${b.documento ? " NF " + b.documento : ""}: ${brl(b.valor)} venceu ${dm(b.vencimento)} e não saiu do banco`,
      detalhe: "Se não foi pago, está em atraso (juros e multa correndo). Se foi pago de outro jeito, marque como pago.",
      pergunta: { sim: "Já foi pago (marcar pago)", nao: "Está em aberto", acaoSim: { tipo: "marcarPagos", ids: [b.id] } } });
  }

  // 8. Pagos no banco e ainda em aberto na planilha
  const semBaixa = p.boletos.filter((b) => b.baixaExtrato && naSemana(b.baixaExtrato));
  if (semBaixa.length) {
    itens.push({ chave: "baixa", nivel: "atencao", titulo: `${semBaixa.length} ${semBaixa.length > 1 ? "boletos pagos" : "boleto pago"} no banco e ainda em aberto na planilha (${brl(somaV(semBaixa))})`,
      detalhe: semBaixa.map((b) => `${b.fornecedor} ${brl(b.valor)}`).join(" · "),
      pergunta: { sim: "Marcar como pagos", nao: "Deixar assim", acaoSim: { tipo: "marcarPagos", ids: semBaixa.map((b) => b.id) } } });
  }

  // 9. Juros por atraso
  const comJuros = p.boletos.filter((b) => b.juros && b.baixaExtrato && naSemana(b.baixaExtrato));
  if (comJuros.length) {
    itens.push({ chave: "juros", nivel: "atencao", titulo: `Juros por atraso: ${brl(comJuros.reduce((s, b) => s + (b.juros ?? 0), 0))}`,
      detalhe: comJuros.map((b) => `${b.fornecedor} venceu ${dm(b.vencimento)}, pago ${dm(b.baixaExtrato!)} (+${brl(b.juros!)})`).join(" · "),
      pergunta: { sim: "Ciente", nao: "Não concordo" } });
  }

  // 10. Boleto pago no banco que não está lançado em Boletos
  const usados = new Set<string>();
  const perto = (x: BoletoRel, l: LancClass) => x.pagarEm >= somarDias(l.data, -10) && x.pagarEm <= somarDias(l.data, 2);
  const pagos = doGrupo("Boleto de fornecedor");
  const sobra: LancClass[] = [];
  for (const l of pagos) { // primeiro o valor exato
    const b = p.boletos.find((x) => !usados.has(x.id) && Math.abs(x.valor + l.valor) < 0.011 && perto(x, l));
    if (b) usados.add(b.id); else sobra.push(l);
  }
  const semBoleto = sobra.filter((l) => { // depois o pago com juros (até 15% a mais)
    const b = p.boletos.find((x) => !usados.has(x.id) && -l.valor > x.valor && -l.valor <= x.valor * 1.15 + 0.01 && perto(x, l));
    if (b) usados.add(b.id);
    return !b;
  });
  if (semBoleto.length) {
    itens.push({ chave: "semboleto", nivel: "atencao",
      titulo: `${semBoleto.length} ${semBoleto.length > 1 ? "boletos pagos" : "boleto pago"} que não ${semBoleto.length > 1 ? "estão" : "está"} em Boletos (${brl(-somaV(semBoleto))})`,
      detalhe: semBoleto.map((l) => `${l.nome || l.descricao} ${brl(-l.valor)} (${dm(l.data)})`).join(" · ") + ". Faltou lançar a nota ou é conta da loja que não passa pela planilha de Compras?",
      pergunta: { sim: "Está certo", nao: "Faltou lançar" } });
  }

  // 11. Saídas sem explicação: sugestão pronta para responder com um toque
  const porNome = new Map<string, LancClass[]>();
  for (const l of sai.filter((x) => x.origem === "pergunta")) porNome.set(l.nome || l.descricao, [...(porNome.get(l.nome || l.descricao) ?? []), l]);
  for (const [nome, ls] of porNome) {
    const total = -somaV(ls);
    const pessoa = ls.every((l) => CPF.test(l.descricao));
    const diaCeasa = ls.every((l) => !/^BOLETO PAGO/i.test(l.descricao) && [2, 6].includes(new Date(l.data + "T12:00:00Z").getUTCDay()));
    // Respostas rápidas, a mais provável primeiro: Pix para pessoa → retirada; dia de Ceasa e valor de feira → Ceasa
    const desc = ls[0].descricao;
    const op = (rotulo: string, grupo: string) => ({ rotulo, descricao: desc, grupo });
    const ceasa = op("Ceasa", "Compra do Ceasa"), retirada = op("Retirada / pessoal", "Pró-labore e gastos pessoais"),
      compra = op("Compra de mercadoria", "Compra de mercadoria"), despesa = op("Despesa da loja", "Despesa da loja"), folha = op("Funcionário", "Folha e encargos");
    const escolhas = pessoa
      ? (diaCeasa && total <= 1500 ? [ceasa, retirada, folha, compra] : [retirada, folha, ceasa, compra])
      : diaCeasa && total <= 1500 ? [ceasa, compra, despesa, retirada] : [compra, despesa, retirada, ceasa];
    itens.push({ chave: "nome|" + nome, nivel: "atencao",
      titulo: `Saiu ${brl(total)} para ${nome} (${[...new Set(ls.map((l) => dm(l.data)))].join(", ")})`,
      detalhe: "O que é? Toque na resposta: o site lembra nas próximas semanas.",
      pergunta: { sim: "", nao: "Não sei o que é", escolhas } });
  }
  // Entradas que não são venda
  for (const l of ent.filter((x) => x.origem === "pergunta")) {
    const op = (rotulo: string, grupo: string) => ({ rotulo, descricao: l.descricao, grupo });
    itens.push({ chave: "entrada|" + l.chave, nivel: "atencao", titulo: `Entrou ${brl(l.valor)} de ${l.nome || l.descricao} (${dm(l.data)})`,
      detalhe: "Não é venda. O que é?",
      pergunta: { sim: "", nao: "Não sei o que é", escolhas: [op("Empréstimo (vai voltar)", "Empréstimo recebido"), op("Dinheiro meu na loja", "Aporte ou transferência"), op("Devolução de fornecedor", "Devolução"), op("Outra entrada", "Outra entrada")] } });
  }

  // 12. Retiradas e gastos pessoais da semana
  const pessoal = doGrupo("Pró-labore e gastos pessoais");
  if (pessoal.length) itens.push({ chave: "pessoal", nivel: "info", titulo: `Retiradas e gastos pessoais: ${brl(-somaV(pessoal))}`, detalhe: "Não entram nos números da loja." });

  // Ainda não fechou o caixa de algum dia da semana: avisa (débito e Pix ficam incompletos)
  const semCaixa: string[] = [];
  for (let d = ini; d <= fim && d < hoje; d = somarDias(d, 1)) if (!cx.has(d)) semCaixa.push(dm(d));
  if (semCaixa.length) itens.push({ chave: "semcaixa", nivel: "info", titulo: `Sem fechamento de caixa em ${semCaixa.join(", ")}`, detalhe: "A conta do débito, do Pix e do dinheiro fica incompleta até o fechamento desses dias entrar." });

  const ordem: Record<Nivel, number> = { problema: 0, atencao: 1, info: 2, ok: 3 };
  return itens.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}
