import type { ChatConfig } from "./chatConfig";
import type { Cv, RecordType } from "./cv";
import { embedTexts } from "./embedding";
import type { ChatEntry } from "./ragEntries";
import { searchIndex } from "./ragIndex";
import { formatSourceProblem, readSources } from "./ragSources";

/**
 * Source card of a hit for the site. Every value comes from the approved record the hit was embedded from, never from
 * model text: title, a short excerpt, for stations the period, and as `body` exactly the evidence text the search found.
 */
export interface SourceCard {
  /** Point ID of the entry; a neutral UUID that names neither file nor record. */
  id: string;
  type: RecordType;
  title: string;
  excerpt: string;
  /** Months of a station (`YYYY-MM`, `to` `null` while ongoing), otherwise `null`. */
  period: { from: string; to: string | null } | null;
  body: string[];
}

/** A hit that is still approved and unchanged in its source file, with its similarity and source card. */
export interface Evidence {
  entry: ChatEntry;
  score: number;
  card: SourceCard;
  /** Approved answer text of an FAQ entry, for a direct answer; `null` for other types. */
  faqAnswer: string | null;
}

/** Why no evidence could be determined: the source files are invalid, or the embedding model or Qdrant failed. */
export type EvidenceFailure = "quellen-ungueltig" | "suche-nicht-verfuegbar";

export type EvidenceResult = { ok: true; evidence: Evidence[] } | { ok: false; reason: EvidenceFailure; message: string };

/** Number of hits requested from Qdrant; stale and weak hits are dropped afterwards. */
export const SEARCH_LIMIT = 8;
/** At most this many entries reach the answer model and the source cards. */
export const EVIDENCE_LIMIT = 4;
/** Maximum length of the excerpt on a source card. */
export const EXCERPT_LENGTH = 180;

/**
 * Finds the evidence for a question: reads the current source files of the data directory, embeds the question with
 * the local model, searches Qdrant and keeps only hits with at least `minScore` whose point still exists in the current
 * files with the same content hash. A withdrawn chat approval, a removed record or a changed text therefore stops
 * counting immediately, even before the next import removes or updates the entry in Qdrant. Messages name addresses,
 * counts and technical IDs, never the question or a text.
 */
export async function findEvidence(config: ChatConfig, question: string): Promise<EvidenceResult> {
  const sources = await readSources(config.dataDir, config.embedding.model);
  if (!sources.ok) {
    const first = formatSourceProblem(sources.problems[0]);
    return { ok: false, reason: "quellen-ungueltig", message: `Die Quellen im Datenordner sind nicht gültig (${sources.total} Fehler, zuerst: ${first}).` };
  }
  const current = new Map<string, { entry: ChatEntry; cv: Cv }>();
  for (const source of sources.sources) for (const entry of source.entries) current.set(entry.pointId, { entry, cv: source.cv });
  if (current.size === 0) return { ok: true, evidence: [] };

  const embedded = await embedTexts(config.embedding, [question]);
  if (!embedded.ok) return { ok: false, reason: "suche-nicht-verfuegbar", message: `Embedding-Modell nicht verfügbar (${embedded.reason}). ${embedded.message}` };
  const hits = await searchIndex(config.qdrant, config.collection, embedded.vectors[0], SEARCH_LIMIT);
  if (!hits.ok) {
    // Without a collection nothing has been imported yet: no evidence, not an outage.
    if (hits.status === 404) return { ok: true, evidence: [] };
    return { ok: false, reason: "suche-nicht-verfuegbar", message: `Suche in Qdrant fehlgeschlagen (${hits.reason}). ${hits.message}` };
  }

  const evidence: Evidence[] = [];
  for (const hit of [...hits.value].sort((a, b) => b.score - a.score)) {
    const match = current.get(hit.id);
    if (hit.score < config.minScore || match === undefined || match.entry.contentHash !== hit.contentHash) continue;
    evidence.push({ entry: match.entry, score: hit.score, ...describeRecord(match.entry, match.cv) });
    if (evidence.length === EVIDENCE_LIMIT) break;
  }
  return { ok: true, evidence };
}

/** Source card and, for an FAQ entry, its answer text, from the record the entry was built from. */
export function describeRecord(entry: ChatEntry, cv: Cv): { card: SourceCard; faqAnswer: string | null } {
  const base = { id: entry.pointId, type: entry.type, period: null, body: entry.text.split("\n") };
  if (entry.type === "station") {
    const station = cv.stations.find((record) => record.id === entry.recordId);
    if (station !== undefined) {
      const place = station.location === null ? station.organization : `${station.organization}, ${station.location}`;
      return { card: { ...base, title: station.title, excerpt: excerpt(place), period: { from: station.from, to: station.to } }, faqAnswer: null };
    }
  }
  if (entry.type === "skill") {
    const skill = cv.skills.find((record) => record.id === entry.recordId);
    if (skill !== undefined) return { card: { ...base, title: skill.name, excerpt: excerpt(skill.category ?? "") }, faqAnswer: null };
  }
  if (entry.type === "project") {
    const project = cv.projects.find((record) => record.id === entry.recordId);
    if (project !== undefined) return { card: { ...base, title: project.title, excerpt: excerpt(project.summary) }, faqAnswer: null };
  }
  if (entry.type === "faq") {
    const faq = cv.faq.find((record) => record.id === entry.recordId);
    if (faq !== undefined) return { card: { ...base, title: faq.question, excerpt: excerpt(faq.answer) }, faqAnswer: faq.answer };
  }
  // The profile, and as a fallback any entry: its first evidence line without the label as the title.
  if (entry.type === "profile" && cv.profile.id === entry.recordId) {
    return { card: { ...base, title: cv.profile.title, excerpt: excerpt(cv.profile.summary) }, faqAnswer: null };
  }
  const [first, ...rest] = base.body;
  return { card: { ...base, title: first.replace(/^[^:]+:\s*/, ""), excerpt: excerpt(rest.join(" ")) }, faqAnswer: null };
}

/** Text shortened to {@link EXCERPT_LENGTH} characters at a word boundary, with an ellipsis. */
export function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= EXCERPT_LENGTH) return flat;
  const cut = flat.slice(0, EXCERPT_LENGTH - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > EXCERPT_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
