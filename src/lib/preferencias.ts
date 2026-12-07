// Preferências de cada aparelho (Configurações): tema, cor de destaque, tamanho do texto e como o site chama você.
export const OPCOES = {
  tema: [["auto", "Automático (igual ao celular)"], ["claro", "Claro"], ["escuro", "Escuro"]],
  cor: [["laranja", "Laranja Esperança"], ["verde", "Verde"], ["vinho", "Vinho"], ["grafite", "Grafite"]],
  texto: [["normal", "Normal"], ["grande", "Grande"]],
} as const;
export type Preferencia = keyof typeof OPCOES;
export const PADRAO: Record<Preferencia, string> = { tema: "auto", cor: "laranja", texto: "normal" };
export const COR_AMOSTRA: Record<string, string> = { laranja: "#ea580c", verde: "#16a34a", vinho: "#be123c", grafite: "#57534e" };
