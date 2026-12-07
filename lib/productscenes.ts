// My Product Studio: the person uploads their own product (or a photo of
// themselves, with consent) and we put the real thing into a scene they pick
// or describe, as a picture, a short video or a full ad.

import type { AspectRatio } from "./models";

export type Subject = "product" | "person";

export type ProductScene = {
  id: string;
  name: string;
  /** Where the product or person is, written to follow "the product" / "the person". */
  where: string;
  /** A soft colour swatch for the card, until real example pictures are added. */
  swatch: string;
  /** Scenes that only make sense for an object (in someone's hand, a gift box). */
  productOnly?: boolean;
};

export const PRODUCT_SCENES: ProductScene[] = [
  { id: "waterfall", name: "Wet rocks by a waterfall", where: "on wet dark rocks beside a misty waterfall, fine water droplets in the air, lush green ferns, soft natural light", swatch: "linear-gradient(160deg,#4f6f7a,#1d2a2e 60%,#2b3a36)" },
  { id: "marble", name: "Marble kitchen counter", where: "on a white marble kitchen counter in a bright modern kitchen, soft morning window light, a few fresh ingredients softly out of focus", swatch: "linear-gradient(160deg,#ece9e4,#bdb8b0)" },
  { id: "studio", name: "Clean studio shot", where: "in a clean photo studio on a seamless soft grey backdrop, soft box lighting, gentle shadow, premium catalogue look", swatch: "radial-gradient(circle at 50% 40%,#4a4a55,#15151b)" },
  { id: "beach", name: "Beach at sunset", where: "on smooth sand at the edge of the sea at golden sunset, gentle waves, warm glowing light", swatch: "linear-gradient(180deg,#f3b07a,#e98a6b 45%,#d9c39a 75%)" },
  { id: "forest", name: "Forest moss", where: "on soft green moss in a quiet forest, dappled sunlight through the trees, morning mist", swatch: "linear-gradient(160deg,#36552f,#16241a)" },
  { id: "city", name: "City at night", where: "on a rooftop terrace above a city at night, glowing city lights softly out of focus behind, cool blue and warm neon light", swatch: "linear-gradient(160deg,#1c2347,#3a1f4d 60%,#0d0f1c)" },
  { id: "cafe", name: "Cosy café table", where: "on a wooden table in a cosy café, a coffee cup and warm lamps softly out of focus behind, relaxed afternoon light", swatch: "linear-gradient(160deg,#a57c5a,#4a3324)" },
  { id: "hand", name: "In someone's hand", where: "held in an adult's hand towards the camera, outdoors in soft daylight, the background softly out of focus", swatch: "linear-gradient(160deg,#d3b99c,#7a5b45)", productOnly: true },
  { id: "splash", name: "Floating in splashes", where: "floating in the air with a crisp splash of clear water around it, bright clean background, frozen motion", swatch: "linear-gradient(160deg,#9ec7e6,#eaf3f9)", productOnly: true },
  { id: "gift", name: "Luxury gift box", where: "resting in an open luxury gift box with silk tissue paper, dark velvet background, warm spotlight", swatch: "linear-gradient(160deg,#2a2420,#6a5133)", productOnly: true },
];

export function scenesFor(subject: Subject): ProductScene[] {
  return PRODUCT_SCENES.filter((s) => subject === "product" || !s.productOnly);
}

export type ProductOutput = "image" | "video" | "ad";

export const PRODUCT_SIZES: { aspectRatio: AspectRatio; label: string }[] = [
  { aspectRatio: "1:1", label: "Instagram post" },
  { aspectRatio: "9:16", label: "TikTok and Reels" },
  { aspectRatio: "16:9", label: "YouTube and websites" },
];

/** The words for the picture or video. The model is also told to keep the product exactly as in the photo. */
export function productPrompt(subject: Subject, where: string, output: ProductOutput = "image"): string {
  const place = where.trim().replace(/\.+$/, "");
  if (!place) return "";
  if (subject === "person") {
    return output === "video"
      ? `The person ${place}, a natural relaxed pose, then a small natural movement such as turning towards the camera with a smile. Realistic, flattering light, the person clearly the main subject.`
      : `Photo of the person ${place}, a natural relaxed pose, looking good and clearly the main subject. Realistic, flattering light.`;
  }
  return output === "video"
    ? `The product ${place}. The camera slowly pushes in towards it. The product stays still and unchanged, sharp, the hero of the frame, its label facing the camera.`
    : `Advertising photo: the product ${place}. The product is sharp, the hero of the frame, shown whole with its label facing the camera. Premium product photography.`;
}

/** Whether the scene words came from a card, so the card shows as picked. */
export function sceneById(id: string | null): ProductScene | undefined {
  return PRODUCT_SCENES.find((s) => s.id === id);
}

/**
 * "4 looks, choose your favourite" (Rob, 2026-12-04): the same scene in four
 * lighting styles, all made from the person's photo with the faithful model, so
 * the one they pick is the one they get, then made bigger and sharper.
 */
export const LOOK_STYLES: { id: string; label: string; words: string }[] = [
  { id: "daylight", label: "Soft daylight", words: "Soft natural daylight, bright and fresh." },
  { id: "golden", label: "Golden hour", words: "Warm golden-hour sunlight with long soft shadows." },
  { id: "dramatic", label: "Dramatic", words: "Dramatic low-key light, deep shadows and one spotlight on the subject, moody and premium." },
  { id: "minimal", label: "Clean and minimal", words: "Clean minimal composition, calm muted colours and plenty of empty space around the subject." },
];

export function lookPrompt(base: string, styleId: string): string {
  const st = LOOK_STYLES.find((x) => x.id === styleId);
  return st ? `${base} ${st.words}` : base;
}

/**
 * What the 4 looks cost: four small previews (Rob, 2026-12-07: they are paid
 * for, and only shown small). Making the chosen one big is priced on its own.
 */
export function looksCost(onePreview: number): number {
  return LOOK_STYLES.length * onePreview;
}
