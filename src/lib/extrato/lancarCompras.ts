import "server-only";
// Compra reconhecida na conciliação do banco (Pix ao fornecedor, Ceasa) vai para Compras no dia em que aconteceu:
// se a compra já está lançada (mesmo valor, no dia ou até 3 dias depois), só confirma; se não está, lança como paga no Pix
// e acrescenta na BASE DE NOTAS (o mesmo espelhamento de quando se lança mercadoria no site).
import { supabaseServidor } from "../supabase/servidor";
import { acrescentarBoletoNaPlanilha, acrescentarCompraNaSemana, marcarPagoNaPlanilha } from "../planilhas/espelhar";
import { hojeISO, somarDias } from "../datas";
import { casa, nomeDo } from "./classificar";

export { MARCA_CONCILIACAO } from "./marcas";
import { MARCA_CONCILIACAO } from "./marcas";
/** Só o que aconteceu nas últimas semanas: o que é mais antigo já foi lançado na planilha do jeito de antes. */
const DIAS_ATRAS = 21;

/** Marca curta e estável de um lançamento do extrato (para não lançar a mesma compra duas vezes). */
export function refDo(chave: string): string {
  let h = 5381;
  for (const c of chave) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return "ref " + h.toString(36);
}

type Lanc = { chave: string; data: string; valor: number; descricao: string };

export async function lancarComprasDoBanco(lojaId: string, lancs: Lanc[], grupo: string): Promise<{ lancadas: number; confirmadas: number; avisos: string[] }> {
  const supabase = await supabaseServidor();
  const desde = somarDias(hojeISO(), -DIAS_ATRAS);
  // Boleto pago aparece no extrato como "BOLETO PAGO" e já está em Boletos: aqui só Pix e pagamentos avulsos.
  const lista = lancs.filter((l) => l.valor < 0 && l.data >= desde && !/^BOLETO PAGO/i.test(l.descricao));
  const out = { lancadas: 0, confirmadas: 0, avisos: [] as string[] };
  if (!lista.length) return out;
  const datas = lista.map((l) => l.data).sort();
  const { data: bol } = await supabase.from("boletos").select("id, fornecedor, valor, vencimento, observacao")
    .eq("loja_id", lojaId).gte("vencimento", somarDias(datas[0], -3)).lte("vencimento", somarDias(datas.at(-1)!, 3));
  const livres = ((bol ?? []) as { id: string; fornecedor: string; valor: number; vencimento: string; observacao: string | null }[]).map((b) => ({ ...b, valor: Number(b.valor) }));
  for (const l of lista) {
    const valor = Math.round(-l.valor * 100) / 100;
    const nome = nomeDo(l.descricao);
    // Já lançada? Primeiro a que o site lançou deste mesmo lançamento; depois qualquer compra de mesmo valor perto do dia.
    let k = livres.findIndex((b) => (b.observacao ?? "").includes(refDo(l.chave)));
    if (k < 0) k = livres.findIndex((b) => Math.abs(b.valor - valor) < 0.011 && b.vencimento >= somarDias(l.data, -1) && b.vencimento <= somarDias(l.data, 3) && (casa(nomeDo(b.fornecedor), nome) || /^CEASA/i.test(b.fornecedor) || !b.observacao?.includes(MARCA_CONCILIACAO)));
    if (k >= 0) { livres.splice(k, 1); out.confirmadas++; continue; }
    const fornecedor = (grupo === "Compra do Ceasa" ? "CEASA " + nome : nome).slice(0, 80);
    const observacao = `${MARCA_CONCILIACAO} · ${nome} · ${refDo(l.chave)}`;
    const { error } = await supabase.from("boletos").insert({
      loja_id: lojaId, fornecedor, vencimento: l.data, valor, forma: "Pix", pago: true, pago_em: l.data, observacao, categoria: "Mercadoria",
    });
    if (error) { out.avisos.push(`${fornecedor}: ${error.message}`); continue; }
    out.lancadas++;
    const a = await acrescentarBoletoNaPlanilha(lojaId, { fornecedor, documento: null, valor, vencimento: l.data, forma: "Pix", observacao: MARCA_CONCILIACAO, hoje: l.data });
    if (a) out.avisos.push(a);
    else { const p = await marcarPagoNaPlanilha(lojaId, { fornecedor, documento: null, valor, vencimento: l.data }, true); if (p) out.avisos.push(p); }
    // Compra reconhecida no extrato (Ceasa e outros Pix): também na aba SEMANA, no dia do Pix.
    const w = await acrescentarCompraNaSemana(lojaId, { data: l.data, fornecedor, forma: "Pix", valor });
    if (w) out.avisos.push(w);
  }
  out.avisos = [...new Set(out.avisos)];
  return out;
}

/** Depois de responder que um nome é compra: lança em Compras os lançamentos dele das últimas semanas. */
export async function lancarComprasDoNome(lojaId: string, descricao: string, grupo: string) {
  const supabase = await supabaseServidor();
  const nome = nomeDo(descricao);
  const { data } = await supabase.from("extrato_lancamentos").select("chave, data, valor, descricao, grupo")
    .eq("loja_id", lojaId).lt("valor", 0).gte("data", somarDias(hojeISO(), -DIAS_ATRAS));
  const doNome = ((data ?? []) as (Lanc & { grupo: string | null })[])
    .filter((l) => (!l.grupo || l.grupo === grupo) && casa(nome, nomeDo(l.descricao)))
    .map((l) => ({ ...l, valor: Number(l.valor) }));
  return lancarComprasDoBanco(lojaId, doNome, grupo);
}
