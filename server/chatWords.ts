/**
 * Frequent words of short questions and answers in both languages that carry no fact of their own, such as pronouns,
 * auxiliary and modal verbs, negations and adverbs of time. All other words with at least four letters count as content
 * words.
 */
const FILLER = new Set(
  (
    "aber also auch bevor bis dann dabei damit danach dass davon dein deine deinen deinem deiner derzeit diese dieser dieses dort durch eine einem einen einer etwa gerade gemacht habe haben hast hatte hatten heute hier immer jetzt kann kannst kein keine keinen konnte machen mache mein meine meinem meinen meiner mich mir nach nicht noch oder schon sehr seit sind sowie über unter viel vorher waren wird wurde wurden zwar zuvor arbeite arbeitet arbeiten tätig " +
    "about after also been before being both currently does done during each from have having here into just made make more most much never none only over since some such than that their them then there these they this those through very were what when where which while will with would your yours work works worked working yes"
  ).split(" "),
);

/** Content words of a text: words with at least four letters that are not {@link FILLER}, in lower case. */
export function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}[\p{L}\p{N}]*/gu) ?? []).filter((word) => word.length >= 4 && !FILLER.has(word));
}

/**
 * Whether a word occurs in a text in lower case: its first five letters (all of a shorter word) appear in it, so that
 * inflected forms and parts of compounds count, such as "Projekte" in "Projektleitung" or "remotely" in "remote".
 */
export function occursIn(word: string, text: string): boolean {
  return text.includes(word.slice(0, 5));
}
