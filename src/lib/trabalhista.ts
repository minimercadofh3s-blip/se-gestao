// Regras trabalhistas usadas no módulo Funcionários: INSS 2026, 13º salário, custo de registrar e prazos.
// São estimativas para planejamento. Confira sempre com o contador.
import { avos13, anosCompletos, maisDias, prazoFerias } from "@/lib/rescisao";
import { diaUtil, diaUtilAnterior, feriado } from "@/lib/datas";

/** Para o salário, a lei conta o sábado como dia útil (só domingo e feriado ficam de fora). */
const diaUtilSalario = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay() !== 0 && !feriado(iso);
/** Dia de pagar salário: se cair em domingo ou feriado, antecipa. */
const antecSalario = (iso: string) => { let d = iso; while (!diaUtilSalario(d)) d = maisDias(d, -1); return d; };

// ---- INSS do empregado, tabela progressiva 2026 (salário mínimo R$ 1.621,00; teto R$ 8.475,55) ----
const FAIXAS_INSS: [number, number][] = [[1621.0, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]];
export function inssEmpregado(base: number): number {
  let total = 0, de = 0;
  for (const [ate, aliq] of FAIXAS_INSS) {
    if (base <= de) break;
    total += (Math.min(base, ate) - de) * aliq;
    de = ate;
  }
  return Math.round(total * 100) / 100;
}

// ---- 13º salário ----
export type Decimo = {
  avos: number; remuneracao: number; integral: number; sugestaoPrimeira: number; primeira: number;
  segundaBruta: number; inss: number; segundaLiquida: number; fgts: number; semAdmissao: boolean;
};
/**
 * 13º do ano: (salário + média de horas extras) × avos/12.
 * 1ª parcela (até 30/11): metade, sem descontos. 2ª parcela (até 20/12): o resto, menos o INSS sobre o 13º inteiro.
 * IR: com a isenção até R$ 5.000 (2026), salários desta faixa não têm IR. FGTS: 8% sobre o 13º inteiro (registrados).
 */
export function calcularDecimo(o: { salario: number; mediaHE: number; admissao: string | null; ano: number; primeira: number; registrado: boolean }): Decimo {
  const semAdmissao = !o.admissao;
  const avos = o.admissao ? avos13(o.ano, o.admissao, `${o.ano}-12-31`) : 12;
  const remuneracao = o.salario + o.mediaHE;
  const integral = Math.round(((remuneracao * avos) / 12) * 100) / 100;
  const sugestaoPrimeira = Math.round((integral / 2) * 100) / 100;
  const inss = o.registrado ? inssEmpregado(integral) : 0;
  const segundaBruta = Math.max(0, integral - o.primeira);
  return {
    avos, remuneracao, integral, sugestaoPrimeira, primeira: o.primeira, segundaBruta, inss,
    segundaLiquida: Math.max(0, segundaBruta - inss), fgts: o.registrado ? Math.round(integral * 0.08 * 100) / 100 : 0, semAdmissao,
  };
}

/** Data do pagamento: se cair em fim de semana ou feriado, antecipa para o dia útil anterior. */
export const antecipar = (iso: string) => (diaUtil(iso) ? iso : diaUtilAnterior(iso));
export const limites13 = (ano: number) => ({ primeira: antecipar(`${ano}-11-30`), segunda: antecipar(`${ano}-12-20`) });

// ---- Prazos trabalhistas ----
export type Prazo = { data: string; titulo: string; texto: string; gravidade: "bad" | "warn" | "info"; link: string };
export type PessoaPrazo = { nome: string; registrado: boolean; admissao: string | null; feriasTiradas: number; recebe13: boolean };
export type Pago13 = { primeira: number; primeiraPagaEm: string | null; segundaPagaEm: string | null };

/** Mês da data-base da convenção coletiva (reajuste anual). Na loja, o último reajuste foi em setembro. */
export const MES_DATA_BASE = 9;

const dias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 864e5);
const br = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);

/** Prazos dos próximos `janela` dias e tudo o que já passou do prazo. */
export function prazosTrabalhistas(pessoas: PessoaPrazo[], hoje: string, pagos13: Map<string, Pago13>, janela = 60): Prazo[] {
  const out: Prazo[] = [];
  const ate = maisDias(hoje, janela);
  const [ano, mes] = hoje.split("-").map(Number);
  const primeiro = (n: string) => n.split(" ")[0];

  // Férias: período completo que ainda não foi tirado
  for (const p of pessoas) {
    if (!p.admissao) {
      out.push({ data: hoje, titulo: `Falta a data de admissão de ${primeiro(p.nome)}`, texto: "Sem ela, o site não consegue avisar férias, 13º e experiência.", gravidade: "warn", link: "/funcionarios" });
      continue;
    }
    const completos = anosCompletos(p.admissao, hoje);
    for (let k = p.feriasTiradas + 1; k <= completos; k++) {
      const { limite } = prazoFerias(p.admissao, k);
      if (limite < hoje) out.push({ data: limite, titulo: `Férias de ${primeiro(p.nome)} vencidas`, texto: `O ${k}º período passou do prazo em ${br(limite)}: pela lei, são pagas em dobro. Marque as férias o quanto antes.`, gravidade: "bad", link: "/funcionarios/ferias" });
      else if (limite <= maisDias(hoje, 120)) out.push({ data: limite, titulo: `Férias de ${primeiro(p.nome)}: tirar até ${br(limite)}`, texto: `${k}º período completo. Faltam ${dias(hoje, limite)} dias; depois disso, as férias são pagas em dobro.`, gravidade: dias(hoje, limite) <= 45 ? "bad" : "warn", link: "/funcionarios/ferias" });
    }
    const prox = prazoFerias(p.admissao, completos + 1).completa;
    if (prox <= ate) out.push({ data: prox, titulo: `${primeiro(p.nome)} completa um período de férias`, texto: `Em ${br(prox)} fecha mais um ano: dá para programar as férias.`, gravidade: "info", link: "/funcionarios/ferias" });
    // Contrato de experiência (45 + 45 dias)
    const d45 = maisDias(p.admissao, 44), d90 = maisDias(p.admissao, 89);
    for (const [d, t] of [[d45, "1º prazo (45 dias)"], [d90, "fim (90 dias)"]] as const) {
      if (d >= hoje && d <= ate) out.push({ data: d, titulo: `Experiência de ${primeiro(p.nome)}: ${t}`, texto: `Em ${br(d)}. Decida antes se renova ou efetiva; sem aviso, o contrato vira por prazo indeterminado.`, gravidade: "warn", link: "/funcionarios" });
    }
  }

  // 13º salário do ano
  const lim = limites13(ano);
  const quem13 = pessoas.filter((p) => p.recebe13);
  if (quem13.length && (mes >= 10)) {
    const semPrimeira = quem13.filter((p) => { const x = pagos13.get(p.nome); return !x || (!x.primeira && !x.primeiraPagaEm); });
    const semSegunda = quem13.filter((p) => !pagos13.get(p.nome)?.segundaPagaEm);
    if (semPrimeira.length && lim.primeira <= ate) out.push({ data: lim.primeira, titulo: `13º: 1ª parcela até ${br(lim.primeira)}`, texto: `Falta marcar como paga: ${semPrimeira.map((p) => primeiro(p.nome)).join(", ")}.`, gravidade: lim.primeira < hoje ? "bad" : "warn", link: "/funcionarios/decimo" });
    if (semSegunda.length && lim.segunda <= ate) out.push({ data: lim.segunda, titulo: `13º: 2ª parcela até ${br(lim.segunda)}`, texto: `Falta pagar: ${semSegunda.map((p) => primeiro(p.nome)).join(", ")}.`, gravidade: lim.segunda < hoje ? "bad" : dias(hoje, lim.segunda) <= 15 ? "warn" : "info", link: "/funcionarios/decimo" });
  }

  // Todo mês: adiantamento no dia 15, pagamento do salário no dia 30 (último dia, em fevereiro) e guias de FGTS e INSS no dia 20.
  // Se o dia cair em domingo ou feriado, paga antes (sábado a loja paga normalmente).
  for (const m of [0, 1]) {
    const a = mes + m > 12 ? ano + 1 : ano, mm = ((mes + m - 1) % 12) + 1;
    const mesTxt = `${a}-${String(mm).padStart(2, "0")}`;
    const ultimo = new Date(Date.UTC(a, mm, 0)).getUTCDate();
    for (const [dia, titulo, texto] of [
      [15, "Adiantamento dos salários", "Adiantamento (vale) do dia 15."],
      [Math.min(30, ultimo), "Pagamento dos salários", "Pagamento do salário do mês, descontando o adiantamento do dia 15."],
    ] as const) {
      const d = antecSalario(`${mesTxt}-${String(dia).padStart(2, "0")}`);
      if (d >= hoje && d <= ate) out.push({ data: d, titulo: `${titulo}: ${br(d)}`, texto, gravidade: dias(hoje, d) <= 3 ? "warn" : "info", link: "/funcionarios/folha" });
    }
    const g = antecipar(`${a}-${String(mm).padStart(2, "0")}-20`);
    if (g >= hoje && g <= ate && pessoas.some((p) => p.registrado)) out.push({ data: g, titulo: `FGTS e INSS até ${br(g)}`, texto: "Guias da folha do mês anterior (FGTS Digital e DCTFWeb).", gravidade: dias(hoje, g) <= 3 ? "warn" : "info", link: "/funcionarios/folha" });
  }

  // Reajuste da convenção (data-base)
  if (mes === MES_DATA_BASE - 1 || mes === MES_DATA_BASE) {
    out.push({ data: `${ano}-${String(MES_DATA_BASE).padStart(2, "0")}-01`, titulo: "Reajuste da convenção coletiva", texto: "A data-base é em setembro: confira o novo piso com o contador e atualize os salários na planilha.", gravidade: "info", link: "/funcionarios" });
  }

  const ordem = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade] || a.data.localeCompare(b.data));
}

// ---- Custo de registrar quem está sem registro ----
/** Quanto a mais por mês: FGTS de 8% sobre salário + reservas de 13º e férias. No Simples (comércio), o INSS da empresa já vem no DAS. */
export function custoDeRegistrar(salario: number, mediaHE: number) {
  const rem = salario + mediaHE;
  const fgtsMes = 0.08 * (rem + rem / 12 + rem / 36);
  const inssFuncionario = inssEmpregado(rem);
  return { fgtsMes, fgtsAno: fgtsMes * 12, inssFuncionario };
}
