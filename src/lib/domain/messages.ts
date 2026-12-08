import { formatDateBr, nightsBetween, type DateString } from "./dates";
import { numberedPeople, type Person } from "./guests";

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
  { key: "telefone", description: "Telefone do cliente" },
  { key: "email", description: "E-mail do cliente" },
  { key: "documento", description: "Documento do cliente (CPF ou passaporte)" },
  { key: "rg", description: "RG do cliente" },
  { key: "nascimento", description: "Data de nascimento do cliente" },
  { key: "nacionalidade", description: "Nacionalidade do cliente" },
  { key: "estado_civil", description: "Estado civil do cliente" },
  { key: "profissao", description: "Profissão do cliente" },
  { key: "endereco", description: "Endereço do cliente" },
  { key: "cidade", description: "Cidade do cliente" },
  { key: "acompanhantes", description: "Acompanhantes, um por linha" },
  { key: "lista_de_hospedes", description: "Todos que vão se hospedar, com documento e nascimento" },
  { key: "carro", description: "Modelo do carro" },
  { key: "placa", description: "Placa do carro" },
] as const;

const MISSING = "(não informado)";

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
  /** Dados do cliente além do nome (ausente quando a reserva não tem cliente). */
  customer?: Partial<Record<"phone" | "email" | "document" | "idCard" | "birthDate" | "nationality" | "maritalStatus" | "occupation" | "address" | "city", string>> | null;
  customerNotStaying?: boolean;
  companions?: Person[];
  carPlate?: string;
  carModel?: string;
};

export function reservationValues(r: ReservationFields): TemplateValues {
  const c = r.customer;
  const companions = r.companions ?? [];
  const holder = r.customerName?.trim() && !r.customerNotStaying ? [{ name: r.customerName.trim(), document: c?.document ?? "", birthDate: c?.birthDate ?? "" }] : [];
  const people = [...holder, ...companions];
  const or = (value: string | undefined) => value?.trim() || MISSING;
  return {
    nome: r.customerName?.trim() || "hóspede",
    imovel: r.propertyName,
    entrada: formatDateBr(r.checkIn),
    saida: formatDateBr(r.checkOut),
    checkin: r.checkinTime,
    checkout: r.checkoutTime,
    hospedes: String(r.guests),
    noites: String(nightsBetween(r.checkIn, r.checkOut)),
    telefone: or(c?.phone),
    email: or(c?.email),
    documento: or(c?.document),
    rg: or(c?.idCard),
    nascimento: c?.birthDate ? formatDateBr(c.birthDate) : MISSING,
    nacionalidade: or(c?.nationality),
    estado_civil: or(c?.maritalStatus),
    profissao: or(c?.occupation),
    endereco: or(c?.address),
    cidade: or(c?.city),
    acompanhantes: companions.length ? numberedPeople(companions, r.checkIn) : "nenhum",
    lista_de_hospedes: people.length ? numberedPeople(people, r.checkIn) : MISSING,
    carro: or(r.carModel),
    placa: or(r.carPlate),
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
