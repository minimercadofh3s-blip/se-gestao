// Metas do mês: números do mês até ontem, comparação com o mesmo período do mês passado,
// projeção até o fim do mês e o que fazer para chegar lá. Funções puras (sem banco).
// Tom de aliado: diz quanto falta e por onde dá para buscar, sem alarme.
import { brl, pc } from "./formato";
import { somarDias } from "./datas";
import { diasDoMes, diferenca, previsaoDoMes, type Fechamento } from "./fluxo";
import { somarMes } from "./meses";

export type ChaveMeta = "venda" | "ticket" | "clientes" | "margem" | "cmv" | "sobra" | "caixa";
export type Metas = { foco: string; valores: Partial<Record<ChaveMeta, number>> };

export const FOCOS = [
  { id: "vender", titulo: "Vender mais", texto: "Trazer mais clientes e aumentar o ticket médio." },
  { id: "lucro", titulo: "Mais lucro", texto: "Margem melhor e compras dentro do limite." },
  { id: "caixa", titulo: "Melhorar o fluxo de caixa", texto: "Sobrar mais dinheiro no fim do mês e pagar tudo em dia." },
  { id: "organizar", titulo: "Organizar a casa", texto: "Caixa batendo, custos certos e nada atrasado." },
] as const;

/** Como cada meta é lida. `sobe`: maior é melhor (venda); falso: menor é melhor (CMV, falta de caixa). */
export const INFO_META: Record<ChaveMeta, { nome: string; tipo: "R$" | "%" | "n"; sobe: boolean; explica: string }> = {
  venda: { nome: "Venda do mês", tipo: "R$", sobe: true, explica: "Total vendido no mês (venda do sistema dos fechamentos de caixa)." },
  ticket: { nome: "Ticket médio", tipo: "R$", sobe: true, explica: "Quanto cada cliente gasta, em média, por compra (venda ÷ cupons)." },
  clientes: { nome: "Clientes por dia", tipo: "n", sobe: true, explica: "Média de cupons por dia aberto." },
  margem: { nome: "Margem real", tipo: "%", sobe: true, explica: "Quanto sobra da venda depois do custo da mercadoria, só com itens de custo confiável." },
  cmv: { nome: "Compras ÷ venda (CMV)", tipo: "%", sobe: false, explica: "Quanto das vendas foi gasto em mercadoria. Regra da loja: até 70%." },
  sobra: { nome: "Sobra de caixa", tipo: "R$", sobe: true, explica: "Venda − compras − custos fixos − contas variáveis do mês (antes das retiradas do dono)." },
  caixa: { nome: "Falta no caixa", tipo: "R$", sobe: false, explica: "Soma das faltas na conferência do caixa no mês. Quanto menor, melhor." },
};
export const ORDEM: ChaveMeta[] = ["venda", "ticket", "clientes", "margem", "cmv", "sobra", "caixa"];

export type DiaVendaCli = { data: string; fat: number; cli: number };
export type DiaMargem = { data: string; margemReal: number | null; vendaConfiavel: number | null };
export type DadosMetas = { fechamentos: Fechamento[]; comparativo: DiaVendaCli[] | null; margem: DiaMargem[] | null };
export type Numeros = Record<ChaveMeta, number | null> & { dias: number };

const soma = (l: number[]) => l.reduce((s, x) => s + x, 0);
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA_PL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
export const mesCurto = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
const fimDoMes = (mes: string) => diasDoMes(mes).at(-1)!;
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();

/** Formata um valor de meta pelo tipo. */
export function fmtMeta(c: ChaveMeta, v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const t = INFO_META[c].tipo;
  return t === "R$" ? brl(v) : t === "%" ? pc(v) : Math.round(v).toLocaleString("pt-BR");
}

/** Os números de um período (de/até, inclusive). Sem dado, o indicador fica null (nunca 0 inventado). */
export function numerosDoPeriodo(d: DadosMetas, de: string, ate: string): Numeros {
  const dentro = (x: { data: string }) => x.data >= de && x.data <= ate;
  const f = d.fechamentos.filter(dentro);
  const fv = f.filter((x) => x.vendaSistema > 0);
  const venda = soma(fv.map((x) => x.vendaSistema));
  const compras = soma(f.map((x) => x.compras));
  const comp = (d.comparativo ?? []).filter((x) => dentro(x) && x.cli > 0);
  const fat = soma(comp.map((x) => x.fat)), cli = soma(comp.map((x) => x.cli));
  const mg = (d.margem ?? []).filter((m) => dentro(m) && m.margemReal != null && m.vendaConfiavel);
  const base = soma(mg.map((m) => m.vendaConfiavel!));
  return {
    dias: fv.length,
    venda: venda || null,
    ticket: cli ? fat / cli : null,
    clientes: comp.length ? cli / comp.length : null,
    margem: base ? soma(mg.map((m) => m.margemReal! * m.vendaConfiavel!)) / base : null,
    cmv: venda ? compras / venda : null,
    sobra: venda ? venda - compras - soma(f.map((x) => x.custoFixo + x.contaVariavel)) : null,
    caixa: fv.length ? -soma(fv.map(diferenca).filter((v) => v < 0)) : null,
  };
}

/** Sugestão de meta a partir do mês passado inteiro: um passo a mais, possível de alcançar. */
export function sugerirMetas(passado: Numeros): Partial<Record<ChaveMeta, number>> {
  const r = (v: number, passo: number) => Math.round(v / passo) * passo;
  const s: Partial<Record<ChaveMeta, number>> = { cmv: 0.7, caixa: 50 };
  if (passado.venda) s.venda = r(passado.venda * 1.05, 500);
  if (passado.ticket) s.ticket = r(passado.ticket * 1.03, 0.5);
  if (passado.clientes) s.clientes = Math.round(passado.clientes * 1.03);
  if (passado.margem != null) s.margem = r(passado.margem + 0.005, 0.005);
  if (passado.sobra != null && passado.sobra > 0) s.sobra = r(passado.sobra * 1.05, 100);
  if (passado.caixa != null) s.caixa = Math.max(30, r(passado.caixa * 0.7, 10));
  return s;
}

export type Comparacao = { texto: string; bom: boolean | null };
export type LinhaMeta = {
  chave: ChaveMeta; nome: string;
  atual: string; meta: string | null;
  progresso: number | null;           // 0..1 (barra); para "menor é melhor", 1 = dentro do limite
  marca?: number;                     // 0..1: onde a barra "deveria estar" hoje (pelo dia do mês)
  estado: "bom" | "atencao" | "ruim" | "";
  frase: string;                      // a situação em uma linha
  vsAnt: Comparacao | null;           // mesmo período do mês passado
  porque: string[];                   // a história: de onde vem o número
  fazer: string[];                    // o que dá para fazer
  link?: { href: string; texto: string };
};

function comparar(c: ChaveMeta, a: number | null, b: number | null, nomeAnt: string): Comparacao | null {
  if (c === "caixa" && a === 0 && b != null) return { texto: b ? `nenhuma falta (${nomeAnt}: ${brl(b)})` : `igual a ${nomeAnt}`, bom: b ? true : null };
  if (a == null || b == null || (!b && INFO_META[c].tipo !== "%")) return null;
  const { tipo, sobe } = INFO_META[c];
  const dif = tipo === "%" ? a - b : a / b - 1;
  const txt = Math.abs(dif) < 0.0005 ? "igual" : (dif > 0 ? "+" : "−") + Math.abs(dif * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + (tipo === "%" ? " p.p." : "%");
  return { texto: `${txt} vs ${nomeAnt}`, bom: Math.abs(dif) < 0.0005 ? null : dif > 0 === sobe };
}

const porc = (v: number) => (v >= 0 ? "+" : "−") + Math.abs(Math.round(v * 100)) + "%";

/** Monta as linhas do quadro de metas (com ou sem metas definidas). */
export function avaliarMetas({ hoje, metas, dados }: { hoje: string; metas: Metas | null; dados: DadosMetas }) {
  const mes = hoje.slice(0, 7), ontem = somarDias(hoje, -1);
  const mesAnt = somarMes(mes, -1), nomeAnt = mesCurto(mesAnt);
  const dia = Number(hoje.slice(8, 10));
  const ini = mes + "-01", iniAnt = mesAnt + "-01";
  const fimAnt = fimDoMes(mesAnt);
  const ateAnt = [mesAnt + "-" + String(Math.max(1, dia - 1)).padStart(2, "0"), fimAnt].sort()[0];
  const agora = dia > 1 ? numerosDoPeriodo(dados, ini, ontem) : null;
  const antes = dia > 1 ? numerosDoPeriodo(dados, iniAnt, ateAnt) : null;
  const passado = numerosDoPeriodo(dados, iniAnt, fimAnt);
  const periodo = dia > 1 ? `1 a ${dia - 1}/${mesCurto(mes)} contra 1 a ${Number(ateAnt.slice(8))}/${nomeAnt}` : "";
  const v = metas?.valores ?? {};

  // Projeção da venda: dias já fechados + média de cada dia da semana para os que faltam (mesma regra do Fluxo).
  const doMes = dados.fechamentos.filter((f) => f.data.startsWith(mes) && f.data <= ontem);
  const doAnt = dados.fechamentos.filter((f) => f.data.startsWith(mesAnt));
  const dias = diasDoMes(mes);
  const projVenda = doMes.length || doAnt.length ? soma(previsaoDoMes(dias, doMes, doAnt)) : null;
  const restantes = dias.filter((d) => d >= hoje).length;

  // Dia da semana que mais mudou (só com uma semana inteira de dados).
  function diaDaSemanaQueMudou(): string | null {
    if (dia < 8) return null;
    const media = (l: Fechamento[], w: number) => { const x = l.filter((f) => f.vendaSistema > 0 && dow(f.data) === w).map((f) => f.vendaSistema); return x.length ? soma(x) / x.length : null; };
    const antL = doAnt.filter((f) => f.data <= ateAnt);
    const mud = [0, 1, 2, 3, 4, 5, 6].map((w) => { const a = media(doMes, w), b = media(antL, w); return a && b ? { w, d: a / b - 1 } : null; }).filter((x): x is { w: number; d: number } => !!x);
    if (mud.length < 3) return null;
    const pior = mud.reduce((a, b) => (b.d < a.d ? b : a)), melhor = mud.reduce((a, b) => (b.d > a.d ? b : a));
    const partes: string[] = [];
    if (pior.d < -0.05) partes.push(`a maior queda foi nas ${SEMANA_PL[pior.w]} (${porc(pior.d)})`);
    if (melhor.d > 0.05) partes.push(`o melhor foram as ${SEMANA_PL[melhor.w]} (${porc(melhor.d)})`);
    return partes.length ? "Por dia da semana: " + partes.join("; ") + "." : null;
  }

  const linhas: LinhaMeta[] = [];
  for (const c of ORDEM) {
    const info = INFO_META[c];
    const atual = agora?.[c] ?? null, meta = v[c] ?? null;
    const l: LinhaMeta = {
      chave: c, nome: info.nome, atual: fmtMeta(c, atual), meta: meta != null ? fmtMeta(c, meta) : null,
      progresso: null, estado: "", frase: "", vsAnt: comparar(c, atual, antes?.[c] ?? null, nomeAnt), porque: [], fazer: [],
    };
    if (dia === 1) l.frase = "O mês começou hoje: os números aparecem a partir de amanhã.";
    else if (atual == null) l.frase = c === "ticket" || c === "clientes" ? "Sem clientes do mês na planilha de Vendas." : c === "margem" ? "Sem margem do mês na planilha de Margem." : "Sem fechamentos lançados no mês.";
    if (antes?.[c] != null && atual != null) l.porque.push(`${periodo}: ${fmtMeta(c, atual)} agora, ${fmtMeta(c, antes[c])} antes.`);

    if (c === "venda" && atual != null) {
      const media = agora!.dias ? atual / agora!.dias : 0;
      // A história da venda: venda = clientes × ticket.
      if (antes?.venda && agora?.clientes && antes.clientes && agora.ticket && antes.ticket) {
        const dc = agora.clientes / antes.clientes - 1, dt = agora.ticket / antes.ticket - 1;
        l.porque.push(`Vieram ${Math.abs(dc) < 0.01 ? "praticamente os mesmos clientes" : `${Math.abs(Math.round(dc * 100))}% ${dc > 0 ? "mais" : "menos"} clientes`} por dia, e cada um gastou ${Math.abs(dt) < 0.01 ? "quase o mesmo" : `${Math.abs(Math.round(dt * 100))}% ${dt > 0 ? "a mais" : "a menos"}`}.`);
      }
      const ds = diaDaSemanaQueMudou();
      if (ds) l.porque.push(ds);
      if (meta) {
        const proj = projVenda ?? atual;
        l.progresso = atual / meta;
        l.marca = projVenda ? Math.min(1, (meta * (atual / projVenda)) / meta) : (dia - 1) / dias.length;
        if (proj >= meta) { l.estado = "bom"; l.frase = `No ritmo para bater: a projeção é ${brl(proj)} (${Math.round((proj / meta) * 100)}% da meta).`; }
        else {
          const falta = meta - atual, porDia = restantes ? falta / restantes : falta;
          const aumento = media ? porDia / media - 1 : 1;
          l.estado = aumento <= 0.1 ? "atencao" : "ruim";
          l.frase = `Faltam ${brl(falta)}: dá ${brl(porDia)} por dia nos ${restantes} dias que faltam (sua média está em ${brl(media)}).`;
          if (agora?.ticket && agora.clientes && aumento > 0) {
            const tic = porDia / agora.clientes - agora.ticket, cli = Math.ceil(porDia / agora.ticket - agora.clientes);
            l.fazer.push(`Isso equivale a ${brl(tic)} a mais no ticket médio, ou ${cli} cliente${cli === 1 ? "" : "s"} a mais por dia. Um pouco de cada já resolve.`);
          }
          l.fazer.push("Veja no gráfico de hora em hora os horários mais fracos: uma oferta do dia nesses horários ajuda a trazer gente.");
        }
      } else if (projVenda) l.frase = `Projeção do mês: ${brl(projVenda)}.`;
      l.link = { href: "/vendas", texto: "Ver vendas" };
    }

    if ((c === "ticket" || c === "clientes" || c === "margem") && atual != null) {
      if (meta != null) {
        l.progresso = atual / meta;
        const ok = atual >= meta;
        l.estado = ok ? "bom" : atual >= meta * (c === "margem" ? 0.95 : 0.97) ? "atencao" : "ruim";
        l.frase = ok ? `Acima da meta de ${fmtMeta(c, meta)}.` : `Falta ${c === "margem" ? (Math.abs((meta - atual) * 100)).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " p.p." : fmtMeta(c, meta - atual)} para a meta de ${fmtMeta(c, meta)}.`;
        if (!ok) {
          if (c === "ticket") l.fazer.push("Ofereça o complemento na hora de passar (pão com leite, refrigerante com carvão) e deixe produtos de impulso perto do caixa.");
          if (c === "clientes") l.fazer.push("Os dias e horários mais fracos estão no gráfico de hora em hora: uma oferta anunciada na porta ou no WhatsApp ajuda nesses momentos.");
          if (c === "margem") { l.fazer.push("Confira os alertas de margem: produto com custo errado ou vendendo com prejuízo puxa a margem para baixo."); l.link = { href: "/margem/alertas", texto: "Ver alertas" }; }
        }
      } else l.frase = "Sem meta definida.";
    }

    if (c === "cmv" && atual != null) {
      const lim = meta ?? 0.7;
      const compras = atual * agora!.venda!;
      const cabem = (projVenda ?? agora!.venda!) * lim - compras;
      l.progresso = Math.min(1, lim / Math.max(atual, 0.0001));
      l.estado = atual <= lim ? "bom" : atual <= lim + 0.03 ? "atencao" : "ruim";
      l.frase = cabem >= 0 ? `Dentro do limite de ${pc(lim)}: cabem ${brl(cabem)} em compras até o fim do mês.` : `Passou ${brl(-cabem)} do limite de ${pc(lim)} pela venda projetada do mês.`;
      if (atual > lim) l.fazer.push("Segure os pedidos que não são de giro até o fim do mês e confira se alguma compra foi lançada em dobro.");
      l.link = { href: "/compras/teto", texto: "Ver compras" };
    }

    if (c === "sobra" && atual != null) {
      if (meta != null) {
        const esperado = meta * (agora!.dias / dias.length);
        l.progresso = meta ? atual / meta : null;
        l.marca = agora!.dias / dias.length;
        l.estado = atual >= esperado ? "bom" : atual >= esperado * 0.8 ? "atencao" : "ruim";
        l.frase = `${brl(atual)} de ${brl(meta)}. Pelo dia do mês, o esperado até aqui era ${brl(esperado)}.`;
      } else l.frase = atual >= 0 ? "Sobrando dinheiro no mês até aqui." : "As saídas do mês passaram das vendas até aqui.";
      l.porque.push("Custos fixos e contas caem em dias certos do mês, então este número sobe e desce.");
      if (meta != null && l.estado !== "bom") l.fazer.push("Para sobrar mais: compras dentro dos 70% da venda e custos fixos revisados (contas de consumo, tarifas do banco, assinaturas).");
      l.link = { href: "/banco/fluxo", texto: "Ver fluxo de caixa" };
    }

    if (c === "caixa" && atual != null) {
      const lim = meta ?? 50;
      l.progresso = atual <= lim ? 1 : lim / atual;
      l.estado = atual <= lim ? "bom" : atual <= lim * 1.5 ? "atencao" : "ruim";
      const diasFalta = doMes.filter((f) => f.vendaSistema > 0 && diferenca(f) < -1);
      l.frase = atual === 0 ? "Nenhuma falta no caixa este mês." : `${diasFalta.length} dia${diasFalta.length === 1 ? "" : "s"} com falta, somando ${brl(atual)} (limite ${brl(lim)}).`;
      if (atual > lim) l.fazer.push("Nos dias com falta, confira a contagem do dinheiro e se toda sangria foi anotada: " + diasFalta.slice(0, 5).map((f) => f.data.slice(8, 10) + "/" + f.data.slice(5, 7)).join(", ") + ".");
      l.link = { href: "/banco/fluxo", texto: "Ver fechamentos" };
    }
    linhas.push(l);
  }

  const comMeta = linhas.filter((l) => l.meta && l.estado);
  return {
    mes, nome: mesCurto(mes), nomeAnt, linhas, passado, sugestao: sugerirMetas(passado),
    resumo: comMeta.length ? `${comMeta.filter((l) => l.estado === "bom").length} de ${comMeta.length} metas no caminho` : null,
  };
}
