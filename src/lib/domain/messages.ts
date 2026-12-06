import { formatDateBr, nightsBetween, type DateString } from "./dates";

// Modelo de mensagem: texto livre com campos entre chaves, ex.: "Olá, {nome}! Sua entrada é {entrada} às {checkin}."
// Módulo puro: não conhece banco nem tela.

// Os campos entre chaves são texto que quem usa o app escreve nos modelos, por isso ficam em português.
export const TEMPLATE_FIELDS = [
  { key: "nome", description: "Nome do cliente (ou \"hóspede\" quando a reserva não tem cliente)" },
  { key: "imovel", description: "Nome do imóvel" },
  { key: "entrada", description: "Data de entrada (dd/mm/aaaa)" },
  { key: "saida", description: "Data de saída (dd/mm/aaaa)" },
  { key: "checkin", description: "Horário de check-in do imóvel" },
  { key: "checkout", description: "Horário de check-out do imóvel" },
  { key: "hospedes", description: "Número de hóspedes" },
  { key: "noites", description: "Número de noites" },
] as const;

export type TemplateField = (typeof TEMPLATE_FIELDS)[number]["key"];
export type TemplateValues = Record<TemplateField, string>;

const FIELD_PATTERN = /\{\s*([A-Za-zÀ-ÿ_]+)\s*\}/g;
const KNOWN_FIELDS = new Set<string>(TEMPLATE_FIELDS.map((c) => c.key));

export type ReservationFields = {
  customerName: string | null;
  propertyName: string;
  checkIn: DateString;
  checkOut: DateString;
  checkinTime: string;
  checkoutTime: string;
  guests: number;
};

export function reservationValues(r: ReservationFields): TemplateValues {
  return {
    nome: r.customerName?.trim() || "hóspede",
    imovel: r.propertyName,
    entrada: formatDateBr(r.checkIn),
    saida: formatDateBr(r.checkOut),
    checkin: r.checkinTime,
    checkout: r.checkoutTime,
    hospedes: String(r.guests),
    noites: String(nightsBetween(r.checkIn, r.checkOut)),
  };
}

/** Troca cada {campo} conhecido pelo valor. Campo desconhecido fica como está, para quem escreveu o modelo perceber o erro. */
export function fillTemplate(text: string, values: TemplateValues): string {
  return text.replace(FIELD_PATTERN, (whole, name: string) => {
    const key = name.toLowerCase();
    return KNOWN_FIELDS.has(key) ? values[key as TemplateField] : whole;
  });
}

/** Campos escritos no modelo que o sistema não conhece (para avisar ao salvar). */
export function unknownFields(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(FIELD_PATTERN)) {
    if (!KNOWN_FIELDS.has(m[1].toLowerCase())) found.add(m[1]);
  }
  return [...found];
}
