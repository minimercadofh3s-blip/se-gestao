// Funcionários: equipe e custo, férias e simulação de rescisão (só dono e gerente).
import { SubAbas } from "@/components/Navegacao";
import { Titulo } from "@/components/ui";

export default function FuncionariosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Titulo titulo="Funcionários" sub="Custo, folha do mês, 13º, prazos, férias e rescisão de cada pessoa" />
      <SubAbas semMargemTopo abas={[["/funcionarios", "Equipe e custo", "users"], ["/funcionarios/folha", "Folha do mês", "cash"], ["/funcionarios/decimo", "13º salário", "wallet"], ["/funcionarios/prazos", "Prazos", "alert"], ["/funcionarios/historico", "Histórico", "chart"], ["/funcionarios/ferias", "Férias", "cal"], ["/funcionarios/rescisao", "Rescisão e provisão", "wallet"]]} />
      {children}
    </>
  );
}
