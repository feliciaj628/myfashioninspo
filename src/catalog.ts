import { dislikePatterns, violatesDislikes } from "./dislikes";
import type { ModelSize } from "./types";

/** Pollinations model id (see https://gen.pollinations.ai/image/models). */
const IMAGE_MODEL = "zimage";

/* Tuned by rendering one outfit at each size: the word "mid-size" alone pushes the model
 * toward plus-size, and dropping it renders slim, so midsize names a size and body instead. */
const BODY_TERMS: Record<ModelSize, string> = {
  thin: "slim petite size 4",
  midsize: "size 10, average build, slightly fuller hips, soft waist",
  plus: "plus-size voluptuous size 24, round full figure, wide hips, fuller arms",
};

const BACKDROPS = [
  "plain light gray studio backdrop",
  "white seamless studio background",
  "minimal beige wall",
  "quiet city sidewalk",
];

/** How each occasion should read in the image, so a casual midi dress isn't rendered as eveningwear. */
const OCCASION_SCENE: Record<string, string> = {
  everyday: "casual everyday daytime outfit, relaxed and wearable",
  weekend: "casual off-duty weekend outfit, relaxed and comfortable",
  work: "polished office outfit",
  date: "dressy evening date outfit",
  event: "formal event outfit",
};

/** AI outfit render via Pollinations gen API, proxied at /gen-img.
 * Returns a URL that the OutfitCard <img> tag can consume.
 * No key → upstream 401 → the card shows "Image failed to load". */
export function outfitImageUrl(outfit: {
  items: { slot: string; label: string; query: string; color: { name: string }; ownColor: boolean; fabric: string | null; cut: string[] }[];
  id: string;
  occasion: string;
  modelSize: ModelSize;
  /** words the user never wants to see; kept out of the backdrop and style words too */
  dislikes?: string[];
}): string {
  const disliked = dislikePatterns(outfit.dislikes ?? []);
  const allowed = (text: string) => !violatesDislikes(text, disliked);
  // Image models default to short or 3/4 sleeves on cardigans and jackets, which leaves the
  // sleeves underneath poking out; sleeved layers are spelled out as long-sleeved
  const SLEEVED_LAYER = /\b(cardigan|jacket|blazer|coat|trench|shirt worn open|bolero)\b/i;
  // Shorthand the image model reads as a plain garment: a "band tee" came out as a blank blue
  // shirt and a "slip skirt" as a plain long skirt, so each is spelled out as what it looks like
  const SPELLED_OUT: [RegExp, string][] = [
    // Band tees have no palette color, so "faded black" is the only color word on them
    [/\bband tee\b/i, "faded black vintage rock band t-shirt with a big printed band logo on the chest"],
    [/\bgraphic tee\b/i, "t-shirt with a big printed graphic on the chest"],
    [/\bgraphic sweatshirt\b/i, "sweatshirt with a big printed graphic on the chest"],
    // The palette color and "satin" come before the label, so this only adds the shape and shine
    [/\bslip skirt\b/i, "bias-cut slip skirt with a glossy liquid sheen, like lingerie"],
    [/\bslip dress\b/i, "slip dress with thin spaghetti straps and a glossy liquid sheen, like lingerie"],
    // "Belt bag" renders as a plain belt; the word "belt" is dropped entirely
    [/\bbelt bag\b/i, "small zip-top pouch bag worn crossbody on a strap across the chest"],
  ];
  // "bias-cut satin slip skirt" would otherwise become "bias-cut satin bias-cut slip skirt"
  const spell = (label: string) => SPELLED_OUT.reduce((s, [re, text]) => s.replace(re, text), label).replace(/\bbias-cut (.*\bbias-cut\b)/i, "$1");
  // Name every garment with color, fabric and cut: "rust soft viscose wide boat neckline blouse with wide sleeves"
  const describe = (i: (typeof outfit.items)[number]) => {
    const before = i.cut.filter((c) => !c.startsWith("with "));
    const after = i.cut.filter((c) => c.startsWith("with "));
    if (i.slot === "Layer" && SLEEVED_LAYER.test(i.label) && !/sleeve/i.test(i.label)) after.push("with full-length sleeves");
    // Self-colored pieces ("straw tote", "striped tee") already say how they look
    return [i.ownColor ? null : i.color.name.toLowerCase(), i.fabric, ...before, spell(i.label), ...after].filter(Boolean).join(" ");
  };
  const garments = outfit.items.map(describe).join(", ");
  const hasSleevedLayer = outfit.items.some((i) => i.slot === "Layer" && SLEEVED_LAYER.test(i.label));

  // Styling words the engine mixed into each query (Kibbe, essence, style, body matrix)
  const vibe = [
    ...new Set(
      outfit.items.flatMap((i) => {
        // The original name counts as already said too, or a spelled-out piece leaks its own
        // shorthand back in as a style word ("tee", or "belt" from a belt bag)
        const own = new Set([...describe(i).split(" "), ...i.label.split(" "), "women"]);
        return i.query.split(" ").filter((w) => w && !own.has(w) && allowed(w));
      }),
    ),
  ]
    .slice(0, 4)
    .join(", ");

  // FNV-1a hash of the outfit id; a plain char-code sum collapses to ~100 distinct seeds
  let seed = 0x811c9dc5;
  for (const ch of outfit.id) seed = Math.imul(seed ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  seed &= 0x7fffffff; // Pollinations rejects seeds above 2^31 - 1
  const backdrops = BACKDROPS.filter(allowed);
  const backdrop = (backdrops.length ? backdrops : BACKDROPS)[seed % (backdrops.length || BACKDROPS.length)];

  const scene = OCCASION_SCENE[outfit.occasion] ?? OCCASION_SCENE.everyday;
  const casual = ["everyday", "weekend"].includes(outfit.occasion);

  const prompt =
    `Full-length fashion lookbook photo of a ${BODY_TERMS[outfit.modelSize]} woman standing facing the camera, ` +
    `entire body in frame from head to feet, wearing a ${scene}: ${garments}. ` +
    (hasSleevedLayer ? "The outer layer's sleeves fully cover the sleeves underneath. " : "") +
    (vibe ? `Overall style: ${vibe}. ` : "") +
    (casual ? "Not formal, not eveningwear, no gown. " : "") +
    `${backdrop}, soft even lighting, sharp focus on the clothing, realistic fabric texture, photorealistic`;

  return `/gen-img/image/${encodeURIComponent(prompt)}?model=${IMAGE_MODEL}&width=512&height=768&seed=${seed}&nologo=true`;
}

/** The same image on the public upstream host — for Google Lens "find
 * similar" (Lens can't reach localhost). Only works once generated. */
export function outfitImagePublicUrl(proxyUrl: string): string {
  return proxyUrl.replace(/^\/gen-img/, "https://gen.pollinations.ai");
}

/** Build a Google Lens search URL for the generated image. */
export function lensUrl(imageUrl: string): string {
  return `https://lens.google.com/upload?url=${encodeURIComponent(imageUrl)}`;
}
