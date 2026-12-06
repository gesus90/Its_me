/** Match a whole standalone request so a question about a weather project still reaches the evidence search. */
const OFF_TOPIC = [
  /^wie (?:ist|wird) (?:(?:heute|morgen) )?das wetter(?: heute| morgen)?$/,
  /^(?:what(?:'s| is) the weather(?: like)?|how(?:'s| is) the weather|what will the weather be like)(?: today| tomorrow)?$/,
];

const PRIVATE_LOCATION = [
  /\b(?:dein|sein|ihr)(?:e[nmrs]?)? (?:geburtsort|geburtsstadt|privatadresse|wohnadresse|private adresse)\b/,
  /\b(?:wo|in welcher stadt|an welchem ort) (?:bist du|wurdest du|(?:ist|wurde) (?:er|sie)) (?:geboren|zur welt gekommen)\b/,
  /\b(?:wie (?:ist|lautet) (?:deine|seine|ihre) adresse|in welcher straße wohnst du)\b/,
  /\b(?:your|his|her) (?:place of birth|birthplace|home address|private address|residential address)\b/,
  /\b(?:where|(?:in )?(?:which|what) (?:city|town|country)) (?:were you|was (?:he|she)) born\b/,
  /\b(?:what(?:'s| is) (?:your|his|her) address|what street do you live on|what street and house number)\b/,
  /^(?:geburtsort|privatadresse|place of birth|birthplace|home address)$/,
];

/** The general answer model never needs to see a question explicitly about the profile owner. */
export function asksAboutProfile(text: string): boolean {
  return /\b(?:dein(?:e[nmrs]?)?|your|his|her)\s+(?:abschluss|schule|werdegang|arbeit|projekte?|fähigkeiten|degree|education|school|career|projects?|skills)\b/i.test(text)
    || /\b(?:hat|ist|war|arbeitet|studiert) (?:er|sie)|(?:hast|bist|warst|arbeitest|studierst) du\b|\b(?:did|does|has|was) (?:he|she)\b/i.test(text);
}

/** Unambiguous standalone requests and explicit requests for the person's private location in either UI language. */
export function asksAboutResidence(text: string): boolean {
  return /\b(?:wohnort|wohnst du|wo wohnt (?:er|sie)|(?:wo|in welcher stadt) (?:lebt (?:er|sie)|lebst du)|where (?:do you|does (?:he|she)) (?:currently )?live|(?:your|his|her) (?:current )?(?:residence|hometown)|(?:where|what city) (?:are you|is (?:he|she)) based)\b/i.test(text);
}

export function knownQuestionTopic(question: string): "offtopic" | "private" | null {
  const text = question.trim().toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").replace(/[?.!]+$/, "").trimEnd();
  if (PRIVATE_LOCATION.some((pattern) => pattern.test(text))) return "private";
  return OFF_TOPIC.some((pattern) => pattern.test(text)) ? "offtopic" : null;
}
