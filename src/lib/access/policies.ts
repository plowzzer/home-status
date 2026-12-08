// Única tabela de permissões do app: Papel × recurso × ação.
// Fonte: GLOSSARY.md (Papel) e o mapa de telas do canvas. Falha fechada: o que não está aqui é negado.

export const ROLES = ["owner", "manager", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = ["read", "write"] as const;
export type Action = (typeof ACTIONS)[number];

type PolicyMark = "" | "r" | "rw";

// [owner, manager, staff]
export const POLICIES = {
  dashboard: ["r", "r", "r"], // "Esta semana"
  calendar: ["rw", "rw", "r"],
  reservation: ["rw", "rw", "r"], // datas, canal, hóspedes, estado
  reservation_amounts: ["rw", "rw", ""], // Valor bruto e saldo da reserva
  prices: ["rw", "rw", ""], // Preço-base, Regras de preço e Ajustes de preço
  property: ["rw", "r", "r"], // cadastro do Imóvel (Equipe só nos liberados, ver escopo abaixo)
  customer_name: ["rw", "rw", "r"], // nome do hóspede, para a operação do dia
  guest_list: ["rw", "rw", "r"], // Lista de hóspedes: nomes, documentos, nascimento e carro
  customer: ["rw", "rw", ""], // contato, documento, observações e demais dados
  cancellation: ["rw", "rw", ""],
  note: ["rw", "rw", ""],
  message: ["rw", "rw", ""], // Modelos de mensagem
  pipeline: ["rw", "rw", ""], // Esteira: mover cartões e marcar Tarefas
  pipeline_setup: ["rw", "", ""], // Etapas e Tarefas de cada Esteira
  ical: ["rw", "rw", ""], // revisão de eventos importados
  feedback: ["rw", "rw", ""],
  items: ["rw", "rw", "rw"],
  item_purchase: ["r", "r", ""], // ligação do Item com o Lançamento da compra
  finance: ["rw", "", ""],
  users: ["rw", "", ""],
  settings: ["rw", "", ""],
} as const satisfies Record<string, readonly [PolicyMark, PolicyMark, PolicyMark]>;

export type Resource = keyof typeof POLICIES;
export const RESOURCES = Object.keys(POLICIES) as Resource[];

export function can(role: Role, resource: Resource, action: Action): boolean {
  const index = ROLES.indexOf(role);
  const row: readonly string[] | undefined = (POLICIES as Record<string, readonly string[]>)[resource];
  if (index < 0 || !row) return false;
  const flag = row[index];
  return action === "read" ? flag.includes("r") : flag.includes("w");
}

export function visibleResources(role: Role): Resource[] {
  return RESOURCES.filter((r) => can(role, r, "read"));
}

// Escopo por Imóvel: Dono e Gestor veem todos; Equipe só os liberados para ela.
// A lista de imóveis liberados é gravada na Fase 2, junto com o cadastro de Imóveis.
export function scopeByProperty(role: Role): "all" | "granted" {
  return role === "staff" ? "granted" : "all";
}
