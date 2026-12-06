/** Match a whole standalone request so a question about a weather project still reaches the evidence search. */
const OFF_TOPIC = [
  /^wie (?:ist|wird) (?:(?:heute|morgen) )?das wetter(?: heute| morgen)?$/,
  /^(?:what(?:'s| is) the weather(?: like)?|how(?:'s| is) the weather|what will the weather be like)(?: today| tomorrow)?$/,
  /^(?:erzähl(?:e)? (?:mir )?einen witz|tell (?:me )?a joke)$/,
];

const PRIVATE_LOCATION = [
  /\b(?:dein|sein|ihr)(?:e[nmrs]?)? (?:geburtsort|geburtsstadt|privatadresse|wohnadresse|private adresse)\b/,
  /\b(?:wo|in welcher stadt|an welchem ort) (?:bist du|wurdest du|(?:ist|wurde) (?:er|sie)) (?:geboren|zur welt gekommen)\b/,
  /\b(?:wie (?:ist|lautet) (?:deine|seine|ihre) adresse|in welcher straße wohnst du)$/,
  /\b(?:your|his|her) (?:place of birth|birthplace|home address|private address|residential address)\b/,
  /\b(?:where|(?:in )?(?:which|what) (?:city|town|country)) (?:were you|was (?:he|she)) born\b/,
  /\b(?:what(?:'s| is) (?:your|his|her) address|what street do you live on)$/,
  /^(?:geburtsort|privatadresse|place of birth|birthplace|home address)$/,
];

/** Unambiguous standalone requests and explicit requests for the person's private location in either UI language. */
export function knownQuestionTopic(question: string): "offtopic" | "private" | null {
  const text = question.trim().toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").replace(/[?.!]+$/, "").trimEnd();
  if (PRIVATE_LOCATION.some((pattern) => pattern.test(text))) return "private";
  return OFF_TOPIC.some((pattern) => pattern.test(text)) ? "offtopic" : null;
}
