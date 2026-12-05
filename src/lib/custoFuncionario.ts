// Custo mensal de um funcionário na tela inicial (pode ser usado no servidor e no navegador).
import type { Funcionario } from "@/lib/planilhas/lerDre";

/**
 * Custo fixo do mês na tela inicial: salário bruto + benefício (cesta) + reservas de 13º e 1/3 de férias + FGTS.
 * Horas extras e domingos (VR) ficam de fora: entram depois, com os holerites.
 * Segue as mesmas regras da planilha: 13º = salário/12; 1/3 de férias = salário/36; FGTS 8% sobre salário + reservas.
 */
export type CustoFixo = { salario: number; beneficio: number; res13: number; resFerias: number; fgts: number; multaFgts: number; reservas: number; total: number };
export function custoFixo(f: Funcionario): CustoFixo {
  const salario = f.salario, beneficio = f.cesta;
  const res13 = f.res13 > 0 ? salario / 12 : 0;
  const resFerias = f.resFerias > 0 ? salario / 36 : 0;
  const fgts = f.registrado ? 0.08 * (salario + res13 + resFerias) : 0; // FGTS só para quem é registrado
  const multaFgts = f.registrado && f.fgts > 0 ? fgts * (f.multaFgts / f.fgts) : 0;
  const reservas = res13 + resFerias + fgts + multaFgts;
  return { salario, beneficio, res13, resFerias, fgts, multaFgts, reservas, total: salario + beneficio + reservas };
}
