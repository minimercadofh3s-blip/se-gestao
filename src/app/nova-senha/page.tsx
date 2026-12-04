import { FormularioNovaSenha } from "@/components/FormularioNovaSenha";

export const metadata = { title: "Senha nova · SE Gestão" };

// Aberta pelo link do e-mail "Esqueci minha senha" (a pessoa já chega com a sessão ativa).
export default function NovaSenha() {
  return (
    <div className="entrada">
      <div className="entrada-caixa">
        <div className="logo" style={{ justifyContent: "center", marginBottom: 22 }}>
          <div className="m">SE</div>
          <div><b>SE Gestão</b><small>Criar uma senha nova</small></div>
        </div>
        <FormularioNovaSenha />
      </div>
    </div>
  );
}
