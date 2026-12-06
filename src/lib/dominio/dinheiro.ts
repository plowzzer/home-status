/** Dinheiro vive em centavos inteiros; estas funções só convertem de e para o texto da tela. */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$/g, "").replace(/\s/g, "");
  if (!t || /[^0-9.,]/.test(t)) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [reais, centavos = ""] = t.split(".");
  return Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Sem centavos, para caber numa célula do calendário. */
export function formatarReaisCurto(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
