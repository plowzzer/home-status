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

export function formatCurrency(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Sem centavos, para caber numa célula do calendário. */
export function formatCurrencyShort(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
