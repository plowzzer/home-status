// Única tabela de permissões do app: Papel × recurso × ação.
// Fonte: GLOSSARY.md (Papel) e o mapa de telas do canvas. Falha fechada: o que não está aqui é negado.

export const PAPEIS = ["dono", "gestor", "equipe"] as const;
export type Papel = (typeof PAPEIS)[number];

export const ACOES = ["ler", "escrever"] as const;
export type Acao = (typeof ACOES)[number];

type Marca = "" | "r" | "rw";

// [dono, gestor, equipe]
export const POLITICAS = {
  painel: ["r", "r", "r"], // "Esta semana"
  calendario: ["rw", "rw", "r"],
  reserva: ["rw", "rw", "r"], // datas, canal, hóspedes, estado
  reserva_valores: ["rw", "rw", ""], // Valor bruto e saldo da reserva
  precos: ["rw", "rw", ""], // Preço-base e Ajustes de preço
  imovel: ["rw", "r", "r"], // cadastro do Imóvel (Equipe só nos liberados, ver escopo abaixo)
  cliente_nome: ["rw", "rw", "r"], // nome do hóspede, para a operação do dia
  cliente: ["rw", "rw", ""], // contato, documento e observações
  desistencia: ["rw", "rw", ""],
  anotacao: ["rw", "rw", ""],
  mensagem: ["rw", "rw", ""], // Modelos de mensagem
  ical: ["rw", "rw", ""], // revisão de eventos importados
  feedback: ["rw", "rw", ""],
  itens: ["rw", "rw", "rw"],
  itens_compra: ["r", "r", ""], // ligação do Item com o Lançamento da compra
  financeiro: ["rw", "", ""],
  usuarios: ["rw", "", ""],
  configuracao: ["rw", "", ""],
} as const satisfies Record<string, readonly [Marca, Marca, Marca]>;

export type Recurso = keyof typeof POLITICAS;
export const RECURSOS = Object.keys(POLITICAS) as Recurso[];

export function pode(papel: Papel, recurso: Recurso, acao: Acao): boolean {
  const indice = PAPEIS.indexOf(papel);
  const linha: readonly string[] | undefined = (POLITICAS as Record<string, readonly string[]>)[recurso];
  if (indice < 0 || !linha) return false;
  const marca = linha[indice];
  return acao === "ler" ? marca.includes("r") : marca.includes("w");
}

export function recursosVisiveis(papel: Papel): Recurso[] {
  return RECURSOS.filter((r) => pode(papel, r, "ler"));
}

// Escopo por Imóvel: Dono e Gestor veem todos; Equipe só os liberados para ela.
// A lista de imóveis liberados é gravada na Fase 2, junto com o cadastro de Imóveis.
export function vePorImovel(papel: Papel): "todos" | "liberados" {
  return papel === "equipe" ? "liberados" : "todos";
}
