import type { Cv, RecordType } from "./cv";

/**
 * An entry approved for the public chat, ready to be embedded. `text` and the source reference (`file`, `recordId`,
 * `type`) are stored in Qdrant; messages and the output of the import name only the technical IDs (`pointId`,
 * `sourceId`), the type and the line.
 */
export interface ChatEntry {
  /** Stable UUID derived from the file and the record ID, so that a new import replaces the entry instead of duplicating it. */
  pointId: string;
  /** Technical ID of the source file, derived from its path in the data directory. */
  sourceId: string;
  /** Path of the source file relative to the data directory. */
  file: string;
  line: number;
  recordId: string;
  type: RecordType;
  /** Text that is embedded and stored. It contains only fields of this record and approved names. */
  text: string;
  /** Hash over model, text and source reference. A changed value marks the entry as updated. */
  contentHash: string;
}

const NAMESPACE = "its-me-rag";

/** Technical ID of a source file: `q-` and twelve hex digits of the SHA-256 of its path, without naming the file. */
export function sourceIdFor(file: string): string {
  return `q-${sha256(`${NAMESPACE}\0source\0${file}`).slice(0, 12)}`;
}

/** Stable point ID as a UUID (version 8, derived from SHA-256 of file and record ID). */
export function pointIdFor(file: string, recordId: string): string {
  const hex = sha256(`${NAMESPACE}\0point\0${file}\0${recordId}`).slice(0, 32).split("");
  hex[12] = "8";
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

/** SHA-256 as hex digits. */
export function sha256(input: string | Uint8Array): string {
  return new Bun.CryptoHasher("sha256").update(input).digest("hex");
}

/**
 * All records of a file approved for the public chat with `publish.chat: true`, in the order of the file. Records
 * without this approval are never embedded. The profile's full name stays internal; its display name appears only if it
 * is also approved for the start page. A project names only skills that are approved for the chat themselves.
 */
export function chatEntries(cv: Cv, file: string, model: string): ChatEntry[] {
  const approvedSkills = new Map(cv.skills.filter((skill) => skill.publish.chat).map((skill) => [skill.id, skill.name]));
  const { profile } = cv;
  const records: { id: string; line: number; type: RecordType; approved: boolean; text: string }[] = [
    {
      id: profile.id,
      line: profile.line,
      type: "profile",
      approved: profile.publish.chat,
      text: lines(`Profil: ${profile.title}`, profile.publish.displayName && profile.displayName !== null ? `Name: ${profile.displayName}` : null, place(profile.location), profile.summary),
    },
    ...cv.stations.map((station) => ({
      id: station.id,
      line: station.line,
      type: "station" as const,
      approved: station.publish.chat,
      text: lines(`Station: ${station.title} bei ${station.organization}`, place(station.location), `Zeitraum: ${station.from} bis ${station.to ?? "heute"}`, station.description),
    })),
    ...cv.skills.map((skill) => ({
      id: skill.id,
      line: skill.line,
      type: "skill" as const,
      approved: skill.publish.chat,
      text: lines(`Fähigkeit: ${skill.name}`, skill.category === null ? null : `Kategorie: ${skill.category}`),
    })),
    ...cv.projects.map((project) => {
      const skills = project.skills.flatMap((id) => approvedSkills.get(id) ?? []);
      return {
        id: project.id,
        line: project.line,
        type: "project" as const,
        approved: project.publish.chat,
        text: lines(
          `Projekt: ${project.title}`,
          project.role === null ? null : `Rolle: ${project.role}`,
          project.year === null ? null : `Jahr: ${project.year}`,
          skills.length === 0 ? null : `Fähigkeiten: ${skills.join(", ")}`,
          project.summary,
        ),
      };
    }),
    ...cv.faq.map((faq) => ({ id: faq.id, line: faq.line, type: "faq" as const, approved: faq.publish.chat, text: lines(`Frage: ${faq.question}`, `Antwort: ${faq.answer}`) })),
  ];

  const sourceId = sourceIdFor(file);
  return records
    .filter((record) => record.approved)
    .sort((a, b) => a.line - b.line)
    .map((record) => ({
      pointId: pointIdFor(file, record.id),
      sourceId,
      file,
      line: record.line,
      recordId: record.id,
      type: record.type,
      text: record.text,
      contentHash: sha256(JSON.stringify([model, record.text, file, record.id, record.type])),
    }));
}

/** Payload stored in Qdrant: text, source reference, technical IDs and the model the vector comes from. */
export function payloadFor(entry: ChatEntry, model: string): Record<string, unknown> {
  return {
    text: entry.text,
    source: { file: entry.file, id: entry.recordId, type: entry.type },
    sourceId: entry.sourceId,
    type: entry.type,
    contentHash: entry.contentHash,
    embeddingModel: model,
  };
}

function place(location: string | null): string | null {
  return location === null ? null : `Ort: ${location}`;
}

function lines(...parts: (string | null)[]): string {
  return parts.filter((part): part is string => part !== null).join("\n");
}
