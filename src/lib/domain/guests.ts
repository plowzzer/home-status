import { formatDateBr, type DateString } from "./dates";
import { maskDocument } from "./masks";

// Lista de hóspedes de uma Reserva (GLOSSARY.md). Módulo puro: não conhece banco nem tela.

export type Person = { name: string; document: string; birthDate: string };

/** Idade completa na data `on`. null sem data de nascimento. */
export function ageAt(birthDate: string, on: DateString): number | null {
  if (!birthDate) return null;
  const years = Number(on.slice(0, 4)) - Number(birthDate.slice(0, 4));
  const age = on.slice(5) < birthDate.slice(5) ? years - 1 : years;
  return age >= 0 ? age : null;
}

/** Quantas pessoas a lista tem: o Cliente (se houver e for se hospedar) mais os Acompanhantes. */
export function headcount(d: { hasCustomer: boolean; customerNotStaying: boolean; companions: number }): number {
  return (d.hasCustomer && !d.customerNotStaying ? 1 : 0) + d.companions;
}

/** "Maria Souza, documento 123, nascimento 01/02/1990 (36 anos)". A idade é a do dia da entrada. */
export function personLine(p: Person, checkIn: DateString): string {
  const parts = [p.name];
  if (p.document) parts.push(`documento ${maskDocument(p.document)}`);
  if (p.birthDate) {
    const age = ageAt(p.birthDate, checkIn);
    parts.push(`nascimento ${formatDateBr(p.birthDate)}${age === null ? "" : ` (${age} ${age === 1 ? "ano" : "anos"})`}`);
  }
  return parts.join(", ");
}

export function numberedPeople(people: Person[], checkIn: DateString): string {
  return people.map((p, i) => `${i + 1}. ${personLine(p, checkIn)}`).join("\n");
}

export function carLine(plate: string, model: string): string {
  return [model, plate && `placa ${plate}`].filter(Boolean).join(", ");
}

/** O texto do botão "Copiar lista", para colar na mensagem à portaria. */
export function guestListText(d: {
  propertyName: string;
  checkIn: DateString;
  checkOut: DateString;
  checkinTime: string;
  checkoutTime: string;
  people: Person[];
  carPlate: string;
  carModel: string;
}): string {
  const car = carLine(d.carPlate, d.carModel);
  return [
    `Lista de hóspedes: ${d.propertyName}`,
    `Entrada: ${formatDateBr(d.checkIn)} às ${d.checkinTime}`,
    `Saída: ${formatDateBr(d.checkOut)} às ${d.checkoutTime}`,
    "",
    numberedPeople(d.people, d.checkIn),
    ...(car ? ["", `Carro: ${car}`] : []),
  ].join("\n");
}

/** Link do WhatsApp a partir do telefone digitado. Sem DDI, assume Brasil. null se não parecer um telefone. */
export function whatsappLink(phone: string): string | null {
  const international = phone.trim().startsWith("+");
  const digits = international ? phone.replace(/\D/g, "") : phone.replace(/\D/g, "").replace(/^0/, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return `https://wa.me/${international || digits.length > 11 ? digits : `55${digits}`}`;
}
