// Lê o extrato bancário no formato OFX (o Itaú exporta assim: "Salvar em outros formatos" › OFX).
// Funções puras: recebem o texto do arquivo e devolvem os lançamentos e os saldos de cada dia.
//
// Fim de semana: o Itaú lança na segunda tudo o que aconteceu no sábado e no domingo, na ordem em que aconteceu.
// O Pix das vendas traz o dia real no texto ("PIX RECEBIDO MINIMER05/12"): ele marca onde começa cada dia.
// Assim, `data` é o dia em que o dinheiro saiu ou entrou de verdade; `dataBanco` é o dia em que o banco lançou.
// Repasse de cartão e vale (Cielo, Rede, Ticket, Pluxee…) só cai em dia útil: fica no dia do banco.

import { somarDias } from "../datas";

export type LancamentoOfx = { data: string; dataBanco: string; valor: number; descricao: string; chave: string };
export type ExtratoOfx = {
  banco: string; conta: string; de: string | null; ate: string | null;
  lancamentos: LancamentoOfx[];
  /** Saldo no fim de cada dia (linhas "SALDO TOTAL DISPONÍVEL DIA" do Itaú). */
  saldos: { data: string; saldo: number }[];
  /** Saldo da conta no momento em que o arquivo foi gerado. */
  saldoAtual: { data: string; saldo: number } | null;
};

const iso = (d: string) => (/^\d{8}/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null);
const tag = (bloco: string, nome: string) => new RegExp(`<${nome}>([^<\\r\\n]*)`, "i").exec(bloco)?.[1]?.trim() ?? "";

const REPASSE = /^RECEBIMENTOS? |CIELO|REDECARD|STONE|GETNET|PAGSEGURO/i;
const DIA_NO_PIX = /^PIX RECEBIDO\b.{0,12}?(\d{2})\/(\d{2})\b/i;

/** Põe em cada lançamento lançado depois de dias sem movimento (segunda, dia após feriado) o dia em que aconteceu. */
export function diaReal(lancamentos: { data: string; dataBanco: string; valor: number; descricao: string }[]): void {
  const dias = [...new Set(lancamentos.map((l) => l.dataBanco))].sort();
  for (let i = 1; i < dias.length; i++) {
    const anterior = dias[i - 1], dia = dias[i];
    if (somarDias(anterior, 1) === dia) continue; // sem dias vazios no meio: nada a mudar
    let atual = somarDias(anterior, 1); // o que vem antes do primeiro Pix com data: o primeiro dia sem lançamento
    for (const l of lancamentos) {
      if (l.dataBanco !== dia) continue;
      const m = DIA_NO_PIX.exec(l.descricao);
      if (m) {
        const d = `${dia.slice(0, 4)}-${m[2]}-${m[1]}`;
        const certo = d > dia ? `${Number(dia.slice(0, 4)) - 1}-${m[2]}-${m[1]}` : d; // virada de ano
        if (certo > anterior && certo <= dia && certo > atual) atual = certo;
      }
      l.data = REPASSE.test(l.descricao) && l.valor > 0 ? dia : atual;
    }
  }
}

export function lerOfx(texto: string): ExtratoOfx {
  if (!/<OFX>/i.test(texto)) throw new Error("Este arquivo não é um extrato OFX.");
  const lancamentos: LancamentoOfx[] = [];
  const saldos: ExtratoOfx["saldos"] = [];
  const vistos = new Map<string, number>();
  for (const m of texto.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)) {
    const b = m[1];
    const data = iso(tag(b, "DTPOSTED"));
    const valor = Number(tag(b, "TRNAMT").replace(",", "."));
    const descricao = (tag(b, "MEMO") || tag(b, "NAME")).replace(/\s+/g, " ");
    if (!data || !Number.isFinite(valor)) continue;
    if (/^SALDO\b/i.test(descricao)) { saldos.push({ data, saldo: valor }); continue; }
    // Chave estável: o mesmo lançamento em dois arquivos (períodos que se sobrepõem) não entra duas vezes.
    const base = `${data}|${valor.toFixed(2)}|${descricao}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    lancamentos.push({ data, dataBanco: data, valor, descricao, chave: `${base}|${n}` });
  }
  diaReal(lancamentos);
  // Saldo no fim do sábado e do domingo: o saldo de sexta mais o que aconteceu em cada dia.
  for (const l of lancamentos) {
    if (l.data === l.dataBanco || saldos.some((s) => s.data === l.data)) continue;
    const antes = saldos.filter((s) => s.data < l.data).sort((a, b) => (a.data < b.data ? -1 : 1)).at(-1);
    if (!antes) continue;
    for (let d = somarDias(antes.data, 1), v = antes.saldo; d <= l.data; d = somarDias(d, 1)) {
      v += lancamentos.filter((x) => x.data === d && x.dataBanco !== d).reduce((s, x) => s + x.valor, 0);
      if (!saldos.some((s) => s.data === d)) saldos.push({ data: d, saldo: Math.round(v * 100) / 100 });
    }
  }
  const led = /<LEDGERBAL>([\s\S]*?)<\/LEDGERBAL>/i.exec(texto)?.[1] ?? "";
  const ledData = iso(tag(led, "DTASOF")), ledValor = Number(tag(led, "BALAMT"));
  return {
    banco: tag(texto, "BANKID"), conta: tag(texto, "ACCTID"),
    de: iso(tag(texto, "DTSTART")), ate: iso(tag(texto, "DTEND")),
    lancamentos, saldos: saldos.sort((a, b) => (a.data < b.data ? -1 : 1)),
    saldoAtual: ledData && Number.isFinite(ledValor) && tag(led, "BALAMT") ? { data: ledData, saldo: ledValor } : null,
  };
}
