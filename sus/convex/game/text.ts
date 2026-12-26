/** Pure text rules: cleaning input, comparing guesses, spotting leaked words. */

const ARTICLES = new Set(["o", "a", "os", "as", "um", "uma", "uns", "umas"]);
const FUZZY_MIN_LENGTH = 6;

/** Leaves no ink on the screen: joiners, direction marks, fillers, the empty braille cell. */
const INVISIBLE = "[\\p{Default_Ignorable_Code_Point}\\p{Cf}\\u2800]";
const PICTURE = "[\\p{Extended_Pictographic}\\u{1f9b0}-\\u{1f9b3}]";
/** The two invisible characters that hold a composed emoji together. */
const EMOJI_GLUE =
  `(?<=${PICTURE}\\p{Emoji_Modifier}?\\ufe0f?)\\u200d(?=${PICTURE})|(?<=\\p{Emoji})\\ufe0f`;

const invisible = new RegExp(INVISIBLE, "gu");
const invisibleOrGlue = new RegExp(`(${EMOJI_GLUE})|${INVISIBLE}`, "gu");

/** Drops control and invisible characters, collapses spaces, limits by code point. */
export function cleanText(value: string, maxLength: number): string {
  const flat = value.replace(/\p{Cc}/gu, " ").replace(invisibleOrGlue, "$1");
  return Array.from(flat.replace(/\s+/g, " ").trim()).slice(0, maxLength).join("").trim();
}

export function normalizeText(value: string): string {
  return value
    .replace(invisible, "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Cyrillic and Greek letters drawn exactly like the Latin one below them.
const TWINS = "АВСЕНІЈКМОРЅТХУасеіјорѕхуһԁΑΒΕΖΗΙΚΜΝΟΡΤΥΧοανı";
const LATIN = "ABCEHIJKMOPSTXYaceijopsxyhdABEZHIKMNOPTYXoavi";

/** Equal for two names the table could not tell apart. */
export function nameKey(name: string): string {
  const latin = Array.from(name.replace(invisible, ""), (letter) => {
    const index = TWINS.indexOf(letter);
    return index < 0 ? letter : LATIN[index];
  }).join("");
  // Names made only of symbols or emoji normalize to nothing.
  return normalizeText(latin) || latin;
}

function tokensOf(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(" ") : [];
}

function withoutArticle(tokens: string[]): string[] {
  return tokens.length > 1 && ARTICLES.has(tokens[0]!) ? tokens.slice(1) : tokens;
}

/**
 * Portuguese plurals are ambiguous without a dictionary ("flores" drops "es",
 * "árvores" drops "s"), so every plausible singular is kept and compared.
 */
function singulars(token: string): string[] {
  const forms = [token];
  if (token.length < 4 || !token.endsWith("s")) return forms;
  forms.push(token.slice(0, -1));
  if (/(r|z|s)es$/.test(token)) forms.push(token.slice(0, -2));
  if (/(oes|aes)$/.test(token)) forms.push(`${token.slice(0, -3)}ao`);
  if (/ns$/.test(token)) forms.push(`${token.slice(0, -2)}m`);
  if (/[aeou]is$/.test(token)) forms.push(`${token.slice(0, -2)}l`);
  if (/eis$/.test(token)) forms.push(`${token.slice(0, -3)}il`);
  if (/is$/.test(token)) forms.push(`${token.slice(0, -2)}il`);
  return forms;
}

const MAX_FORMS = 64;

/** Every spelling the phrase can take once plurals are undone, without spaces. */
function phraseForms(value: string): Set<string> {
  const tokens = withoutArticle(tokensOf(value));
  let forms = [""];
  tokens.forEach((token, position) => {
    // Beyond a handful of words the combinations explode and add nothing.
    const options = position < 4 && forms.length < MAX_FORMS ? singulars(token) : [token];
    forms = forms.flatMap((prefix) => options.map((option) => prefix + option));
  });
  return new Set(forms.filter(Boolean));
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  return endA - start <= 1 && endB - start <= 1;
}

const digitsOf = (value: string) => value.replace(/\D/g, "");

export function isSameWord(guess: string, target: string): boolean {
  const guessForms = phraseForms(guess);
  const targetForms = phraseForms(target);
  for (const wanted of targetForms) {
    for (const tried of guessForms) {
      if (tried === wanted) return true;
      if (
        wanted.length >= FUZZY_MIN_LENGTH &&
        withinOneEdit(tried, wanted) &&
        // "Toy Story 2" is not a typo of "Toy Story 3".
        digitsOf(tried) === digitsOf(wanted)
      ) {
        return true;
      }
    }
  }
  return false;
}

/** True when guessing one could count as the other: no use as two different words. */
export function areAlike(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b) || isSameWord(a, b) || isSameWord(b, a);
}

export function matchesSecret(guess: string, word: string, aliases: readonly string[]): boolean {
  return [word, ...aliases].some((target) => isSameWord(guess, target));
}

/** Long enough that finding it inside another word is no coincidence. */
const EMBEDDED_MIN_LENGTH = 5;

/** True when a clue gives the word away. */
export function clueLeaksWord(clue: string, word: string, aliases: readonly string[]): boolean {
  const clueTokens = tokensOf(clue);
  const clueCompact = clueTokens.join("");
  return [word, ...aliases].some((target) => {
    const targetTokens = withoutArticle(tokensOf(target));
    if (targetTokens.length === 0) return false;
    const compact = targetTokens.join("");
    if (compact.length >= EMBEDDED_MIN_LENGTH && clueCompact.includes(compact)) return true;
    for (let start = 0; start + targetTokens.length <= clueTokens.length; start += 1) {
      const hit = targetTokens.every((token, offset) => {
        const wanted = new Set(singulars(token));
        return singulars(clueTokens[start + offset]!).some((form) => wanted.has(form));
      });
      if (hit) return true;
    }
    return false;
  });
}
