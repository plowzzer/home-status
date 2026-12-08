import { AMENITY_CATEGORIES, type AmenityCategory, type AmenityStatus } from "./amenities";

// Ficha do imóvel: os campos, a validação e o texto que se copia para perguntar a uma IA.
// Módulo puro: não conhece banco nem tela.

export const PROPERTY_TYPES = ["Casa", "Apartamento", "Casa de temporada", "Chalé", "Sobrado", "Kitnet ou studio", "Loft", "Flat", "Sítio ou chácara", "Cabana", "Pousada"];

export const DESCRIPTION_FIELDS = {
  description: "Descrição",
  houseGuide: "Guia da casa",
  houseRules: "Regras da casa",
  arrival: "Instruções de chegada",
  departure: "Instruções de saída",
  parking: "Estacionamento",
  neighborhood: "Região",
} as const;

export const ACCESS_FIELDS = {
  wifiName: "Rede do Wi-Fi",
  wifiPassword: "Senha do Wi-Fi",
  lockCode: "Código da fechadura ou portão",
  keyLocation: "Onde fica a chave",
} as const;

export const COUNT_FIELDS = {
  maxGuests: "Máximo de hóspedes",
  bedrooms: "Quartos",
  beds: "Camas",
  bathrooms: "Banheiros",
} as const;

export type DescriptionField = keyof typeof DESCRIPTION_FIELDS;
export type AccessField = keyof typeof ACCESS_FIELDS;
export type CountField = keyof typeof COUNT_FIELDS;
type TextField = "propertyType" | "address" | "bedsDetail" | DescriptionField | AccessField;

export type SheetInfo = Record<TextField, string> & Record<CountField, number | null>;

export const EMPTY_SHEET: SheetInfo = {
  propertyType: "",
  address: "",
  maxGuests: null,
  bedrooms: null,
  beds: null,
  bathrooms: null,
  bedsDetail: "",
  description: "",
  houseGuide: "",
  houseRules: "",
  arrival: "",
  departure: "",
  parking: "",
  neighborhood: "",
  wifiName: "",
  wifiPassword: "",
  lockCode: "",
  keyLocation: "",
};

export const MAX_LONG_TEXT = 4000;
export const MAX_SHORT_TEXT = 300;
export const MAX_COUNT = 100;

const LONG_FIELDS = new Set<string>(["bedsDetail", ...Object.keys(DESCRIPTION_FIELDS)]);
const LABELS: Record<keyof SheetInfo, string> = { propertyType: "Tipo de imóvel", address: "Endereço", bedsDetail: "Onde fica cada cama", ...COUNT_FIELDS, ...DESCRIPTION_FIELDS, ...ACCESS_FIELDS };

export const fieldLabel = (field: keyof SheetInfo) => LABELS[field];

export function validateSheet(d: Partial<SheetInfo>): string | null {
  for (const [field, value] of Object.entries(d) as [keyof SheetInfo, string | number | null][]) {
    if (typeof value === "string") {
      const max = LONG_FIELDS.has(field) ? MAX_LONG_TEXT : MAX_SHORT_TEXT;
      if (value.length > max) return `${LABELS[field]}: no máximo ${max} caracteres.`;
    } else if (value !== null) {
      // Banheiro aceita meio (lavabo); os outros são inteiros.
      const step = field === "bathrooms" ? 2 : 1;
      if (!Number.isInteger(value * step) || value < 0 || value > MAX_COUNT) return `${LABELS[field]}: informe um número${step === 2 ? " (pode ser 1,5)" : " inteiro"} de 0 a ${MAX_COUNT}.`;
    }
  }
  return null;
}

export const formatCount = (n: number) => String(n).replace(".", ",");

export type Amenity = {
  /** Chave da lista pronta, ou null numa Comodidade acrescentada. */
  key: string | null;
  /** Id da linha no banco; null enquanto um item da lista não foi marcado. */
  id: number | null;
  category: AmenityCategory;
  name: string;
  status: AmenityStatus;
  note: string;
};

/** O que vale mostrar: o que foi marcado, o que tem observação e o que o usuário acrescentou. */
export const isInformed = (a: Amenity) => a.status !== "unknown" || a.note !== "" || a.key === null;

export type SheetContent = {
  propertyName: string;
  checkinTime: string;
  checkoutTime: string;
  info: SheetInfo;
  amenities: Amenity[];
  photoCaptions: string[];
};

/** A ficha inteira em texto, inclusive senhas e códigos. Preços e reservas não entram. */
export function sheetText(c: SheetContent): string {
  const { info } = c;
  const out: string[] = [
    `Ficha do imóvel: ${c.propertyName}`,
    "Responda só com o que está aqui. O que não aparece não foi informado: não presuma.",
  ];
  const section = (title: string, lines: string[]) => {
    if (lines.length > 0) out.push("", `## ${title}`, ...lines);
  };
  const pair = (field: keyof SheetInfo) => {
    const v = info[field];
    return v === null || v === "" ? [] : [`${LABELS[field]}: ${typeof v === "number" ? formatCount(v) : v}`];
  };

  section("Básico", [
    ...pair("propertyType"),
    ...pair("address"),
    `Check-in a partir de ${c.checkinTime}, check-out até ${c.checkoutTime}`,
    ...(Object.keys(COUNT_FIELDS) as CountField[]).flatMap(pair),
    ...pair("bedsDetail"),
  ]);

  const line = (a: Amenity) => `- ${a.name}${a.note ? `: ${a.note}` : ""}`;
  const byCategory = (status: AmenityStatus) =>
    AMENITY_CATEGORIES.flatMap((cat) => {
      const items = c.amenities.filter((a) => a.category === cat.key && a.status === status && isInformed(a));
      return items.length > 0 ? [`${cat.label}:`, ...items.map(line)] : [];
    });
  section("Comodidades que o imóvel tem", byCategory("yes"));
  section("O imóvel não tem", byCategory("no"));
  // Observação sem marcação (ex.: "confirmar com o caseiro") não pode virar nem "tem" nem "não tem".
  section("Não confirmado", byCategory("unknown"));

  for (const field of Object.keys(DESCRIPTION_FIELDS) as DescriptionField[]) {
    section(DESCRIPTION_FIELDS[field], info[field] ? [info[field]] : []);
  }
  section("Acessos", (Object.keys(ACCESS_FIELDS) as AccessField[]).flatMap(pair));
  section("Fotos (legendas)", c.photoCaptions.filter(Boolean).map((t) => `- ${t}`));
  return out.join("\n");
}
