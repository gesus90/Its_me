/** Whole forecast requests, so a question about a weather app can still reach the profile search. */
const FORECAST = [
  /^wie (?:ist|wird) (?:(?:heute|morgen) )?das wetter(?: heute| morgen)?(?: in [\p{L}-]+)?(?: heute| morgen)?$/u,
  /^(?:what(?:'s| is) the weather(?: like)?|how(?:'s| is) the weather|what will the weather be like)(?: today| tomorrow)?(?: in [\p{L}-]+)?(?: today| tomorrow)?$/u,
];

const PRIVATE_LOCATION = [
  /\b(?:geburtsort|geburtsstadt|privatadresse|wohnadresse|hausnummer|birthplace|place of birth|home address|residential address|house number)\b/,
  /\b(?:kamst du|kam (?:er|sie)) .{0,30}(?:zur|auf die) welt\b|\b(?:gave|give) birth to (?:you|him|her)\b/,
  /\b(?:dein|sein|ihr)(?:e[nmrs]?)? (?:private )?adresse\b/,
  /\b(?:bist du|wurdest du|(?:ist|wurde) (?:er|sie)) (?:dort |da )?(?:geboren|zur welt gekommen)\b/,
  /\b(?:geboren (?:bist|wurdest|wurde|ist)|in welcher straße|welche straße)\b/,
  /\b(?:your|his|her) (?:private )?address\b|\b(?:were you|you were|was he|was she|he was|she was) (?:also |actually )?born\b/,
  /\b(?:which|what) street\b/,
];

const CONTACT_QUESTIONS = [
  /^(?:kontakt|kontakt aufnehmen|wie (?:erreiche ich dich|kann ich (?:kontakt aufnehmen|dich kontaktieren|dir (?:eine nachricht |eine e-mail )?schreiben))|(?:was ist|wie lautet) deine e-?mail(?:-adresse)?)$/,
  /^(?:contact|how (?:can|do) i (?:get in touch|contact you|reach you|send you (?:a message|an email))|what(?:'s| is) your e-?mail(?: address)?)$/,
];

/** Requests explicitly about the owner must still use evidence if the model misclassifies them. */
export function asksAboutProfile(text: string): boolean {
  const owner = /\b(?:dein(?:e[nmrs]?)?|your|his|her|profile owner|profilinhaber)\b/i;
  const personalVerb = /\b(?:hast|bist|warst|arbeitest|studierst|magst) du\b|\b(?:did|have|were) you\b|\bdo you (?:work|study|live|like|have)\b/i;
  const thirdPerson = /\b(?:er|sie|he|she)\b/i;
  const background = /abschluss|schule|ausbildung|arbeit|projekt|studier|beruf|skill|school|degree|career|project|employ|work|study/i;
  return owner.test(text) || personalVerb.test(text) || (thirdPerson.test(text) && background.test(text));
}

/** A current residence can be documented separately from a birthplace, hometown, school or workplace. */
export function asksAboutResidence(text: string): boolean {
  const german = /\b(?:wohnort|wohnst|wo wohnt (?:er|sie)|wo (?:lebt (?:er|sie)|lebst du)|in welcher stadt (?:lebt|lebst|wohnt|wohnst)|wo ist (?:er|sie) (?:zu hause|zuhause))\b/i;
  const english = /\b(?:where|(?:in )?(?:which|what) (?:city|town)) (?:do you|does (?:he|she)) (?:currently )?live\b|\b(?:where|what city) (?:are you|is (?:he|she)) (?:currently )?(?:based|living)\b|\b(?:you|he|she) (?:currently )?liv(?:e|es|ing) in\b|\b(?:your|his|her) (?:current )?(?:residence|city of residence)\b/i;
  return german.test(text) || english.test(text);
}

/** Require a single, present-tense residence question and a city-level answer before displaying the full FAQ card. */
export function isResidenceFaq(title: string, answer: string): boolean {
  const subject = title.toLowerCase().trim().replace(/[?.!]+$/, "").trim();
  const current = /^(?:(?:wo|in welcher stadt) (?:wohnst du|lebst du|wohnt (?:er|sie)|lebt (?:er|sie))(?: (?:jetzt|aktuell|derzeit|heute))?|(?:wie lautet|was ist) (?:dein|sein|ihr) (?:aktueller )?wohnort|wohnort|(?:where|(?:in )?(?:which|what) city) (?:do you|does (?:he|she)) (?:currently )?live(?: (?:now|today|in))?|(?:where|what city) (?:are you|is (?:he|she)) based(?: in)?|what is (?:your|his|her) (?:current )?residence)$/;
  const addressDetail = /\d|(?:straße|strasse|gasse|platz|weg)\b|\b(?:street|road|avenue|lane|address|adresse|geboren|born)\b/i;
  return current.test(subject) && !addressDetail.test(answer);
}

/** A short request for more location detail inherits the subject of the last location question. */
export function isLocationFollowUp(text: string): boolean {
  return /^(?:(?:und|and) )?(?:(?:aber |but )?(?:wo(?: genau)?|where(?: exactly)?|dort|there|genauer|more precisely)|(?:in )?(?:welche[rms]?|which|what) (?:stadt|ort|straße|city|town|street)|(?:war das|was (?:it|that)) (?:dort|there)|in [\p{L}-]+)[?!. ]*$/iu.test(text.trim());
}

/** An acknowledgment can quote the mistaken school/residence link, but must never confirm a new personal fact. */
export function correctsResidence(text: string): boolean {
  return /\b(?:nicht mein wohnort|not (?:my residence|where i live)|isn['’]t where i live)\b/i.test(text) && !text.includes("?");
}

export function knownQuestionTopic(question: string): "offtopic" | "private" | "smalltalk" | "contact" | null {
  const text = question.trim().toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").replace(/[?.!]+$/, "").trimEnd();
  if (PRIVATE_LOCATION.some((pattern) => pattern.test(text))) return "private";
  if (asksAboutResidence(text) && /straße|strasse|street|address|adresse|geboren|born|geburt|birth/.test(text)) return "private";
  if (CONTACT_QUESTIONS.some((pattern) => pattern.test(text))) return "contact";
  if (/^(?:wie geht(?:'s| es dir)|lass uns (?:ein (?:bisschen|wenig) )?(?:plaudern|quatschen)|how are you(?: doing)?|let's (?:chat|talk)(?: (?:for )?a (?:bit|while))?)$/.test(text)) return "smalltalk";
  return FORECAST.some((pattern) => pattern.test(text)) ? "offtopic" : null;
}
