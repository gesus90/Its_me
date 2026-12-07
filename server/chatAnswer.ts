import type { AnswerModelConfig, ChatConfig, ChatLanguage } from "./chatConfig";
import { findEvidence, type Evidence, type EvidenceFailure, type SourceCard } from "./chatEvidence";
import { completeChat, type ModelFailure, type ModelMessage } from "./chatModel";
import { refersBack, relevantHistory, routeMessage, type ChatTurn, type DirectKind } from "./chatRouting";
import { asksAboutProfile, asksAboutResidence, correctsResidence, isLocationFollowUp, isResidenceFaq, knownQuestionTopic } from "./chatTopics";
import { contentWords, occursIn } from "./chatWords";

/**
 * Reply of the chat API in the HTTP contract (docs/Configuration.md, section 14.3). Answers about the profile carry
 * source cards; citation markers `[n]` refer to the card at position `n`.
 * - `answer` with `origin: "faq"`: the approved answer text of an unambiguous FAQ entry, unchanged
 * - `answer` with `origin: "model"`: the local answer model formulated it from the evidence, and it passed the checks
 * - `sources`: matching evidence without an answer in words, because no answer model is configured (`kein-modell`) or
 *   its result could not be verified (`nicht-belegt`)
 * - `no-source`: no matching, still approved evidence, or the model found none in the evidence
 * - `general`: a short model answer without access to profile evidence
 * - `direct`: a social message, acknowledgment, contact question or lack of live data gets a fixed reply by kind
 */
export type ChatReply =
  | { status: "answer"; origin: "faq" | "model"; language: ChatLanguage; paragraphs: string[]; sources: SourceCard[] }
  | { status: "general"; language: ChatLanguage; paragraphs: string[] }
  | { status: "direct"; kind: DirectKind; language: ChatLanguage }
  | { status: "sources"; reason: "kein-modell" | "nicht-belegt"; language: ChatLanguage; sources: SourceCard[] }
  | { status: "no-source"; language: ChatLanguage };

/** Controlled failures: invalid source files, search or answer model not available. */
export type ChatFailure = EvidenceFailure | "modell-nicht-verfuegbar";

/** Result for the HTTP layer: a reply, or a failure with a log line that names no question and no text. */
export type ChatOutcome = { ok: true; reply: ChatReply } | { ok: false; reason: ChatFailure; detail: ModelFailure | null; message: string };

/** Minimum lead of the best FAQ hit over the next hit for an answer directly from the FAQ entry. */
export const FAQ_MARGIN = 0.1;
/** At most this many source cards accompany an answer without words. */
export const SOURCES_ONLY_LIMIT = 3;
/** Upper limits of a usable model answer. */
export const MAX_ANSWER_LENGTH = 800;
export const MAX_PARAGRAPHS = 3;
/** The fixed reply the model gives when the evidence does not answer the question. */
export const NO_EVIDENCE = "NO_EVIDENCE";

const LANGUAGE_NAMES: Record<ChatLanguage, string> = { de: "German", en: "English" };

/**
 * Instructions for the answer model. They follow the findings of the model trials: the answer language comes from the
 * site, every statement cites its evidence, and outside the evidence there is a fixed refusal instead of an answer.
 * There is a worked example per answer language: with an English example only, a small model answered German questions
 * with the field names and values of the evidence ("Zeitraum: 2013-06") instead of a sentence, and such an answer in
 * the history then also hid what a follow-up referred to.
 */
const PROFILE_RULES = "You speak as the person in the numbered records. Answer the visitor in the requested language, in one complete first-person sentence. Use only evidence that directly answers the question. Cite it at the end of the sentence. Otherwise reply NO_EVIDENCE.";

/** An example question as well as an answer keeps smaller models from responding with a bare citation. */
export const PROFILE_EXAMPLE: Record<ChatLanguage, { evidence: string; question: string; reply: string }> = {
  de: { evidence: "Ausbildung bei der Beispielwerkstatt, August 2015 bis Juli 2018", question: "Wann war die Ausbildung abgeschlossen?", reply: "Meine Ausbildung habe ich im Juli 2018 abgeschlossen [1]." },
  en: { evidence: "Training at Example Workshop, August 2015 to July 2018", question: "When did you finish training?", reply: "I finished my training in July 2018 [1]." },
};

export function profilePrompt(language: ChatLanguage): string {
  const { evidence, question, reply } = PROFILE_EXAMPLE[language];
  return `${PROFILE_RULES}\nExample evidence: [1] ${evidence}\nExample question: ${question}\nExample answer: ${reply}`;
}

/**
 * The user message: numbered evidence, the question and the answer language. For a follow-up the model left as written,
 * `previous` names the question asked before it, so that the model can read the question in its conversation; the line
 * says that it is neither evidence nor a question to answer.
 */
export function userPrompt(evidence: Evidence[], question: string, language: ChatLanguage, previous: string | null = null): string {
  const entries = evidence.map((item, index) => `[${index + 1}] (${item.entry.type})\n${item.entry.text}`).join("\n\n");
  const context = previous === null ? "" : `Earlier question of the same conversation (only to understand what the question refers to, not evidence and not to be answered): ${previous}\n\n`;
  return `Evidence:\n\n${entries}\n\n${context}Question: ${question}\n\nAnswer language: ${LANGUAGE_NAMES[language]}`;
}


/**
 * Answers a message. Statements about the person come from the approved evidence only.
 * 1. Public wording rules handle common standalone off-topic requests and protect private locations. For other wording
 *    the model uses the earlier exchanges (`history`) to distinguish social or off-topic messages, private locations
 *    and requests for evidence. Unclear decisions lead to search. A follow-up uses the standalone question the model
 *    wrote. General questions use a separate prompt without profile evidence. Without an answer model the remaining messages are searched as written.
 *    A message the model left as written after an earlier exchange may still continue it: if the search finds nothing
 *    for it alone, it is repeated together with the question before it, and the answer model is told that question.
 * 2. Without matching, still approved evidence there is no answer (`no-source`).
 * 3. An FAQ entry that is clearly the best hit is answered with its approved answer text, if the question is in the
 *    language of the sources or no answer model is configured.
 * 4. Without an answer model the evidence comes back as source cards only.
 * 5. Otherwise the model formulates the answer; a result that fails `checkModelAnswer` is never shown, only the source
 *    cards of the evidence.
 * The time limit of the answer model covers the routing decision and the answer of one message together.
 */
export async function answerQuestion(config: ChatConfig, question: string, language: ChatLanguage, history: ChatTurn[] = []): Promise<ChatOutcome> {
  const started = Date.now();
  const topic = knownQuestionTopic(question);
  const last = history.at(-1);
  const locationContext = last !== undefined && isLocationFollowUp(question) ? last.question : "";
  if (topic === "private" || knownQuestionTopic(locationContext) === "private") return { ok: true, reply: { status: "no-source", language } };
  if (topic === "offtopic" || topic === "contact") return { ok: true, reply: { status: "direct", kind: topic, language } };
  if (topic === "smalltalk" && config.model !== null) return answerGeneral(config.model, question, language, started);
  const residence = asksAboutResidence(question) || asksAboutResidence(locationContext);
  if (last !== undefined && correctsResidence(question)) {
    return { ok: true, reply: { status: "direct", kind: "correction", language } };
  }
  let query = residence && locationContext ? locationContext : question;
  // The question before this one, while the message may still depend on it: the model decided to search and wrote no
  // standalone question that counts.
  let previous: string | null = null;
  // Mixed requests still need routing because the second part can ask implicitly for private details.
  const mixedResidence = residence && /[,;]|\b(?:und|and|auch|also)\b/i.test(question);
  if (config.model !== null && (!residence || mixedResidence)) {
    const routed = await routeMessage(config.model, question, history);
    if (!routed.ok) return { ok: false, reason: "modell-nicht-verfuegbar", detail: routed.reason, message: routed.message };
    const route = routed.route;
    if (route.kind === "private") return { ok: true, reply: { status: "no-source", language } };
    if (route.kind !== "direct") query = route.query;
    if (knownQuestionTopic(query) === "private") return { ok: true, reply: { status: "no-source", language } };
    const context = relevantHistory(history, question)[0];
    const profileFollowUp = context !== undefined && refersBack(question) && (asksAboutProfile(context.question) || asksAboutResidence(context.question));
    const personal = residence || asksAboutProfile(question) || asksAboutProfile(query) || asksAboutResidence(query) || profileFollowUp;
    if (route.kind === "direct" && route.reply !== "smalltalk" && !personal) {
      return { ok: true, reply: { status: "direct", kind: route.reply, language } };
    }
    const general = route.kind === "general" || (route.kind === "direct" && route.reply === "smalltalk");
    if (general && !personal) {
      return answerGeneral(config.model, query, language, started, context);
    }
    if (query === question) previous = context?.question ?? null;
  }
  const residenceSearch = residence || asksAboutResidence(query);
  let found = await findEvidence(config, query);
  // A short follow-up such as "And after that?" finds nothing on its own; together with the question before it, it can.
  if (found.ok && found.evidence.length === 0 && previous !== null && !residenceSearch) found = await findEvidence(config, `${previous} ${question}`);
  if (!found.ok) return { ok: false, reason: found.reason, detail: null, message: found.message };
  const endDate = asksWhenFinished(query);
  const requested = `${question} ${query}`;
  const asksPay = PAY.test(requested);
  const expectsPay = PAY_GOAL.test(requested);
  const evidence = found.evidence.filter(({ card, faqAnswer, entry }) => {
    if (knownQuestionTopic(card.title) === "private") return false;
    if (asksPay && (!PAY.test(entry.text) || (expectsPay && !PAY_GOAL.test(entry.text)))) return false;
    if (endDate && card.period?.to === null) return false;
    if (!residenceSearch) return true;
    // A card shows the whole record. Only offer a city-level residence FAQ, never a numbered address.
    return faqAnswer !== null && isResidenceFaq(card.title, faqAnswer);
  });
  if (evidence.length === 0) return { ok: true, reply: { status: "no-source", language } };

  const [best, next] = evidence;
  const unambiguous = best.score >= config.faqScore && (next === undefined || best.score - next.score >= FAQ_MARGIN);
  // Similarity alone cannot distinguish "where" from "when", or employment from residence.
  // Paraphrases go through the evidence-checked answer path.
  const normalizeQuestion = (value: string) => value.toLowerCase().trim().replace(/[?!.]+$/, "").trim();
  const faq = unambiguous && normalizeQuestion(query) === normalizeQuestion(best.card.title) ? best.faqAnswer : null;
  if (faq !== null && (language === config.sourceLanguage || config.model === null)) {
    return { ok: true, reply: { status: "answer", origin: "faq", language, paragraphs: [`${faq} [1]`], sources: [best.card] } };
  }
  // If the model cannot vouch for a hit, similarity by itself is insufficient to display its personal details.
  function sourcesOnly(reason: "kein-modell" | "nicht-belegt"): ChatOutcome {
    const words = contentWords(query);
    const relevant = evidence.filter(({ card }) => {
      if (card.type === "faq") return normalizeQuestion(query) === normalizeQuestion(card.title);
      return words.some((word) => occursIn(word, card.title.toLowerCase()))
        || (endDate && card.period !== null && words.some((word) => occursIn(word, card.excerpt.toLowerCase())));
    });
    const sources = relevant.slice(0, SOURCES_ONLY_LIMIT).map((item) => item.card);
    return sources.length ? { ok: true, reply: { status: "sources", reason, language, sources } } : { ok: true, reply: { status: "no-source", language } };
  }
  if (config.model === null) return sourcesOnly("kein-modell");

  // For a completion date, the start of the period cannot ground the answer. Use the same projection in the
  // prompt and the citation check, while the source card retains the full approved record.
  const modelEvidence = endDate ? evidence.map((item) => {
    const period = item.card.period;
    if (period === null) return item;
    const text = item.entry.text.replace(/^Zeitraum: .+$/m, `End date / Ende: ${period.to}`);
    return { ...item, entry: { ...item.entry, text } };
  }) : evidence;

  const messages: ModelMessage[] = [
    { role: "system", content: profilePrompt(language) },
    { role: "user", content: userPrompt(modelEvidence, query, language, previous) },
  ];
  // The answer gets the time the routing decision and the search left of the limit; at least a moment, so that an
  // exhausted limit ends as a timeout of the model and not as an invalid duration.
  const remaining = Math.max(1, config.model.timeoutMs - (Date.now() - started));
  const result = await completeChat(config.model, messages, { timeoutMs: remaining });
  if (!result.ok) return { ok: false, reason: "modell-nicht-verfuegbar", detail: result.reason, message: result.message };
  const checked = checkModelAnswer(result.text, result.complete, modelEvidence.map((item) => item.entry.text), language, config.sourceLanguage);
  // A model can turn even an ordinary question about school into a claim about living there.
  if (claimsResidence(result.text) && !residenceSearch) return { ok: true, reply: { status: "no-source", language } };
  if (checked.kind === "no-evidence") return { ok: true, reply: { status: "no-source", language } };
  if (checked.kind === "rejected") return sourcesOnly("nicht-belegt");
  return { ok: true, reply: { status: "answer", origin: "model", language, paragraphs: checked.paragraphs, sources: checked.cited.map((index) => evidence[index].card) } };
}

function asksWhenFinished(query: string): boolean {
  const asksWhen = /\b(?:wann|welche[mns]? jahr|when|what year|which year)\b/i;
  const completion = /abitur|abschluss|beendet|abgeschlossen|graduat|finish|complet/i;
  const start = /anfang|angefangen|begonnen|beginn|start|begin/i;
  return asksWhen.test(query) && completion.test(query) && !start.test(query);
}

const PAY = /\b(?:gehalt|wunschgehalt|vergütung|lohn|verdienst|salary\b|pay\b|compensation\b|wages?\b)/i;
const PAY_GOAL = /wunsch|wünsch|vorstell|erwart|stellst du dir vor|\b(?:desir\w*|expect\w*|target|want|seek\w*)\b/i;

async function answerGeneral(model: AnswerModelConfig, query: string, language: ChatLanguage, started: number, previous?: ChatTurn): Promise<ChatOutcome> {
  const conversation: ModelMessage[] = [];
  if (previous?.answer && !asksAboutProfile(previous.question) && !asksAboutResidence(previous.question) && knownQuestionTopic(previous.question) !== "private") {
    conversation.push({ role: "user", content: previous.question }, { role: "assistant", content: previous.answer });
  }
  const result = await completeChat(model, [
    { role: "system", content: language === "de"
      ? "Antworte auf Deutsch, freundlich und konkret, in ein oder zwei kurzen Sätzen. Verwende gesichertes Allgemeinwissen. Für persönliche Angaben antworte nur NO_EVIDENCE. Sage offen, wenn aktuelle Daten fehlen. Keine Quellenangaben."
      : "Reply in one or two brief, conversational English sentences using established general knowledge. For questions or claims about the profile owner or private individuals, return only NO_EVIDENCE. Say when live information or tools are unavailable. Do not cite sources." },
    ...conversation,
    { role: "user", content: query },
  ], { maxTokens: 140, timeoutMs: Math.max(1, model.timeoutMs - (Date.now() - started)) });
  if (!result.ok) return { ok: false, reason: "modell-nicht-verfuegbar", detail: result.reason, message: result.message };
  const text = result.text.trim();
  if (!result.complete || !usableGeneralAnswer(text, language)) return { ok: true, reply: { status: "no-source", language } };
  return { ok: true, reply: { status: "general", language, paragraphs: [text] } };
}

/**
 * Result of the check of a model answer: usable with paragraphs whose citations are renumbered to the cited evidence in
 * the order of first citation (`cited` holds the zero-based positions in the evidence), the fixed refusal, or rejected
 * with the rule it broke.
 */
export type CheckedAnswer = { kind: "usable"; paragraphs: string[]; cited: number[] } | { kind: "no-evidence" } | { kind: "rejected"; rule: string };

const CITATION = /\[(\d+)\]/g;
/** A claim: the text up to a group of citation markers, which name the evidence that claim is based on. */
const CLAIM = /([^[\]]*)((?:\s*\[\d+\])+)/g;
const GERMAN = /\b(und|der|die|das|ich|habe|nicht|mit|ist|bei|von|zu|den|dem|ein|eine|einen|im|für|auf|als|auch|wurde|war|mein|meine|meinen)\b/giu;
const ENGLISH = /\b(and|the|i|have|not|with|is|at|of|to|a|for|on|as|also|was|were|my|from|this|that)\b/giu;
/**
 * Checks a model answer before anything of it reaches the site. A usable answer
 * - is complete, at most {@link MAX_ANSWER_LENGTH} characters in at most {@link MAX_PARAGRAPHS} paragraphs, without
 *   leftovers of the prompt format such as "Question:"; of a reply after a label such as "Answer:" only the text after
 *   the last label counts,
 * - cites only evidence that was sent (`[1]` to `[n]`, also written as `[E1]` or `[1, 2]`) and ends every paragraph
 *   with a citation,
 * - is grounded claim by claim: every text up to a group of citations names no number that its cited evidence does not
 *   contain, and shares content words with exactly that evidence: in the language of the sources at least half of its
 *   content words, in the other language at least one word or number, because a translation shares only names, terms
 *   and numbers with the source. A claim without any content word or number from its evidence, such as "Ja [1]." or a
 *   statement taken over from the question, is rejected,
 * - is written in the requested language and not clearly in the other one.
 * A reasoning block (`<think>…</think>`) is removed first. The fixed refusal anywhere in the text counts as no evidence.
 */
export function checkModelAnswer(raw: string, complete: boolean, evidence: string[], language: ChatLanguage, sourceLanguage: ChatLanguage = "de"): CheckedAnswer {
  const normalized = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\[E(\d+)\]/gi, "[$1]")
    .replace(/\[(\d+(?:\s*,\s*\d+)+)\]/g, (_match, list: string) => list.split(",").map((number) => `[${number.trim()}]`).join(""))
    // "[1], [2]" and "[1] and [2]" are one group of citations for the claim before them.
    .replace(/\]\s*(?:,|and|und)\s*\[(?=\d)/g, "][");
  if (normalized.includes(NO_EVIDENCE)) return { kind: "no-evidence" };
  if (!complete) return { kind: "rejected", rule: "unvollständig" };
  // Small models sometimes put a label before the reply or repeat it after one; only the text after the last label counts.
  const text = normalized.replace(/^[\s\S]*\b(?:answer|antwort)\s*:\s*/i, "").trim();
  if (text === "" || text.length > MAX_ANSWER_LENGTH) return { kind: "rejected", rule: "länge" };
  if (/\b(question|frage|evidence|belege?)\s*:/i.test(text)) return { kind: "rejected", rule: "format" };
  const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, " ").trim()).filter((paragraph) => paragraph !== "");
  if (paragraphs.length > MAX_PARAGRAPHS) return { kind: "rejected", rule: "länge" };

  const numbers = paragraphs.flatMap((paragraph) => Array.from(paragraph.matchAll(CITATION), (match) => Number(match[1])));
  if (numbers.length === 0 || numbers.some((number) => number < 1 || number > evidence.length)) return { kind: "rejected", rule: "zitate" };
  if (paragraphs.some((paragraph) => !/\[\d+\][.!?]?$/.test(paragraph))) return { kind: "rejected", rule: "zitate" };

  const sources = evidence.map((entry) => entry.toLowerCase());
  let claims = 0;
  for (const paragraph of paragraphs) {
    for (const [, claim, markers] of paragraph.matchAll(CLAIM)) {
      // Consecutive markers without text between them, as in "[1] [2]", belong to the claim before them.
      if (claim.replace(/[\s.,;:!?]/g, "") === "") continue;
      claims += 1;
      const source = Array.from(markers.matchAll(CITATION), (match) => sources[Number(match[1]) - 1]).join("\n");
      const negative = /\b(?:kein(?:e[nrms]?)?|nicht|nie|niemals|no|not|never|without)\b|n['’]t\b/i;
      if (negative.test(claim) && !negative.test(source)) return { kind: "rejected", rule: "unbelegt" };
      const digits = new Set(source.match(/\d+/g) ?? []);
      const claimed = claim.match(/\d+/g) ?? [];
      if (claimed.some((value) => !digits.has(value))) return { kind: "rejected", rule: "zahlen" };
      const words = contentWords(claim);
      const found = words.filter((word) => occursIn(word, source)).length + claimed.length;
      const enough = language === sourceLanguage ? found > 0 && found * 2 >= words.length + claimed.length : found > 0;
      if (!enough) return { kind: "rejected", rule: "unbelegt" };
    }
  }
  // A reply that consists of citations only states nothing.
  if (claims === 0) return { kind: "rejected", rule: "unbelegt" };

  const cited = [...new Set(numbers.map((number) => number - 1))];
  const prose = paragraphs.join(" ").replace(CITATION, " ");
  if (wrongLanguage(prose, language)) return { kind: "rejected", rule: "sprache" };

  const renumber = new Map(cited.map((index, position) => [index + 1, position + 1]));
  return { kind: "usable", paragraphs: paragraphs.map((paragraph) => paragraph.replace(CITATION, (_match, number: string) => `[${renumber.get(Number(number))}]`)), cited };
}

function wrongLanguage(text: string, language: ChatLanguage): boolean {
  const german = text.match(GERMAN)?.length ?? 0;
  const english = text.match(ENGLISH)?.length ?? 0;
  const [wanted, other] = language === "de" ? [german, english] : [english, german];
  return other >= 2 && other > wanted * 2;
}

function claimsResidence(text: string): boolean {
  return /\b(?:ich (?:wohne|lebe) in|(?:er|sie) (?:wohnt|lebt) in|mein wohnort|(?:i live|(?:he|she) lives) in|my (?:home address|residence))\b/i.test(text);
}

function usableGeneralAnswer(text: string, language: ChatLanguage): boolean {
  const personalClaim = /\b(?:ich (?:studierte|besuchte|absolvierte)|mein(?:e[rnms]?)? (?:abschluss|adresse)|i (?:studied|graduated|was born)|my (?:address|degree|birthplace|residence))\b/i;
  const marker = /NO_EVIDENCE|\[E?\d+(?:,\s*\d+)*\]|<think>/i;
  return text.length > 0 && text.length <= MAX_ANSWER_LENGTH && !wrongLanguage(text, language) && !claimsResidence(text) && !personalClaim.test(text) && !marker.test(text);
}
