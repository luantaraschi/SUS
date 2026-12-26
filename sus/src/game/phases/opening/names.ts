/** "Bia", "Bia e Caio", "Bia, Caio e mais 3". */
export function joinNames(names: string[], shown = 2): string {
  if (names.length <= shown) return names.join(" e ");
  return `${names.slice(0, shown).join(", ")} e mais ${names.length - shown}`;
}
