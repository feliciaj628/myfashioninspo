import { dislikePatterns, violatesDislikes } from "./dislikes.js";
import { promptExclusions, type ImageRequest } from "../shared/outfitImage.js";
import type { ModelSize } from "../shared/types.js";

/** Pollinations model id (see https://gen.pollinations.ai/image/models) and output size. */
export const IMAGE_MODEL = "zimage";
export const IMAGE_SIZE = { width: 512, height: 768 };

/* Tuned by rendering one outfit at each size: the word "mid-size" alone pushes the model
 * toward plus-size, and dropping it renders slim, so midsize names a size and body instead.
 * "Size 10 … fuller hips, soft waist" still came out a size or two too big, and "size 8, average
 * build" still read a little big, while "size 6" rendered the same as thin. So midsize is a size 8
 * with a "slim-average" build and no fat words. Extended sits above plus, so it names a bigger
 * size and spells out the belly, arms and legs to keep it visibly larger than plus. Plus at
 * "voluptuous size 24, round full figure" rendered nearly as large as extended, and "plus-size
 * size 18" still came out close to it: the word "plus-size" itself pulls hard, so plus is a curvy
 * size 14 without it, between midsize and extended. */
const BODY_TERMS: Record<ModelSize, string> = {
  thin: "slim petite size 4",
  midsize: "size 8, slim-average build, toned, flat stomach",
  plus: "curvy size 14, full figure, fuller hips and thighs",
  extended: "extremely plus-size size 40, very large heavy body, big round belly, very wide hips and thick thighs, heavy upper arms, full round face",
};

/* The model's frame for each Kibbe type: height, bone structure and curves, from Kibbe's
 * yin/yang descriptions (see KIBBE_RULES). Size still comes from BODY_TERMS; these only set the
 * shape the size sits on, so a plus-size Dramatic is tall and angular and a thin Romantic curvy. */
const KIBBE_FRAME: Record<string, string> = {
  "dramatic": "tall and long-limbed with a narrow, angular frame, sharp bone structure and straight lines",
  "soft-dramatic": "tall and long-limbed with sharp bone structure and soft lush curves, full bust and hips",
  "flamboyant-natural": "tall and long-limbed with broad straight shoulders and a blunt, open, slightly angular frame",
  "natural": "of moderate height with a broad, straight, athletic frame and squarish shoulders",
  "soft-natural": "of moderate height with slightly broad shoulders and a soft, curvy, rounded frame",
  "dramatic-classic": "of moderate height with a balanced, symmetrical frame, slightly sharp bone structure and straight lines",
  "classic": "of moderate height with a balanced, symmetrical, evenly proportioned frame",
  "soft-classic": "of moderate height with a balanced, symmetrical frame softened by gentle curves",
  "flamboyant-gamine": "short and small-boned with a compact, straight, boyish frame, narrow hips, angular features and long-looking legs for her height",
  "gamine": "short and small-boned with a compact, straight, boyish frame, narrow hips and crisp angular features",
  "soft-gamine": "short with a small, compact frame, rounded curves and a defined waist",
  "theatrical-romantic": "short with a small, delicate frame, fine sharp features, a defined waist and rounded curves",
  "romantic": "short to moderate height with a soft, rounded hourglass frame, full bust and hips and a small waist",
};

/* Curve words ("soft, curvy, rounded", "full bust and hips") read to the image model as body fat
 * and beat the size words around them: a thin Soft Natural or Romantic rendered midsize, a midsize
 * one plus-size. Spelling out leanness ("low body fat") swung the other way and made every type
 * the same straight body. Thin and midsize models get these types as proportions instead ("slim
 * but with…", "a defined waist"), so a thin Romantic is still an hourglass, just lean. Types
 * without curve words keep their frame at every size. */
const KIBBE_FRAME_THIN: Record<string, string> = {
  "soft-dramatic": "very tall and long-limbed, slim but with a full bust, a small waist and curved hips",
  "soft-natural": "of moderate height, slim but with broad shoulders, a defined waist and slightly curved hips",
  "soft-classic": "of moderate height, slim and evenly proportioned with a gently defined waist",
  "soft-gamine": "short and small, slim with a compact frame, a defined waist and slightly rounded hips",
  "theatrical-romantic": "short and small-boned, slim with a delicate frame, fine sharp features, a tiny waist and curved hips",
  "romantic": "short, with a thin hourglass figure: small rib cage, tiny cinched waist, curvy hips and bust despite being slim",
};
/* Midsize: "broad" and "full" read as heavier and "narrow" as skinny, so midsize frames name the
 * same lines without either (a midsize Dramatic is tall and angular, not narrow). */
const KIBBE_FRAME_MIDSIZE: Record<string, string> = {
  "dramatic": "tall and long-limbed with an angular frame, sharp bone structure and straight lines",
  "soft-dramatic": "very tall and long-limbed with sharp bone structure, a defined waist and curved hips",
  "flamboyant-natural": "tall and long-limbed with straight squared shoulders and a blunt, open, slightly angular frame",
  "natural": "of moderate height with a straight, athletic frame and squarish shoulders",
  "soft-natural": "of moderate height with squared shoulders, a defined waist and slightly curved hips",
  "soft-classic": "of moderate height, evenly proportioned with a gently defined waist",
  "flamboyant-gamine": "short with a compact, straight, boyish frame, angular features and long-looking legs for her height",
  "gamine": "short with a compact, straight, boyish frame and crisp angular features",
  "soft-gamine": "short and small with a compact frame, a defined waist and slightly rounded hips",
  "theatrical-romantic": "short and small-boned with a delicate frame, fine sharp features, a small waist and curved hips",
  "romantic": "short, with an hourglass figure: small rib cage, defined waist, curved hips and bust",
};
const SIZED_FRAME: Partial<Record<ModelSize, { lead: string; frames: Record<string, string> }>> = {
  thin: { lead: "thin size 4 woman", frames: KIBBE_FRAME_THIN },
  midsize: { lead: `${BODY_TERMS.midsize} woman`, frames: KIBBE_FRAME_MIDSIZE },
};

/** The model: size, plus the Kibbe frame when the user picked a type. The frame sets her height,
 * so "petite" (which the image model reads as short) is dropped from the size words then. */
function modelTerms(size: ModelSize, kibbe: string | null): string {
  const frame = kibbe ? KIBBE_FRAME[kibbe] : undefined;
  if (!frame) return `${BODY_TERMS[size]} woman`;
  const sized = SIZED_FRAME[size];
  if (sized) return `${sized.lead}, ${sized.frames[kibbe!] ?? frame},`;
  return `${BODY_TERMS[size]} woman, ${frame},`;
}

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

/** The image prompt for one look, written on the server from a validated request. Also returns
 * the seed, so the same look always renders the same picture. */
export function buildPrompt(outfit: ImageRequest): { prompt: string; seed: number } {
  const disliked = dislikePatterns(outfit.dislikes);
  const allowed = (text: string) => !violatesDislikes(text, disliked);
  const exclusions = promptExclusions(outfit.dislikes);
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
    [/\bband sweatshirt\b/i, "faded black vintage rock band sweatshirt with a big printed band logo on the chest"],
    // The palette color and "satin" come before the label, so this only adds the shape and shine
    [/\bslip skirt\b/i, "bias-cut slip skirt with a glossy liquid sheen, like lingerie"],
    [/\bslip dress\b/i, "slip dress with thin spaghetti straps and a glossy liquid sheen, like lingerie"],
    // "Belt bag" renders as a plain belt; the word "belt" is dropped entirely
    [/\bbelt bag\b/i, "small zip-top pouch bag worn crossbody on a strap across the chest"],
    // A bare "windbreaker" reads as a long rain parka; it's a short zip jacket
    [/\bwindbreaker\b/i, "windbreaker jacket"],
    // "Leg warmers" renders as ordinary socks; spell out the footless, scrunched calf covering
    [/\bleg warmers\b/i, "footless chunky ribbed knit leg warmers scrunched around the calves over the shoes"],
    // Bare "platform boots" renders as flat shearling/ugg-style; a heel and shaft make it a real platform
    [/\bplatform boots\b/i, "platform ankle boots with a thick platform sole and a high block heel"],
  ];
  // "bias-cut satin slip skirt" would otherwise become "bias-cut satin bias-cut slip skirt"
  const spell = (label: string) => SPELLED_OUT.reduce((s, [re, text]) => s.replace(re, text), label).replace(/\bbias-cut (.*\bbias-cut\b)/i, "$1");
  // Name every garment with color, fabric and cut: "rust soft viscose wide boat neckline blouse with wide sleeves"
  const describe = (i: (typeof outfit.pieces)[number]) => {
    const before = i.cut.filter((c) => !c.startsWith("with "));
    const after = i.cut.filter((c) => c.startsWith("with "));
    if (i.slot === "Layer" && SLEEVED_LAYER.test(i.label) && !/sleeve/i.test(i.label)) after.push("with full-length sleeves");
    // Self-colored pieces ("straw tote", "striped tee") already say how they look
    return [i.ownColor ? null : i.color, i.fabric, ...before, spell(i.label), ...after].filter(Boolean).join(" ");
  };

  // The outfit is written in wearing order, one labeled sentence per layer. A flat comma list left
  // the model guessing what sits on top of what, and it fused a jacket and the shirt under it into
  // one garment (shirt torso, jacket sleeves); naming the layer as worn open over a named inner
  // piece keeps the two apart.
  const piece = (slot: string) => outfit.pieces.find((i) => i.slot === slot);
  const [top, main, bottom, legwear, layer] = ["Top", "Main piece", "Bottom", "Legwear", "Layer"].map(piece);
  // A trouser suit's jacket is the outer layer over the top; any other main piece is the base
  const suit = main && /\bsuit\b/i.test(main.label) ? main : undefined;
  const inner = top ?? (suit ? undefined : main);
  const innerNoun = inner ? (inner.label.match(inner === main ? DRESS_NOUN : TOP_NOUN)?.at(-1)?.toLowerCase() ?? (inner === main ? "dress" : "top")) : "outfit";
  const lines: string[] = [];
  const base = [suit ? undefined : main, top, bottom].filter((i) => !!i).map(describe);
  if (base.length) lines.push(`Base outfit: ${base.join(", ")}.`);
  if (legwear) lines.push(`On the legs: ${describe(legwear)}.`);
  if (suit) {
    // The suit line used to name only the jacket, so the image model picked the bottom itself: a
    // "tailored tuxedo suit" came out with a mini skirt or shorts on 2 of 12 suit renders. The
    // bottom is named outright, as full-length trousers with two legs unless it's a skirt suit.
    const suitBottom = /\bskirt suit\b/i.test(suit.label) ? "a matching skirt" : "matching full-length trousers with two separate legs down to the shoes";
    lines.push(`Over the ${innerNoun}: ${describe(suit)}, the suit jacket worn open so the ${innerNoun} shows down the front, with ${suitBottom}.`);
  }
  if (layer) {
    const kind = layerKind(layer.label);
    let layerNoun = layer.label.match(LAYER_NOUN)?.at(-1)?.toLowerCase() ?? "layer";
    let innerRef = innerNoun;
    // Shirt over shirt: say which is which
    if (layerNoun === innerNoun) [innerRef, layerNoun] = [`inner ${innerNoun}`, `outer ${layerNoun}`];
    if (kind === "waist") lines.push(`Also: ${describe(layer)}.`);
    else if (kind === "drape") lines.push(`Draped over the shoulders: ${describe(layer)}.`);
    else if (kind === "pullover") lines.push(`Pulled on over the ${innerRef}: ${describe(layer)}, with the edge of the ${innerRef} visible at the neckline.`);
    else {
      // Tested on one windbreaker look over 6 seeds: "hangs open down the front" drew a knee-length
      // parka on 1 of 6, and adding "hip-length" made all 6 long. "Unzipped and open at the front"
      // gave 6 of 6 hip-length jackets with the tee still clearly separate.
      const opening = /\bworn open\b/i.test(layer.label) ? "open" : ZIP_LAYER.test(layer.label) ? "unzipped and open" : "unbuttoned and open";
      // Users saw long coats rendered with an arm or hand missing: the model pushes a hand into the
      // coat pocket, so the arm ends at the wrist. Naming pockets ("hands out of the pockets") put
      // a hand in a pocket on 4 of 4 coat renders, so the pose is said positively: where each hand is.
      // Users also saw coats worn off the shoulders, sleeves empty. Over off-shoulder and strapless
      // dresses that happened on 8 of 8 renders even with "both arms are in the sleeves"; saying the
      // layer sits on and covers both shoulders fixed 8 of 8 (and didn't change jackets over halters).
      const arms = SLEEVED_LAYER.test(layer.label) ? ` The ${layerNoun} sits squarely on both shoulders and covers them, with both arms through its sleeves down to the wrists; one hand holds the bag and the other hand rests lightly on her hip, both hands fully visible.` : "";
      lines.push(`Outer layer over the ${innerRef}: ${describe(layer)}, ${opening} at the front so the ${innerRef} shows; they are two separate garments.${arms}`);
    }
  }
  for (const slot of ["Shoes", "Bag", "Accessory"]) {
    const i = piece(slot);
    if (i) lines.push(`${slot}: ${describe(i)}.`);
  }

  // Styling words the engine mixed into each piece (Kibbe, essence, aesthetic)
  const vibe = [...new Set(outfit.pieces.flatMap((i) => i.vibe).filter(allowed))].slice(0, 4).join(", ");

  // FNV-1a hash of the outfit id; a plain char-code sum collapses to ~100 distinct seeds
  let seed = 0x811c9dc5;
  for (const ch of outfit.outfitId) seed = Math.imul(seed ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  seed &= 0x7fffffff; // Pollinations rejects seeds above 2^31 - 1
  const backdrops = BACKDROPS.filter(allowed);
  const backdrop = (backdrops.length ? backdrops : BACKDROPS)[seed % (backdrops.length || BACKDROPS.length)];

  const scene = OCCASION_SCENE[outfit.occasion] ?? OCCASION_SCENE.everyday;
  const casual = ["everyday", "weekend"].includes(outfit.occasion);

  // The stance is spelled out as body positions: "standing facing the camera" drew a stiff catalog
  // stance (arms straight down, feet together), and "a relaxed, natural pose, weight shifted onto
  // one leg" still did on 4 of 4 renders. This wording bent an elbow and moved a foot forward on 4
  // of 4 with the garments unchanged; "mid-stride walking" moved more but turned a skirt into
  // trousers on 1 of 4.
  const prompt =
    `Full-length fashion lookbook photo of a ${modelTerms(outfit.modelSize, outfit.kibbe)} standing toward the camera in a relaxed street-style pose: weight on one leg, the other knee softly bent with that foot a little forward, hips angled slightly, one elbow bent, ` +
    `entire body in frame from head to feet, wearing a ${scene}. ${lines.join(" ")} ` +
    (vibe ? `Overall style: ${vibe}. ` : "") +
    (casual ? "Not formal, not eveningwear, no gown. " : "") +
    // Dislikes also act as explicit exclusions, since filtering alone can't stop the model from
    // inventing a garment (a disliked ugg-style boot even when the outfit only says "platform boots").
    // Only their catalog words are named, so a dislike can't add its own text to the prompt.
    (exclusions.length ? `Strictly without: ${exclusions.join(", ")}. ` : "") +
    `${backdrop}, soft even lighting, sharp focus on the clothing, realistic fabric texture, photorealistic`;
  return { prompt, seed };
}

/* Garment nouns, to name the inner and outer piece in the layering sentence ("the tee", "the
 * jacket"); the last match in a label is its noun ("oversized flannel shirt" → "shirt") */
const TOP_NOUN = /\b(t-shirt|tee|tank top|tank|camisole|cami|bodysuit|blouse|shirt|sweater|turtleneck|crewneck|top|polo|henley|hoodie|sweatshirt|cardigan|corset|shell)\b/gi;
const DRESS_NOUN = /\b(dress|gown|jumpsuit)\b/gi;
const LAYER_NOUN = /\b(jacket|blazer|coat|trench|cardigan|hoodie|shirt|bolero|kimono|vest|windbreaker|shacket|duster|sweater|pullover|sweatshirt)\b/gi;
/** Layers that close with a zip rather than buttons */
const ZIP_LAYER = /\b(zip|zip-up|windbreaker|hoodie|bomber|track jacket|moto|biker|puffer|fleece|leather jacket|varsity)\b/i;

/** How a Layer is worn: open over the top (jackets, cardigans, open shirts), pulled on over it
 * (sweaters, sweater vests), draped (wraps, stoles, shrugs) or tied at the waist. A "wrap coat" is
 * a coat and a "zip-up sweatshirt" opens, so those checks come first. */
function layerKind(label: string): "open" | "pullover" | "drape" | "waist" {
  if (/\btied around the waist\b/i.test(label)) return "waist";
  if (/\b(sweater|pullover|sweatshirt)\b/i.test(label) && !/\bzip/i.test(label)) return "pullover";
  if (/\b(jacket|blazer|coat|trench|cardigan|hoodie|shirt|bolero|kimono|vest|windbreaker|shacket|duster)\b/i.test(label)) return "open";
  if (/\b(wrap|stole|shawl|shrug|scarf)\b/i.test(label)) return "drape";
  return "open";
}
