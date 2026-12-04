import type { StationKind } from "./cv";

/**
 * Poses of the AI images of the journey. Pose, age and clothing follow the station: school with a backpack, studies with
 * a book, apprenticeship with a tool, work at a laptop, and today, for an ongoing station, with open hands.
 */
export const POSES = ["backpack", "book", "tool", "laptop", "open-hands"] as const;
export type Pose = (typeof POSES)[number];

/** German names of the poses for the messages of the image tool. */
export const POSE_LABELS: Record<Pose, string> = { backpack: "Rucksack", book: "Buch", tool: "Werkzeug", laptop: "Laptop", "open-hands": "offene Hände" };

const KIND_POSES: Record<StationKind, Pose> = { school: "backpack", study: "book", apprenticeship: "tool", job: "laptop" };

/**
 * What every image needs, whatever the station: the person from the reference photos, cut out without a filter, 3:2,
 * head and hands uncut with room above the head. The prompt names no personal data, only kind and pose.
 */
const BASE =
  "Photorealistic colour portrait of the person shown in the reference photos, keeping face and identity. Cut out on a fully transparent background without shadow, frame, text or filter. Landscape format 3:2. Head and both hands fully visible and uncut, at least 8 % empty space above the head, nothing touches the left, right or top edge; the body may end at the bottom edge.";

const SCENES: Record<Pose, string> = {
  backpack: "Show the person as a school student of about 16 years in casual clothes, with a backpack over one shoulder, standing relaxed and smiling.",
  book: "Show the person as a university student of about 22 years in casual clothes, holding an open book with both hands.",
  tool: "Show the person as an apprentice of about 18 years in work clothes, holding a tool with both hands.",
  laptop: "Show the person as a working adult in business casual clothes, holding an open laptop in front of the body with both hands.",
  "open-hands": "Show the person as they look today in the reference photos, presenting with open, spread hands, palms up, in a friendly, inviting pose.",
};

/** Pose of a station: an ongoing station shows today with open hands, every other one the pose of its kind. */
export function poseOf(station: { kind: StationKind; to: string | null }): Pose {
  return station.to === null ? "open-hands" : KIND_POSES[station.kind];
}

/** Prompt for one variant of a station. Variants of the same station differ only slightly in pose and angle. */
export function promptFor(pose: Pose, variant: number, variants: number): string {
  return `${BASE} ${SCENES[pose]} Variant ${variant} of ${variants}: vary pose and camera angle slightly.`;
}
