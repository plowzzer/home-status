/** Minúsculas e sem acentos: "José" e "jose" são o mesmo nome na busca. */
export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Todas as palavras da busca precisam aparecer no nome, em qualquer ordem. Busca vazia combina com tudo. */
export function matchesName(name: string, search: string): boolean {
  const words = stripAccents(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const target = stripAccents(name);
  return words.every((p) => target.includes(p));
}
