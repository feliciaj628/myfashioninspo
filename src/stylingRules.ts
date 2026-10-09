/** Researched consensus styling rules per category id.
 * `rules` is the human-readable guidance (shown in notes);
 * `prefer`/`avoid` are garment-name words that suit/clash — used to score formula options. */
export interface StylingRule {
  rules: string;
  prefer: string[];
  avoid: string[];
}

/* David Kibbe's 13 image identities (Metamorphosis; standard modern guides). */
export const KIBBE_RULES: Record<string, StylingRule> = {
  "dramatic": {
    rules: "Dramatics are long, narrow, and angular (sharp yang), so their best lines are elongated verticals with sharp tailoring and minimal detail. Everything should read sleek, straight, and sculpted — pointed, narrow, and uninterrupted.",
    prefer: ["longline","structured blazer","pointed-toe","sharp shoulder","narrow lapel","column dress","straight-leg","stiletto","monochrome","tailored","sleek","high slit","geometric","pinstripe","cigarette pants","menswear-inspired","elongated","angular"],
    avoid: ["ruffle","frill","dainty","peter pan collar","puff sleeve","oversized","tiered","lace trim","bow detail","floral print","slouchy","cropped","rounded-toe","peplum","babydoll","bohemian","scalloped","chunky knit"],
  },
  "dramatic-classic": {
    rules: "Dramatic Classics are balanced and symmetrical with a yang undercurrent — tailored and sharp, but never extreme or ornate. Clean, structured, moderately fitted pieces with a polished, understated finish.",
    prefer: ["tailored blazer","pencil skirt","double-breasted","structured","straight-leg","pointed-toe","sheath dress","crisp","notch lapel","knee-length","pumps","trench coat","fine knit","crewneck","button-down","minimal","clean lines","classic watch"],
    avoid: ["ruffle","oversized","slouchy","distressed","asymmetrical","baggy","chunky","bohemian","tiered","ruched","draped","ripped","frilly","loud print","exaggerated","cropped","shapeless","raw hem"],
  },
  "soft-dramatic": {
    rules: "Soft Dramatics are large-scale yang with a yin undercurrent — bold T-shaped silhouettes, sweeping drape, and oversized ornate glamour. Everything should be big, bold, and lavishly detailed rather than small or restrained.",
    prefer: ["draped","statement earrings","bold print","cowl neck","waterfall","maxi dress","dolman sleeve","strong shoulder","wide-leg","plunging","sculptural","longline","embellished","chunky jewelry","turban","opera coat","dramatic sleeve","oversized clutch"],
    avoid: ["dainty","delicate","small print","cropped","mini","minimalist","stiff","severe","boxy","plain","understated","narrow lapel","petite","subtle","fitted bodice","crisp shirt","tiny","fuss-free"],
  },
  "flamboyant-natural": {
    rules: "Flamboyant Naturals are broad and blunt with length — oversized, relaxed, unconstructed layers with a loose, sweeping silhouette. Stiff tailoring and anything fitted or delicate will look cramped on them.",
    prefer: ["oversized","relaxed fit","unconstructed","wide-leg","duster","chunky knit","boyfriend","layered","drop shoulder","longline cardigan","loose","textured","suede","fringe","open cardigan","blanket scarf","palazzo","utility jacket"],
    avoid: ["fitted","bodycon","dainty","delicate","cropped","stiff","tailored","pencil skirt","structured blazer","ruffle","stiletto","mini","small print","prim","clingy","tight","nipped waist","formal"],
  },
  "natural": {
    rules: "Naturals are softly blunt yang — relaxed, unconstructed, and moderately loose with textured, easy-wearing fabrics. Simple unfussy pieces that skim the body without sharpness or fuss.",
    prefer: ["relaxed fit","soft knit","open cardigan","straight-leg","easy fit","textured","denim","unstructured","v-neck","drop shoulder","loafer","bootcut","chunky sweater","shirtdress","henley","field jacket","slouchy tee","washed cotton"],
    avoid: ["fitted","bodycon","structured","stiff","tailored","ornate","ruffle","stiletto","delicate","sharp shoulder","corset","embellished","prim","severe","tight","formal","pointed-toe","nipped waist"],
  },
  "soft-natural": {
    rules: "Soft Naturals are relaxed yang with a gentle yin curve — easy unconstructed shapes that softly define the waist, in knits and draped textures. Relaxed first, shaped second; never stiff or severe.",
    prefer: ["wrap dress","soft knit","belted","relaxed","scoop neck","draped cardigan","flowy","textured","drop shoulder","ankle boot","waist-defining","curved hem","open cardigan","knit dress","easy fit","earth tone","suede jacket","soft blouse"],
    avoid: ["stiff","structured","sharp","severe","tailored","bodycon","boxy","oversized","geometric","minimalist","pointed-toe","tight","hard shoulder","straight silhouette","crisp","angular","rigid","high-neck"],
  },
  "classic": {
    rules: "Classics are perfectly balanced and symmetrical — smooth, moderate, tailored pieces with nothing extreme in cut, length, or detail. The goal is even, polished, timeless understatement.",
    prefer: ["tailored","blazer","pencil skirt","sheath dress","straight-leg","symmetrical","knee-length","pumps","pearl","crewneck","trench coat","fine knit","loafers","button-down","a-line","cardigan set","notch lapel","ballet flat"],
    avoid: ["oversized","cropped","asymmetrical","distressed","ruffle","extreme","baggy","slouchy","chunky","ripped","loud print","exaggerated","dramatic","neon","mini","plunging","raw hem","statement"],
  },
  "soft-classic": {
    rules: "Soft Classics are balanced with a gentle yin softness — smooth symmetrical shapes with soft edges, light drape, and graceful rounded detail. Refined and ladylike without sharpness or excess.",
    prefer: ["soft drape","a-line skirt","soft cardigan","ballet flats","rounded neckline","knee-length","belted","pearl earrings","soft blazer","silk blouse","wrap dress","fluid","gentle flare","unlined jacket","dainty pendant","scoop neck","pleated skirt","kitten heel"],
    avoid: ["oversized","sharp","severe","stiff","boxy","cropped","distressed","chunky","asymmetrical","baggy","dramatic","ripped","slouchy","heavy","geometric","raw edge","angular","extreme"],
  },
  "flamboyant-gamine": {
    rules: "Flamboyant Gamines are petite with mixed yang — short, broken, boxy-fitted lines with bold asymmetric detail, color blocking, and contrasting mixes. Compact and animated with an edge, never long or draped.",
    prefer: ["cropped","color-block","asymmetrical","moto jacket","ankle boots","high-waisted","bold print","geometric","mini skirt","cropped jacket","graphic","two-tone","chunky boots","mixed print","contrast trim","zip detail","short shorts","statement sneaker"],
    avoid: ["maxi","floor-length","draped","flowy","oversized","longline","dainty","plain","ruffled","ethereal","slouchy","shapeless","ornate","sweeping","monochrome column","delicate","matched set","soft drape"],
  },
  "gamine": {
    rules: "Gamines are compact and crisply yang in miniature — short, fitted, sharply defined small-scale pieces with high necklines and precise detail. Clean, snappy, and compact; nothing long, loose, or flowing.",
    prefer: ["cropped","fitted","mini skirt","high neckline","mock neck","button-front","short jacket","slim-fit","ankle pants","crisp shirt","collared","capri","shift dress","peter pan blouse","ballet flat","cardigan","pocket detail","skinny belt"],
    avoid: ["oversized","longline","maxi","draped","flowy","baggy","slouchy","ruffle","ornate","wide-leg","dramatic","shapeless","heavy","plunging","sweeping","unconstructed","voluminous","long cardigan"],
  },
  "soft-gamine": {
    rules: "Soft Gamines are petite yin-yang — small fitted pieces with rounded, playful detail: bows, scallops, and soft collars on cropped compact shapes. Cute and polished in miniature, never sharp, oversized, or severe.",
    prefer: ["peter pan collar","bow detail","scalloped","cardigan","a-line","ballet flats","puff sleeve","fitted","dainty jewelry","ankle-strap","rounded toe","skater skirt","short jacket","cropped cardigan","ruffle trim","heart neckline","twinset","mini"],
    avoid: ["oversized","severe","sharp","longline","floor-length","maxi","slouchy","stiff","angular","dramatic","heavy","shapeless","plunging","edgy","unconstructed","boxy","wide-leg","structured shoulder"],
  },
  "theatrical-romantic": {
    rules: "Theatrical Romantics are soft yin with a slight yang undercurrent — fitted hourglass shapes with ornate small-scale detail, waist emphasis, and delicate jewelry. Curved and decorated, but light and precise rather than lushly oversized.",
    prefer: ["fitted bodice","peplum","sweetheart neckline","lace trim","ornate","ruched","kitten heel","delicate jewelry","waist-cinching","embellished","scalloped","tulip skirt","sheer panel","dainty","wrap dress","bow detail","off-shoulder","fitted cardigan"],
    avoid: ["oversized","boxy","shapeless","chunky","stiff","unconstructed","slouchy","severe","baggy","menswear","longline","plain","minimalist","heavy","square neck","drop shoulder","utilitarian","straight-leg"],
  },
  "romantic": {
    rules: "Romantics are lush, soft yin — rounded hourglass silhouettes with draped, waist-emphasizing fits and ornate soft detail. Everything should curve and flow around the body; anything stiff, sharp, or boxy fights the type.",
    prefer: ["draped","wrap","sweetheart neckline","ruched","lace","ruffle","fitted","waist-cinching","flowy","peplum","off-shoulder","kitten heel","ornate","curved seam","silk","bias-cut","soft knit","bodycon dress"],
    avoid: ["stiff","boxy","oversized","sharp shoulder","severe","structured","angular","chunky","shapeless","menswear-inspired","tailored","high-neck","baggy","geometric","minimalist","square","drop shoulder","straight-cut"],
  },
};

/* John Kitchener's 7 style essences (truthisbeauty, stylist guides). */
export const ESSENCE_RULES: Record<string, StylingRule> = {
  "dramatic-essence": {
    rules: "Dramatic essence is theatrical yang: long, straight, stiff silhouettes with sharp angles, strong shoulders, and large-scale geometry. Go for bold, dark, intense pieces with asymmetry and one striking statement accessory rather than small or delicate details.",
    prefer: ["structured blazer","longline coat","oversized trench","wide-leg trousers","pointed-toe","stiletto","shoulder pads","asymmetric hem","geometric print","animal print","leopard print","patent leather","sculptural","architectural","statement earrings","maxi coat","sharp lapels","avant-garde"],
    avoid: ["ruffle","bow","scalloped","cropped","mini skirt","pastel","dainty","puff sleeve","polka dot","ditsy floral","kitten heel","delicate","distressed","slouchy","boho","lace trim"],
  },
  "gamine-essence": {
    rules: "Gamine essence is playful, compact yang: short, broken 'staccato' silhouettes with boyish tailoring, color- and pattern-blocking, and quirky details. Keep everything small-scale, fitted, and animated rather than long, flowing, or oversized.",
    prefer: ["cropped jacket","mini skirt","colorblock","graphic tee","biker jacket","dungarees","overalls","capri pants","cropped trousers","mary jane","loafers","ankle boots","oxford shirt","gingham","mod","peter pan collar","crossbody bag","bold stripe"],
    avoid: ["floor-length","maxi","draped","oversized","slouchy","longline","gown","bias cut","wrap dress","cowl neck","ruffle","sensual","pearls","bohemian","sweeping","waterfall"],
  },
  "natural-essence": {
    rules: "Natural essence is relaxed casual yang: long, loose, unstructured silhouettes in sturdy, textured, organic fabrics. Favor easy layering, earthy colors, denim and raw materials, and unpolished, functional pieces over tailored or refined ones.",
    prefer: ["denim","linen","chunky knit","boyfriend jeans","utility jacket","cargo","flannel","suede","oversized cardigan","slouchy","boho","tribal print","crochet","fringe","tote bag","corduroy","khaki","espadrille","leather sandals"],
    avoid: ["stiletto","tailored suit","bodycon","satin","sequin","ruffle","pencil skirt","fitted blazer","patent leather","dainty","pearl","clutch","embellished","pointed-toe","structured","polished"],
  },
  "romantic-essence": {
    rules: "Romantic essence is deep sensual yin: hourglass, curve-hugging silhouettes with draping, wrapping, and ruching. Choose tactile luxurious fabrics like silk and velvet, waist emphasis, large dreamy florals, and ornate glamorous details.",
    prefer: ["wrap dress","bodycon","ruched","draped","silk slip dress","velvet","off-shoulder","sweetheart neckline","corset","bias cut","floral print","stiletto","jeweled","lace-up","deep v-neck","gathered","mermaid skirt","chandelier earrings","fitted waist"],
    avoid: ["boxy","cropped","graphic tee","boyfriend","cargo","sneaker","structured blazer","geometric print","mod","oversized","distressed","gingham","peter pan collar","minimalist","stiff","straight-leg"],
  },
  "classic-essence": {
    rules: "Classic essence is balanced yin-yang: clean, slightly fitted 'squircle' silhouettes that are neither long nor short, neither stiff nor flowing. Favor timeless, symmetrical, refined pieces in premium fabrics with minimal detail and coordinated elegance.",
    prefer: ["trench coat","pencil skirt","tailored blazer","pearl","pumps","silk blouse","cashmere","tweed","houndstooth","a-line skirt","button-down","ballet flat","structured tote","navy blazer","pleated","sheath dress","pinstripe","loafers"],
    avoid: ["neon","distressed","ripped","cropped","oversized","graphic print","ruffle","sequin","platform","chunky","asymmetric","animal print","boho","fringe","tie-dye","logo","statement"],
  },
  "ingenue-essence": {
    rules: "Ingenue essence is decorative small-scale yin: compact, softly rounded silhouettes with abundant dainty trimmings like bows, scallops, and light lace. Keep everything petite, sweet, and youthful — small florals, pastels, and delicate vintage-style details.",
    prefer: ["bow","ruffle","scalloped","lace","peter pan collar","puff sleeve","babydoll dress","dainty jewelry","mary jane","eyelet","smocked","ditsy floral","pearl button","cropped cardigan","ribbon","charm bracelet","pastel","lace trim","ballet flat"],
    avoid: ["bodycon","stiletto","leather biker","oversized","maxi","asymmetric","geometric print","distressed","cargo","boxy","statement necklace","deep v-neck","snake print","patent leather","longline","wide-leg","biker jacket"],
  },
  "ethereal-essence": {
    rules: "Ethereal (angelic) essence is flowing ethereal yin: long, weightless S-curve silhouettes that move and flare, in sheer, translucent, or iridescent fabrics. Favor draping, webbing, fine gossamer textures, and mystical delicate pieces over anything stiff or structured.",
    prefer: ["floor-length","chiffon","sheer","organza","iridescent","draped","kimono","bell sleeve","flutter sleeve","cape","opal","moonstone","feather trim","tulle","palazzo pants","cowl neck","waterfall","hanky hem","gauze","flowing maxi"],
    avoid: ["structured","stiff","cropped","graphic tee","denim jacket","cargo","boxy","chunky sneaker","tweed","leather biker","bodycon","mini skirt","pencil skirt","stiletto","utility","heavy knit","platform boot"],
  },
};

/* Fashion aesthetics: consensus guidance from stylist guides and trend coverage. */
export const STYLE_RULES: Record<string, StylingRule> = {
  "old-money": {
    rules: "Quiet luxury: tailored neutrals in fine fabrics, with nothing loud. Cashmere, pleated trousers, crisp shirts, blazers and trench coats, finished with loafers, pearls and a structured leather bag. No logos, no trends.",
    prefer: ["cashmere","tailored","pleated trousers","blazer","trench","silk blouse","loafers","pearl","structured","polo","cable-knit","wool coat","ballet flats","sheath","button-up","camel coat","top-handle"],
    avoid: ["graphic tee","logo","neon","ripped","distressed","cargo","hoodie","sweatpants","platform","chunky sneakers","mesh","sequin","band tee","fishnet"],
  },
  "dark-academia": {
    rules: "Scholarly and a little vintage: tweed, wool and corduroy, turtlenecks under blazers, oxford shirts, sweater vests, plaid or pleated skirts, long coats, and oxfords or loafers with a leather satchel.",
    prefer: ["tweed","turtleneck","oxford","sweater vest","plaid","pleated","wool","corduroy","long coat","blazer","cardigan","loafers","mary jane","satchel","trench","cable-knit","knee-high boots","chelsea boots"],
    avoid: ["neon","graphic tee","hoodie","athletic","sneakers","linen shorts","cargo","sequin","bodysuit","crop","straw","flip"],
  },
  "cottagecore": {
    rules: "Pastoral romance: floral and gingham prairie dresses, puff sleeves, smocking, eyelet and lace collars, soft cardigans, mary janes or ballet flats, and a straw or woven bag.",
    prefer: ["floral","gingham","prairie","smocked","puff-sleeve","eyelet","lace","peter pan","cardigan","tiered","milkmaid","mary jane","ballet flats","straw","woven","linen","sundress","embroidered"],
    avoid: ["leather jacket","moto","combat boots","cargo","graphic tee","hoodie","sequin","bodycon","metallic","platform","mesh","biker","joggers"],
  },
  "coastal": {
    rules: "Breezy seaside ease: linen shirts and trousers, Breton stripes, chunky or cable knits, white or light jeans and wide-leg pants, with espadrilles, leather sandals and straw totes.",
    prefer: ["linen","striped","breton","boat-neck","cable-knit","wide-leg","straw","espadrille","sandals","button-up","drawstring","knit","shorts","white leather sneakers","woven","boat shoes","shirt dress"],
    avoid: ["leather jacket","combat boots","sequin","velvet","tweed","graphic tee","platform","mesh","studded","corset","heavy wool","chunky sneakers"],
  },
  "y2k": {
    rules: "Early-2000s playful: baby tees, mini skirts, low-rise or flared jeans, cargo pants, halter and corset tops, velour sets, platform shoes, little shoulder bags and tinted sunglasses.",
    prefer: ["baby tee","mini","low-rise","flared","flare","cargo","halter","corset","velour","platform","shoulder bag","baguette","butterfly","tinted","cropped","rhinestone","slip skirt","track jacket"],
    avoid: ["tweed","pearl","cable-knit","oxford","penny loafers","trench","long wool coat","pleated trousers","cashmere","sweater vest","midi skirt","ballet flats"],
  },
  "streetwear": {
    rules: "Oversized and urban: hoodies, graphic tees, cargo pants and baggy jeans, bomber and varsity jackets, statement sneakers, crossbody bags and caps.",
    prefer: ["oversized","hoodie","graphic tee","cargo","baggy","bomber","varsity","sneakers","high-top","chunky","crossbody","cap","track","puffer","parachute","skate","sweatshirt"],
    avoid: ["pencil skirt","pumps","kitten heels","pearl","tweed","silk blouse","sheath","ruffle","lace","peter pan","twinset","ballet flats","mary jane","polo"],
  },
  "minimalist": {
    rules: "Clean lines and quality basics in a tonal neutral palette: slip dresses, fine knits, straight or wide trousers, simple leather shoes and bags. No prints, logos or embellishment.",
    prefer: ["fine-knit","slip dress","camisole","straight-leg","wide-leg","trousers","shell","turtleneck","trench","mules","minimal","clean","tailored","column","merino","leather tote","crewneck"],
    avoid: ["graphic","logo","ruffle","sequin","fringe","floral","leopard","plaid","studded","patchwork","embroidered","puff-sleeve","beaded","tie-dye"],
  },
  "grunge": {
    rules: "90s grunge, from soft to punk: band and skull tees, flannel, mesh and fishnet, ripped or baggy jeans, plaid minis, slip and babydoll dresses, leather jackets, fishnet or ripped tights, chokers, chains and studs, with combat boots, platforms or worn-in high-tops.",
    prefer: ["flannel","band tee","band sweatshirt","graphic tee","skull","skeleton","ripped","distressed","slip dress","babydoll","leather jacket","faux leather","plaid","combat boots","chunky boots","platform boots","creepers","high-tops","thermal","mom jeans","baggy","cargo","moto","oversized","beanie","fishnet","mesh","velvet","choker","studded","spiked","chain","safety-pin","patch-covered","fingerless","corset","striped long-sleeve","platform mary janes"],
    avoid: ["pearl","tweed","polo","penny loafers","ballet flats","twinset","pussy-bow","sheath","pumps","kitten heels","boat shoes","cable-knit"],
  },
  "boho": {
    rules: "Free-spirited: flowy maxi dresses and skirts, peasant blouses, crochet, fringe, suede and embroidery, wide-leg linen, with western boots or sandals and woven bags.",
    prefer: ["maxi","peasant","crochet","fringe","suede","embroidered","tiered","wide-leg linen","flared","western boots","sandals","woven","straw","kimono","off-shoulder","patchwork","paisley","bell sleeves"],
    avoid: ["blazer","pencil skirt","pumps","pinstripe","tuxedo","sheath","structured","athletic","track","joggers","polo","oxford"],
  },
  "preppy": {
    rules: "Polished collegiate: polos, cable-knit sweaters, oxford shirts, pleated skirts, blazers, chinos and cardigans, with penny loafers, boat shoes and a top-handle bag.",
    prefer: ["polo","cable-knit","oxford","pleated","blazer","chinos","cardigan","penny loafers","boat shoes","top-handle","rugby","tennis skirt","sweater vest","plaid","cricket","navy blazer","saddle bag","headband"],
    avoid: ["ripped","band tee","combat boots","fishnet","mesh","studded","cargo","oversized hoodie","platform","grunge","bralette","corset"],
  },
  "athleisure": {
    rules: "Polished-sporty: leggings, matching knit or sweat sets, zip-ups and quarter-zips, bike shorts, sleek sneakers and belt bags. Put together, never gym-sloppy.",
    prefer: ["leggings","matching","set","zip-up","quarter-zip","half-zip","bike shorts","biker shorts","sneakers","belt bag","track","joggers","sports","ribbed","knit","windbreaker","puffer vest","fleece"],
    avoid: ["pumps","stiletto","pencil skirt","tweed","silk blouse","sequin","gown","ruffle","lace","kitten heels","mary jane","loafers"],
  },
  "feminine": {
    rules: "Soft and romantic: florals, ruffles, satin, lace trim, wrap and fit-and-flare dresses, puff sleeves and bows, with kitten heels or mary janes and delicate jewelry.",
    prefer: ["floral","ruffle","satin","lace","wrap","fit-and-flare","puff-sleeve","bow","pussy-bow","sweetheart","kitten","mary jane","delicate","silk","midi","slingback","pearl","tie-front"],
    avoid: ["cargo","combat boots","hoodie","graphic tee","joggers","oversized hoodie","biker","studded","ripped","chunky sneakers","utility","boxy"],
  },
};

/* Formality and comfort guidance per occasion. */
export const OCCASION_RULES: Record<string, StylingRule> = {
  "everyday": {
    rules: "Prioritize comfortable, easy casualwear — tees, jeans, sneakers, and soft layers you can live in all day. Formalwear, occasion pieces, and anything high-maintenance is off the table.",
    prefer: ["t-shirt","jeans","sneakers","cardigan","denim jacket","tote bag","leggings","pullover","flannel","knit","ankle boots","shirt dress","sweatshirt","canvas","crossbody bag","midi skirt","joggers","casual"],
    avoid: ["evening gown","stiletto heels","tuxedo","sequin dress","ball gown","cocktail dress","fascinator","opera gloves","cummerbund","satin gown","train","rhinestone","tailcoat","feather trim","pearl tiara","suit vest"],
  },
  "work": {
    rules: "Keep it polished and office-appropriate — blazers, trousers, blouses, and modest professional silhouettes with sensible shoes. Anything revealing, athletic, or overly casual reads unprofessional.",
    prefer: ["blazer","button-down","trousers","pencil skirt","loafers","sheath dress","pumps","cardigan","blouse","slacks","pointed-toe","structured tote","trench coat","knit top","tailored","belted","oxford shirt","midi skirt"],
    avoid: ["crop top","ripped jeans","leggings","hoodie","flip flops","tube top","mini skirt","distressed denim","sweatpants","cargo pants","strapless","backless","spaghetti strap","neon","sequin","fishnet","athletic shorts","running shoes"],
  },
  "date": {
    rules: "Dress to flatter with a step-up-from-everyday feel — slip and wrap dresses, satin, lace, and heeled or strappy shoes. Skip anything too corporate, athletic, or slouchy.",
    prefer: ["slip dress","satin","wrap dress","midi dress","strappy sandals","bodysuit","lace","silk camisole","statement earrings","mini dress","little black dress","heeled sandals","off-shoulder","v-neck","clutch","bodycon","draped","silk blouse"],
    avoid: ["sweatpants","hoodie","running shoes","joggers","track pants","gym shorts","windbreaker","fleece","fanny pack","suit jacket","pencil skirt","briefcase","button-down oxford","orthopedic sandals","cargo pants","backpack"],
  },
  "event": {
    rules: "Go full formal-occasion dressing — gowns, cocktail dresses, suiting, clutch bags, and heeled shoes in luxe fabrics. Casual and athletic pieces are out of place regardless of comfort.",
    prefer: ["gown","evening dress","cocktail dress","clutch","stiletto heels","satin","sequin","embellished","statement jewelry","floor-length","tuxedo","velvet","heeled sandals","formal","ball gown","chiffon","lace","shawl"],
    avoid: ["sneakers","jeans","hoodie","sweatpants","flip flops","t-shirt","backpack","cargo pants","leggings","denim jacket","baseball cap","joggers","canvas tote","graphic tee","running shoes","track pants","bucket hat"],
  },
  "weekend": {
    rules: "Dress relaxed and off-duty — soft knits, denim, sneakers, and slouchy layers built for ease. Tailoring, suiting, and structured or dressy pieces feel overdressed.",
    prefer: ["joggers","hoodie","sneakers","denim jacket","flannel","sweatshirt","leggings","t-shirt","cardigan","slides","baseball cap","jeans","pullover","fleece","shorts","loungewear","slouchy","knit dress"],
    avoid: ["blazer","pencil skirt","stiletto heels","evening gown","suit","cocktail dress","pumps","button-down shirt","slacks","sequin","tuxedo","waistcoat","silk blouse","tie","structured tote","pointed-toe heels"],
  },
};

/* ------------------------------------------------------------------ */
/* Vocabulary-aligned extras: synonyms of the researched words that    */
/* actually appear in formula garment names, so the scorer has         */
/* something to match. Merged into prefer/avoid by styleData.          */
/* ------------------------------------------------------------------ */

export const KIBBE_PREFER: Record<string, string[]> = {
  'dramatic': ['tailored', 'blazer', 'pointed', 'cigarette', 'column', 'structured', 'straight-leg', 'turtleneck', 'mock-neck'],
  'dramatic-classic': ['tailored', 'blazer', 'pencil skirt', 'sheath', 'trench', 'pointed', 'pumps', 'trousers', 'button-up', 'pearl'],
  'soft-dramatic': ['draped', 'cowl-neck', 'wide-leg', 'maxi', 'statement earrings', 'one-shoulder', 'off-shoulder', 'wrap', 'faux fur', 'stole'],
  'flamboyant-natural': ['oversized', 'boyfriend', 'wide-leg', 'cargo', 'utility jacket', 'flannel', 'sweatshirt', 'hoodie', 'tote', 'slouchy', 'chunky', 'layered'],
  'natural': ['relaxed', 'straight-leg', 'henley', 'cardigan', 'loafers', 'denim', 'tote', 'sneakers', 'sandals', 'corduroy', 'flannel'],
  'soft-natural': ['wrap dress', 'cardigan', 'belted', 'scoop', 'suede', 'linen', 'flowy', 'espadrille', 'ankle boots', 'soft'],
  'classic': ['blazer', 'pencil skirt', 'sheath', 'trench', 'straight-leg', 'trousers', 'pumps', 'loafers', 'ballet flats', 'pearl', 'cardigan', 'button-up', 'watch'],
  'soft-classic': ['a-line', 'cardigan', 'ballet flats', 'pearl', 'scoop', 'wrap', 'pleated', 'silk blouse', 'kitten', 'belted'],
  'flamboyant-gamine': ['cropped', 'mini', 'moto', 'ankle boots', 'graphic', 'biker', 'platform', 'high-top', 'ripped', 'chunky', 'boxy'],
  'gamine': ['cropped', 'fitted', 'mini', 'mock-neck', 'collared', 'cardigan', 'ballet flats', 'peter pan', 'oxford', 'pleated'],
  'soft-gamine': ['peter pan', 'pussy-bow', 'cardigan', 'a-line', 'ballet flats', 'puff-sleeve', 'fitted', 'mary jane', 'smocked', 'mini'],
  'theatrical-romantic': ['fitted', 'lace', 'ruffle', 'sweetheart', 'kitten', 'delicate', 'wrap', 'off-shoulder', 'pussy-bow', 'smocked'],
  'romantic': ['draped', 'wrap', 'sweetheart', 'ruffle', 'lace', 'fitted', 'off-shoulder', 'kitten', 'bias-cut', 'silk', 'satin', 'lace-trim'],
};

export const ESSENCE_PREFER: Record<string, string[]> = {
  'dramatic-essence': ['pointed', 'blazer', 'wide-leg', 'trench', 'one-shoulder', 'statement', 'leather', 'platform', 'metallic', 'tuxedo'],
  'gamine-essence': ['cropped', 'mini', 'mary jane', 'loafers', 'ankle boots', 'graphic', 'peter pan', 'crossbody', 'gingham', 'rugby', 'polo', 'sweater vest'],
  'natural-essence': ['denim', 'linen', 'chunky', 'cargo', 'flannel', 'suede', 'tote', 'corduroy', 'espadrille', 'utility jacket', 'oversized', 'hoodie', 'canvas', 'western boots', 'drawstring'],
  'romantic-essence': ['wrap', 'corset', 'sweetheart', 'off-shoulder', 'satin', 'silk', 'velvet', 'lace', 'floral', 'strappy', 'fit-and-flare', 'fitted'],
  'classic-essence': ['trench', 'pencil skirt', 'blazer', 'pearl', 'pumps', 'silk blouse', 'cashmere', 'tweed', 'a-line', 'ballet flat', 'loafers', 'structured', 'pleated', 'sheath', 'button-up'],
  'ingenue-essence': ['ruffle', 'lace', 'peter pan', 'puff-sleeve', 'mary jane', 'smocked', 'gingham', 'cardigan', 'ballet', 'floral', 'tie-front', 'tiered', 'pussy-bow'],
  'ethereal-essence': ['chiffon', 'sheer', 'cowl', 'maxi', 'flowy', 'bias-cut', 'cape', 'floor-length', 'wrap', 'lace', 'one-shoulder', 'tiered'],
};

export const OCCASION_PREFER: Record<string, string[]> = {
  'everyday': ['jeans', 'tee', 'sweater', 'sneakers', 'tote', 'cardigan', 'denim', 'canvas', 'sweatshirt'],
  'work': ['blazer', 'trousers', 'blouse', 'pumps', 'loafers', 'tote', 'pencil skirt', 'sheath', 'tailored', 'shirt', 'satchel', 'structured', 'cardigan'],
  'date': ['dress', 'satin', 'silk', 'heels', 'mini', 'slip', 'fitted', 'lace', 'little black dress', 'strappy', 'off-shoulder', 'mules'],
  'event': ['gown', 'dress', 'heels', 'clutch', 'satin', 'velvet', 'sequin', 'jumpsuit', 'metallic', 'tuxedo', 'strappy', 'pointed', 'faux fur'],
  'weekend': ['jeans', 'tee', 'sweater', 'sneakers', 'cardigan', 'denim', 'tote', 'henley', 'sweatshirt', 'espadrilles', 'canvas', 'sundress'],
};

export const AVOID_EXTRA: Record<string, string[]> = {
  'everyday': ['gown', 'tuxedo', 'sequin', 'stole'],
  'work': ['hoodie', 'sweatpants', 'mini', 'ripped', 'band tee', 'graphic tee', 'sequin', 'gown', 'halter', 'joggers', 'bodysuit', 'bralette', 'corset', 'sheer', 'mesh', 'lace bodysuit'],
  'date': ['hoodie', 'sweatpants', 'joggers', 'cargo', 'track', 'gown', 'fleece'],
  'event': ['jeans', 'sneakers', 'tee', 'hoodie', 'denim', 'cargo', 'joggers', 'sweatpants', 'canvas', 'bodysuit', 'bralette', 'corset', 'mesh'],
  'weekend': ['gown', 'tuxedo', 'sequin'],
};
