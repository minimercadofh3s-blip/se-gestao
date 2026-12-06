// Lê o extrato bancário no formato OFX (o Itaú exporta assim: "Salvar em outros formatos" › OFX).
// Funções puras: recebem o texto do arquivo e devolvem os lançamentos e os saldos de cada dia.

export type LancamentoOfx = { data: string; valor: number; descricao: string; chave: string };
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
    lancamentos.push({ data, valor, descricao, chave: `${base}|${n}` });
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
