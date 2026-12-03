import type { Profile, ProfileField, Publish, RecordPublish } from "./cv";

// Shared values for tests that build validated CV records directly instead of parsing a file. They stand for the fields
// a record has when the file names none of the profile fields and approvals: everything stays internal.

/** No profile field approved for the "Profil" view. */
export const NO_PROFILE_FIELDS: Record<ProfileField, boolean> = { targetRole: false, location: false, summary: false, availability: false, workMode: false, languages: false };

/** Approvals of a profile: the given ones, every other one `false`. */
export function profilePublish(approvals: Partial<Publish> = {}): Publish {
  return { displayName: false, chat: false, ...NO_PROFILE_FIELDS, ...approvals };
}

/** Approvals of a station, skill or project: for the chat as given, for the profile only if asked for. */
export function recordPublish(chat: boolean, profile = false): RecordPublish {
  return { chat, profile };
}

/** Profile fields of a file that names neither the optional profile fields nor strengths and work samples. */
export const PROFILE_WITHOUT_EXTRAS: Pick<Profile, "targetRole" | "availability" | "workMode" | "languages" | "strengths" | "workSamples"> = {
  targetRole: null,
  availability: null,
  workMode: null,
  languages: null,
  strengths: [],
  workSamples: [],
};

/** Fields of a skill without strength text and evidence. */
export const SKILL_WITHOUT_EXTRAS = { summary: null, evidence: [] as string[] };

/** Fields of a project without contribution, result and source address. */
export const PROJECT_WITHOUT_EXTRAS = { contribution: null, result: null, sourceUrl: null };
