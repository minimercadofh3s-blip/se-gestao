// Cálculos trabalhistas (CLT) para simulação: rescisão, férias e provisão de demissão.
// São estimativas em valores BRUTOS (sem descontar INSS e IR do funcionário). Confira sempre com o contador.

export type TipoRescisao = "sem_justa_causa" | "pedido" | "acordo" | "justa_causa";
export type Aviso = "indenizado" | "trabalhado";

export const TIPOS: [TipoRescisao, string][] = [
  ["sem_justa_causa", "Demissão sem justa causa (a loja demite)"],
  ["pedido", "Pedido de demissão (o funcionário pede)"],
  ["acordo", "Acordo entre as partes (art. 484-A)"],
  ["justa_causa", "Demissão por justa causa"],
];

export type Pessoa = { nome: string; registrado: boolean; salario: number; horasExtras: number; admissao: string; feriasTiradas: number };
/** Prazo para tirar as férias do período aquisitivo k (1 = primeiro ano). */
export function prazoFerias(admissao: string, k: number): { completa: string; limite: string } {
  return { completa: maisDias(maisMeses(admissao, 12 * k), -1), limite: maisDias(maisMeses(admissao, 12 * k + 12), -1) };
}
export type Simulacao = { pessoa: Pessoa; saida: string; tipo: TipoRescisao; aviso: Aviso; adiantado13: number };
export type Verba = { nome: string; detalhe: string; valor: number };
export type Resultado = {
  remuneracao: number; anos: number; diasAviso: number; projecao: string;
  verbas: Verba[]; total: number;
  fgts: { saldoEstimado: number; multa: number; multaPct: number; sobreRescisao: number; saque: boolean } | null;
  riscoSemRegistro: number | null;
  custoTotal: number; prazoPagamento: string; avisos: string[];
};

// ---- datas (texto aaaa-mm-dd, sem fuso) ----
const p = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const iso = (a: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.toISOString().slice(0, 10);
};
export const maisDias = (d: string, n: number) => { const [a, m, dd] = p(d); return iso(a, m, dd + n); };
const maisMeses = (d: string, n: number) => {
  const [a, m, dd] = p(d);
  const fim = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return iso(a, m + n, Math.min(dd, fim));
};
const diasNoMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

/** Meses completos entre duas datas (de 10/03 a 09/04 = 1 mês). */
export function mesesCompletos(de: string, ate: string): number {
  let n = 0;
  while (maisDias(maisMeses(de, n + 1), -1) <= ate) n++;
  return n;
}
export const anosCompletos = (de: string, ate: string) => Math.floor(mesesCompletos(de, ate) / 12);

/** Avos (1/12): um por mês cheio, e a fração final conta se tiver 15 dias ou mais. */
function avosPeriodo(de: string, ate: string): number {
  if (ate < de) return 0;
  const n = mesesCompletos(de, ate);
  const resto = Math.round((Date.parse(ate) - Date.parse(maisMeses(de, n))) / 864e5) + 1;
  return Math.min(12, n + (resto >= 15 ? 1 : 0));
}

/** Avos de 13º de um ano: meses do calendário com 15 dias ou mais trabalhados. */
export function avos13(ano: number, admissao: string, fim: string): number {
  let n = 0;
  for (let m = 1; m <= 12; m++) {
    const ini = iso(ano, m, 1), ult = iso(ano, m, diasNoMes(ano, m));
    const a = admissao > ini ? admissao : ini, b = fim < ult ? fim : ult;
    if (b >= a && (Date.parse(b) - Date.parse(a)) / 864e5 + 1 >= 15) n++;
  }
  return n;
}

/** Período aquisitivo de férias em andamento numa data. */
export function periodoAquisitivo(admissao: string, data: string): { inicio: string; fim: string; completos: number } {
  const completos = anosCompletos(admissao, data);
  const inicio = maisMeses(admissao, 12 * completos);
  return { inicio, fim: maisDias(maisMeses(inicio, 12), -1), completos };
}

export const diasDeAviso = (anos: number) => Math.min(90, 30 + 3 * anos);

export function calcularRescisao(s: Simulacao): Resultado {
  const { pessoa: f, saida, tipo } = s;
  const rem = f.salario + f.horasExtras;
  const dia = rem / 30;
  const anos = anosCompletos(f.admissao, saida);
  const avisos: string[] = [];
  const verbas: Verba[] = [];
  const ok = (v: Verba) => { if (v.valor) verbas.push(v); };

  // aviso prévio
  let diasAviso = 0, projecao = saida;
  const avisoTotal = diasDeAviso(anos);
  if (tipo === "sem_justa_causa" || tipo === "acordo") {
    if (s.aviso === "indenizado") {
      diasAviso = tipo === "acordo" ? Math.round(avisoTotal / 2) : avisoTotal;
      projecao = maisDias(saida, avisoTotal);
      ok({ nome: "Aviso prévio indenizado", detalhe: `${diasAviso} dias (30 + 3 por ano completo${tipo === "acordo" ? ", pela metade no acordo" : ""})`, valor: dia * diasAviso });
    } else avisos.push(`Aviso trabalhado: a pessoa trabalha mais ${avisoTotal} dias (pode reduzir 2 horas por dia ou faltar 7 dias corridos). A data de saída deve ser o último dia do aviso.`);
  }
  if (tipo === "pedido" && s.aviso === "indenizado") {
    ok({ nome: "Desconto do aviso não cumprido", detalhe: "30 dias, se a pessoa não cumprir o aviso", valor: -dia * 30 });
  }

  // saldo de salário
  const [ano, , d] = p(saida);
  ok({ nome: "Saldo de salário", detalhe: `${Math.min(d, 30)} dias trabalhados no mês`, valor: dia * Math.min(d, 30) });

  // 13º proporcional (anos anteriores considerados já pagos)
  if (tipo !== "justa_causa") {
    const [anoProj] = p(projecao);
    for (let a = ano; a <= anoProj; a++) {
      const n = avos13(a, f.admissao, projecao);
      if (n) ok({ nome: `13º proporcional ${a}`, detalhe: `${n}/12 de ${brlTxt(rem)}`, valor: (rem * n) / 12 });
    }
    if (s.adiantado13) ok({ nome: "13º já adiantado", detalhe: "1ª parcela paga antes", valor: -s.adiantado13 });
  }

  // férias vencidas e proporcionais
  const pa = periodoAquisitivo(f.admissao, projecao);
  const completos = anosCompletos(f.admissao, saida);
  const vencidas = Math.max(0, completos - f.feriasTiradas);
  // período k (de k = tiradas+1 até completos): prazo para tirar termina 12 meses depois de completar
  let emDobro = 0;
  for (let k = f.feriasTiradas + 1; k <= completos; k++) if (maisDias(maisMeses(f.admissao, 12 * k + 12), -1) < saida) emDobro++;
  if (vencidas - emDobro) ok({ nome: "Férias vencidas + 1/3", detalhe: `${vencidas - emDobro} período${vencidas - emDobro > 1 ? "s" : ""} completo${vencidas - emDobro > 1 ? "s" : ""} sem tirar`, valor: (vencidas - emDobro) * rem * (4 / 3) });
  if (emDobro) ok({ nome: "Férias vencidas em dobro + 1/3", detalhe: `${emDobro} período${emDobro > 1 ? "s" : ""} que passou do prazo de tirar (art. 137 da CLT)`, valor: emDobro * 2 * rem * (4 / 3) });
  if (tipo !== "justa_causa") {
    const n = avosPeriodo(pa.inicio, projecao);
    if (n) ok({ nome: "Férias proporcionais + 1/3", detalhe: `${n}/12 (período desde ${br(pa.inicio)})`, valor: ((rem * n) / 12) * (4 / 3) });
  }
  if (vencidas) avisos.push(`Considerei ${f.feriasTiradas} período${f.feriasTiradas === 1 ? "" : "s"} de férias já tirado${f.feriasTiradas === 1 ? "" : "s"}. Se não for isso, corrija na aba Equipe.`);

  const total = verbas.reduce((t, v) => t + v.valor, 0);

  // FGTS
  let fgts: Resultado["fgts"] = null, riscoSemRegistro: number | null = null;
  const meses = mesesCompletos(f.admissao, saida) + 1;
  const saldoEstimado = 0.08 * rem * meses * (13 / 12);
  const baseRescisao = verbas.filter((v) => /saldo|13º|aviso prévio indenizado/i.test(v.nome) && v.valor > 0).reduce((t, v) => t + v.valor, 0);
  const multaPct = tipo === "sem_justa_causa" ? 0.4 : tipo === "acordo" ? 0.2 : 0;
  if (f.registrado) {
    fgts = { saldoEstimado, multaPct, multa: saldoEstimado * multaPct, sobreRescisao: 0.08 * baseRescisao, saque: tipo === "sem_justa_causa" || tipo === "acordo" };
  } else {
    riscoSemRegistro = saldoEstimado * (1 + multaPct);
    avisos.push("Funcionário sem registro: na Justiça do Trabalho ele tem os mesmos direitos de um registrado, inclusive o FGTS de todo o período e a multa.");
  }
  const custoTotal = total + (fgts ? fgts.multa + fgts.sobreRescisao : 0);
  avisos.push("Valores brutos: o funcionário ainda tem desconto de INSS (e IR, se houver) sobre saldo de salário e 13º. Anos anteriores de 13º foram considerados já pagos.");

  return { remuneracao: rem, anos, diasAviso, projecao, verbas, total, fgts, riscoSemRegistro, custoTotal, prazoPagamento: maisDias(saida, 10), avisos };
}

export type ResultadoFerias = { dias: number; ferias: number; terco: number; abono: number; tercoAbono: number; total: number };
/** Férias: 30 dias, ou 20 dias + venda de 10 (abono pecuniário). */
export function calcularFerias(rem: number, venderDez: boolean): ResultadoFerias {
  const dias = venderDez ? 20 : 30;
  const ferias = (rem / 30) * dias, terco = ferias / 3;
  const abono = venderDez ? (rem / 30) * 10 : 0, tercoAbono = abono / 3;
  return { dias, ferias, terco, abono, tercoAbono, total: ferias + terco + abono + tercoAbono };
}

const br = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4);
const brlTxt = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
