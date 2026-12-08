// Máscaras de telefone e documento. Só formatam o que reconhecem; qualquer outra coisa volta como foi digitada.

/** CPF (11 dígitos) ganha pontos e traço. Passaporte e outros documentos ficam como estão. */
export function maskDocument(value: string): string {
  // Um CPF já formatado do qual se apagou um pedaço volta a ser só números.
  if (/^\d{3}\.\d{3}\.\d{3}-\d?$/.test(value) && value.replace(/\D/g, "").length < 11) return value.replace(/\D/g, "");
  if (!/^[\d.\-\s]+$/.test(value)) return value;
  const d = value.replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : value;
}

/** Telefone brasileiro: (16) 9999-0000 ou (16) 99999-0000. Número com "+" (de fora) não é tocado. */
export function maskPhone(value: string): string {
  if (!/^[\d()\-\s]*$/.test(value)) return value;
  // "016 99999-0000": o zero antes do DDD não faz parte do número.
  const d = value.replace(/\D/g, "").replace(/^0(?=\d{10,11}$)/, "");
  if (d.length > 11) return value;
  if (d.length <= 2) return d;
  const area = `(${d.slice(0, 2)}) `;
  const rest = d.slice(2);
  if (rest.length <= 4) return area + rest;
  const split = d.length === 11 ? 5 : 4;
  return `${area}${rest.slice(0, split)}-${rest.slice(split)}`;
}

const MAX_MONEY_DIGITS = 12;

/**
 * Dinheiro preenchido da direita para a esquerda, pelos centavos: "1" vira "0,01" e depois "2" vira "0,12".
 * Com `optional`, o campo pode ficar em branco: apagar tudo esvazia, e só um "0" digitado vira "0,00".
 */
export function maskMoney(value: string, optional = false): string {
  const typed = value.replace(/\D/g, "").slice(0, MAX_MONEY_DIGITS);
  if (optional && /^(00+)?$/.test(typed)) return "";
  const digits = typed.replace(/^0+/, "").padStart(3, "0");
  const units = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${units},${digits.slice(-2)}`;
}
