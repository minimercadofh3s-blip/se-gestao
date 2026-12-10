// Confere cada nota fiscal emitida contra a loja com o que já foi lançado (Boletos e abas SEMANA da planilha de Compras).
// A pendência some sozinha quando a nota aparece lançada por qualquer caminho: site, foto no Claude ou planilha.
import { chaveFornecedor } from "@/lib/planilhas/lerCompras";
import { numeroLimpo, type Parcela } from "@/lib/nfe";

export type NotaConferir = {
  chave: string; numero: string; emissao: string; emitente: string; fantasia: string; nome: string | null;
  valor: number; parcelas: Parcela[]; situacao: "pendente" | "chegou" | "nao_recebida";
};
export type BoletoConferir = { id?: string; fornecedor: string; documento: string; observacao: string; valor: number; vencimento: string };
export type CompraConferir = { data: string; fornecedor: string; valor: number };
/** `fornecedor`: o nome como está escrito em Boletos/planilha, quando a nota casou sem depender do nome (o site aprende). */
/** `ids`: os boletos em que a nota foi achada (para corrigir pela tela de Notas). */
export type Achado = { como: "numero" | "parcelas" | "valor" | "semana"; texto: string; fornecedor?: string; ids?: string[] } | null;

/** Nome da planilha limpo: "ATACADAO (NF 147065)" → "ATACADAO". */
const limpo = (f: string) => f.replace(/\s*\(.*$/, "").trim().toUpperCase();
/** Se todos os boletos são do mesmo fornecedor, devolve o nome dele. */
const unico = (bs: { fornecedor: string }[]) => { const k = new Set(bs.map((b) => chaveFornecedor(limpo(b.fornecedor)))); return k.size === 1 && bs.length ? limpo(bs[0].fornecedor) : undefined; };

const idsDe = (bs: BoletoConferir[]) => bs.map((b) => b.id).filter((x): x is string => !!x);
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** Chaves de comparação do fornecedor da nota: nome dado pela loja, nome fantasia e razão social. */
function chaves(n: NotaConferir): string[] {
  return [n.nome, n.fantasia, n.emitente].filter(Boolean).map((x) => chaveFornecedor(x!)).filter((k) => k.length >= 3);
}
/** Mesmo fornecedor? "COCA COLA" × "COCACOLAFEMSA", "ATACADAO" × "ATACADAO (NF 147065)". */
export function mesmoFornecedor(n: NotaConferir, nome: string): boolean {
  const b = chaveFornecedor(nome.replace(/\(.*?\)/g, ""));
  if (b.length < 3) return false;
  return chaves(n).some((k) => k === b || k.startsWith(b) || b.startsWith(k));
}

/** O número da nota aparece no documento ou na observação do boleto? */
function temNumero(numero: string, b: BoletoConferir): boolean {
  if (!numero) return false;
  if (numeroLimpo(b.documento) === numero) return true;
  const obs = b.observacao.replace(/(\d)\.(?=\d{3}\b)/g, "$1"); // "8.909.697" → "8909697"
  return new RegExp(`(^|\\D)0*${numero}(\\D|$)`).test(obs);
}

export function conferir(n: NotaConferir, boletos: BoletoConferir[], compras: CompraConferir[]): Achado {
  const numero = numeroLimpo(n.numero);
  // 1) Pelo número da nota (com 6 dígitos ou mais basta o número; com menos, o fornecedor também precisa bater)
  const porNumero = boletos.filter((b) => temNumero(numero, b) && (numero.length >= 6 || mesmoFornecedor(n, b.fornecedor)));
  if (porNumero.length) return { como: "numero", texto: `Lançada em Boletos (${porNumero.length === 1 ? "1 parcela" : porNumero.length + " parcelas"}, pelo número da nota)`, fornecedor: unico(porNumero), ids: idsDe(porNumero) };
  const doFornecedor = boletos.filter((b) => mesmoFornecedor(n, b.fornecedor));
  // 2) Pelas parcelas: cada vencimento da nota tem um boleto do fornecedor com o mesmo valor (até 5 dias de diferença)
  if (n.parcelas.length && n.parcelas.every((p) => doFornecedor.some((b) => Math.abs(b.valor - p.valor) <= 0.05 && dias(b.vencimento, p.vencimento) <= 5))) {
    const usados = n.parcelas.map((p) => doFornecedor.find((b) => Math.abs(b.valor - p.valor) <= 0.05 && dias(b.vencimento, p.vencimento) <= 5)!);
    return { como: "parcelas", texto: "Lançada em Boletos (conferida pelos valores e vencimentos)", ids: idsDe(usados) };
  }
  // 2b) Mesmo sem bater o nome do fornecedor: todas as parcelas com o valor exato (centavos) e vencimento até 3 dias
  //     (nota de pelo menos R$ 100; o nome na planilha muitas vezes é diferente da razão social da nota)
  if (n.parcelas.length && n.valor >= 100 && n.parcelas.every((p) => boletos.some((b) => Math.abs(b.valor - p.valor) <= 0.01 && dias(b.vencimento, p.vencimento) <= 3))) {
    const usados = n.parcelas.map((p) => boletos.find((b) => Math.abs(b.valor - p.valor) <= 0.01 && dias(b.vencimento, p.vencimento) <= 3)!);
    return { como: "parcelas", texto: "Lançada em Boletos (mesmos valores e vencimentos)", fornecedor: unico(usados), ids: idsDe(usados) };
  }
  // 3) Sem parcelas na nota: um boleto do fornecedor com o valor total
  const peloValor = !n.parcelas.length && n.emissao ? doFornecedor.find((b) => Math.abs(b.valor - n.valor) <= 1 && b.vencimento >= n.emissao && dias(b.vencimento, n.emissao) <= 60) : undefined;
  if (peloValor) {
    return { como: "valor", texto: "Lançada em Boletos (conferida pelo valor)", ids: idsDe([peloValor]) };
  }
  // 4) Anotada na aba SEMANA (compras do dia) com o mesmo valor, perto da emissão
  const c = naSemana(n, compras);
  if (c) return { como: "semana", texto: `Consta nas compras do dia ${c.data.slice(8, 10)}/${c.data.slice(5, 7)} (aba SEMANA)`, fornecedor: limpo(c.fornecedor) };
  return null;
}

/** A nota está anotada na aba SEMANA da planilha (mesmo fornecedor, mesmo valor, até 10 dias da emissão)? */
export function naSemana(n: NotaConferir, compras: CompraConferir[]): CompraConferir | undefined {
  return n.emissao ? compras.find((x) => mesmoFornecedor(n, x.fornecedor) && Math.abs(x.valor - n.valor) <= 1 && dias(x.data, n.emissao) <= 10) : undefined;
}

/** A nota ainda pede alguma ação? Não pede quando: já está lançada, foi cancelada, não foi recebida, ou já chegou e
 *  não tem boleto (à vista) ou o boleto vai entrar sozinho quando a Receita mandar a nota completa. */
export const precisaAtencao = (n: { achado: unknown; cancelada?: boolean; situacao: string; completa?: boolean; parcelas: unknown[]; formas: string[] }) =>
  !semCusto(n) && !n.achado && !n.cancelada && n.situacao !== "nao_recebida" && !(n.situacao === "chegou" && (n.completa === false || notaAVista(n)));

/** Formas que são pagamento na hora (à vista). Boleto, "A prazo", "Outros" e nota sem forma NÃO contam como à vista. */
const NA_HORA = new Set(["À vista", "Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Vale alimentação", "Vale refeição", "Cheque"]);
/** A nota foi paga à vista? Só se não tem parcelas e todas as formas de pagamento são "na hora". */
export const notaAVista = (n: { parcelas: unknown[]; formas: string[] }) =>
  !n.parcelas.length && n.formas.some((f) => f !== "Compra") && n.formas.every((f) => f === "Compra" || NA_HORA.has(f));

/** Nota de bonificação (mercadoria grátis do fornecedor): não se paga, não entra em Boletos nem nas compras. */
export const ehBonificacao = (n: { formas: string[] }) => n.formas.includes("Bonificação");
/** Nota de remessa (freezer em comodato, vasilhame, demonstração, conserto): não é compra e não se paga. */
export const ehRemessa = (n: { formas: string[] }) => n.formas.includes("Remessa");
/** Bonificação ou remessa: não entra em Boletos, nas compras da semana nem nas somas. */
export const semCusto = (n: { formas: string[] }) => ehBonificacao(n) || ehRemessa(n);
