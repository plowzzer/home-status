/** Dinheiro vive em centavos inteiros; estas funções só convertem de e para o texto da tela. */
export function parseCurrency(text: string): number | null {
  let t = text.replace(/R\$/g, "").replace(/\s/g, "");
  if (!t || /[^0-9.,]/.test(t)) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [currency, cents = ""] = t.split(".");
  return Number(currency) * 100 + Number(cents.padEnd(2, "0"));
}

/** Preço máximo de uma noite: R$ 1.000.000,00. Evita valores absurdos (ou fora do inteiro seguro) no banco. */
export const MAX_NIGHT_PRICE_CENTS = 100_000_000;

/** O valor como se digita num campo de formulário: "1234,56", sem "R$" nem separador de milhar. */
export function centsToField(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function formatCurrency(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Sem centavos, para caber numa célula do calendário; com centavos só quando o valor não é redondo (R$ 220,50 não vira R$ 221). */
export function formatCurrencyShort(cents: number): string {
  if (cents % 100 !== 0) return formatCurrency(cents);
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
