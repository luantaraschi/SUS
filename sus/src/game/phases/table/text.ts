/** "Bia", "Bia e Caio", "Bia, Caio e mais 3". Keeps lines short at big tables. */
export function listNames(names: string[], max = 2): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= max) return `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
  return `${names.slice(0, max).join(", ")} e mais ${names.length - max}`;
}

/** Display size that lets one word fill the paper and still holds 140 letters. */
export function answerSize(length: number): string {
  if (length <= 12) return "text-6xl sm:text-8xl short:text-5xl leading-none";
  if (length <= 32) return "text-4xl sm:text-6xl short:text-3xl leading-none";
  if (length <= 80) return "text-3xl sm:text-5xl short:text-2xl leading-none";
  return "text-2xl sm:text-4xl short:text-xl leading-none";
}
