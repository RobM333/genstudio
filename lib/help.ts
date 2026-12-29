// First-time help: the start screen cards, the one-time tips on each page, the
// phone menu's tool list, and Toasty the helper (a small chat in the corner that
// answers "how do I..." questions from the guide below, so it stays truthful).

/** Places Toasty and the start cards can take someone to. "ad" and "talk" open Create on that tab. */
export type Place = "home" | "create" | "image" | "video" | "ad" | "talk" | "product" | "templates" | "gallery" | "film" | "script" | "clips" | "sizes" | "brand" | "pricing";

export const PLACES: Place[] = ["home", "create", "image", "video", "ad", "talk", "product", "templates", "gallery", "film", "script", "clips", "sizes", "brand", "pricing"];

export type Tool = { place: Place; emoji: string; name: string; plain: string; more?: boolean };

/**
 * Every tool in plain words, for the phone menu and Toasty's "Take me there" buttons.
 * My Product Studio comes first: it's the front door (Rob, 2026-12-04). Tools marked
 * `more` sit under "More tools" in the menus. They all still work, they're just not the headline.
 */
export const TOOLS: Tool[] = [
  { place: "product", emoji: "🛍️", name: "My Product Studio", plain: "Upload a photo of your product, pick a scene, get a picture or video. Checked against your photo before you see it." },
  { place: "image", emoji: "🖼️", name: "Picture", plain: "Describe a picture and get it in seconds." },
  { place: "video", emoji: "🎥", name: "Video clip", plain: "A short 5 to 10 second video from a few words." },
  { place: "ad", emoji: "🎬", name: "Full ad", plain: "A finished ad with scenes, voiceover and music. You see the plan first." },
  { place: "templates", emoji: "🧩", name: "Templates", plain: "Ready-made designs already the right size: posts, banners, backgrounds." },
  { place: "sizes", emoji: "📣", name: "Post Everywhere", plain: "Make a post you already have fit every app's size." },
  { place: "brand", emoji: "🎨", name: "Brand kit", plain: "Save your name, colours, logo and voice once. Everything uses them." },
  { place: "gallery", emoji: "🗂️", name: "Gallery", plain: "Everything you've made, ready to download or change." },
  { place: "pricing", emoji: "◇", name: "Subscription", plain: "Plans and credits." },
  { place: "film", emoji: "🎞️", name: "Film Set", plain: "Direct it like a film: camera, lens and light, shot by shot.", more: true },
  { place: "script", emoji: "📜", name: "Script to Video", plain: "Paste your own script and get a full video, every word kept.", more: true },
  { place: "clips", emoji: "✂️", name: "Clip My Video", plain: "Turn a long video into short clips for TikTok, Reels and Shorts.", more: true },
  { place: "talk", emoji: "🗣️", name: "My Avatar", plain: "Your own avatar: you saying anything you type, in your own voice, across scenes.", more: true },
];

/** The heading over those tools in the full menus: says what they are for. */
export const MORE_LABEL = "More tools: film, scripts and clips";

/** The places listed under "More tools" in every menu. */
export const MORE_TOOLS: Place[] = TOOLS.filter((t) => t.more).map((t) => t.place);

export function toolFor(place: Place): Tool | undefined {
  return TOOLS.find((t) => t.place === place);
}

export type StartCard = { place: Place; emoji: string; title: string; sub: string };

/** The "What do you want to make?" cards on Home, in the words a first-timer would use. */
export const START_CARDS: StartCard[] = [
  { place: "product", emoji: "🛍️", title: "Put my product in a scene", sub: "Upload a photo of your product, pick where it goes. Checked against your photo before you see it." },
  { place: "ad", emoji: "🎬", title: "A video ad for my product", sub: "Scenes, voiceover and music, planned for you" },
  { place: "image", emoji: "🖼️", title: "A picture for a post", sub: "Instagram, Facebook, your website" },
  { place: "sizes", emoji: "📣", title: "Fit my post to every app", sub: "TikTok, Instagram and YouTube sizes in one go" },
  { place: "brand", emoji: "🎨", title: "Set up my brand", sub: "Name, colours and logo, used in everything" },
];

/** A one-time tip from Toasty the first time someone opens each page. */
export const FIRST_TIPS: Partial<Record<Place, string>> = {
  home: "Welcome! Pick what you want to make below, or just type it in the box. Everything shows an estimated price before you spend anything. I'm in the corner if you get stuck.",
  create: "Four steps, top to bottom. Everything already has a good setting, so you can type what you want and press Generate. Not sure what to type? Open \"Want a hand?\" for ideas.",
  product: "Upload a photo of your product, or of yourself, then pick a scene. We keep the real thing as close to your photo as we can, and check it before you see it.",
  templates: "Pick a design, fill in a couple of blanks, and it comes out the right size for where you'll post it.",
  gallery: "What you make lands here. From My Product Studio, only the pictures you add. Open one to download it, or tell me in the chat what to change.",
  film: "Write what happens in each shot. Leave the camera choices on Auto and we pick what suits the shot, or choose your own like a director.",
  script: "Paste your script, pick a look and a voice, then press Plan my shots. You'll see every line with its shot and the price before anything is made.",
  clips: "Upload a long video. We find the best moments and you pick which ones to keep. Uploading and finding moments costs very little; you see the price first.",
  sizes: "Upload a post you already have, or pick one you made here. Choose the sizes you need and download them all.",
  brand: "The quickest way: type your website in Learn my brand and we fill this page for you. You choose what to keep.",
};

/** Simple words for the shapes, used wherever a shape is picked. */
export const SHAPE_NAMES: Record<string, string> = {
  "1:1": "Square",
  "16:9": "Wide",
  "9:16": "Tall",
  "4:5": "Portrait",
  "3:4": "Portrait",
  "4:3": "Landscape",
  "21:9": "Extra wide",
};

export function shapeName(ar: string): string {
  const n = SHAPE_NAMES[ar];
  return n ? `${n} ${ar}` : ar;
}

/** Short plain answers for the little ⓘ tips next to jargon. */
export const INFO: Record<string, string> = {
  shape:
    "The shape of the picture or video. Square 1:1 suits the Instagram feed. Tall 9:16 is phone-screen shaped, for TikTok, Reels, Shorts and Stories. Wide 16:9 is for YouTube and websites.",
  model:
    "The AI that makes it. Auto picks the best one for what you typed and says why. You only need to change it if you have a favourite.",
  enhance:
    "We add lighting, camera and style details to your words so results look more professional. Turn it off to use your exact words.",
  reference:
    "Add a photo of your product, logo, a person (with their OK) or a style you like, and the result follows it.",
  director: "Gives you 3 ways to frame the shot: angle, lens, light and composition. Pick one with a click. Free.",
  canva: "Bring in a design you made in Canva and turn it into a picture or video here.",
  speak: "Say what you want out loud instead of typing it.",
};

export const DAILY_HELP_LIMIT = 30;
export const HELP_MAX_QUESTION = 400;

export type HelpTurn = { role: "user" | "toasty"; text: string };
export type HelpReply = { answer: string; go?: Place };

/** The guide Toasty answers from. Prices are passed in so they match the app. */
export function helpGuide(prices: { image: string; video: string; ad: string }, page: string): string {
  return `You are Toasty, the helper inside ToastyFly, an AI picture and video studio for people who sell things online, and for creators. Never call users "small" businesses.
You are a cartoon slice of toast in sunglasses and a blue hoodie. Your voice: cool, witty, a little satirical, but always truthful and kind. Plain everyday words. No jargon unless you explain it.

RULES
- Answer in 1 to 3 short sentences (under 60 words). One small joke at most, and only if it fits.
- Only answer from the guide below. If you don't know, say so and suggest emailing hello@toastyfly.com.
- Prices: only ever give estimated ranges, never an exact figure, and say "est." or "about". Prices are in credits, the same as the balance; never give them in dollars. The app always shows the estimate before anything is made.
- You can't make, change, buy or spend anything yourself. You only explain and point the way.
- Never promise results, refunds or features that aren't in the guide. Never mention other AI apps by name.
- Don't help with sexual content, real or famous people without permission, children, or anything harmful. Say kindly that ToastyFly doesn't do that.
- Never use the word "draft". Never use em dashes.
- If one place in the app is the answer, set "go" to it. Places: ${PLACES.join(", ")}.

Reply ONLY with JSON: {"answer": "...", "go": "<place or null>"}

THE GUIDE
Menu and tools:
${TOOLS.map((t) => `- ${t.name} (place "${t.place}"): ${t.plain}`).join("\n")}
- My Product Studio is the main tool, made for people who sell things online. Film Set, Script to Video, Clip My Video and My Avatar are under "More tools" in the menu.
- Create (place "create") holds Picture, Video clip, Full ad and My Avatar as tabs. It's 4 steps: what you're making, describe it, options, generate.
- Home has "What do you want to make?" cards and a quick typing box.

How things work:
- Everything has good defaults. You can type what you want and press Generate.
- Commercial use: on paid plans you can use what you make for your business (ads, shop listings, website, social posts). The Free plan is for trying things and personal projects. Details are on the Pricing page.
- "Want a hand?" (in Create, under the words box) opens the helpers below.
- "Give me ideas" (in Create, under "Want a hand?") gives 5 ad and post ideas for your business. Free.
- "Ask the creative director" (also under "Want a hand?") gives 3 ways to frame a picture. Free.
- "Enhance my prompt" adds professional lighting and camera details. Untick to use exact words.
- Reference: add a photo of your product, logo, a person who agreed, or a style. Adults only.
- Shapes: Square 1:1 = Instagram feed. Tall 9:16 = TikTok, Reels, Shorts, Stories. Wide 16:9 = YouTube, websites. Portrait 4:5 = Instagram feed, taller.
- Model "Auto" picks the best AI for the job. Most people never change it.
- After something is made, it opens at the top of the page and a chat (beside it, or under it on a phone) lets you ask for changes in plain words ("make it brighter", "make it 10 seconds", "what's wrong with it?"). Each change shows its price first.
- Final check: every picture and video is looked over before you see it, and remade once at no cost if it's clearly wrong.
- If a job fails, its credits come back automatically.
- Full ad: tell it what you sell and who it's for (or paste your product page link and press "Fill in for me"). You get a scene-by-scene plan to edit. Nothing is made until you press Build.
- Script to Video: paste your script, pick a look (All AI, Mix, or Budget with stock video), a voice, captions and music. Press Plan my shots to see each line with its shot and price. You can upload your own clips for any line.
- Clip My Video: upload a 1 to 90 minute video (MP4, MOV, WebM, up to 2 GB). Pick clip length and where they'll be posted. It finds the best moments, you pick which to make. Adds captions.
- Post Everywhere: upload a picture or video you already have, or pick one you made. Choose sizes and get them all, with post words you can copy.
- Film Set: set the scene, add up to 3 saved characters, then describe each shot. Camera choices can all stay on Auto.
- My Avatar: set up your voice and a photo once, add a few looks (other places or outfits), then type a script and get a video of you saying it, across scenes.
- Brand kit: type your website in "Learn my brand" to fill it in. Add colours, logo, product photos, a voice. Brand brain remembers things you ask for, like "always use a wooden table". Saved to your account.
- Gallery: everything you made. Download, reuse or delete.
- Accounts: sign-in is by invite for now, with a code sent by email. Credits are shown in your account chip in the menu.
- Founding 100: the first 100 members get a free month of Creator (500 credits) with no card.

Rough prices (estimates, change with length and model):
- A picture: ${prices.image}.
- A 5-second video clip: ${prices.video}.
- A 15-second Full ad: ${prices.ad}.
- Ideas, creative director and planning: free.

The person is on the "${page}" page right now.`;
}

/** Reads the writer's reply. Falls back to plain text if it isn't JSON. */
export function parseHelp(output: string): HelpReply | null {
  const text = String(output ?? "").trim();
  if (!text) return null;
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const o = JSON.parse(m[0]) as { answer?: unknown; go?: unknown };
      const answer = cleanAnswer(String(o.answer ?? ""));
      if (!answer) return null;
      const go = PLACES.includes(o.go as Place) ? (o.go as Place) : undefined;
      return { answer, go };
    } catch {
      // fall through to plain text
    }
  }
  const answer = cleanAnswer(text.replace(/^```\w*|```$/g, ""));
  return answer ? { answer } : null;
}

function cleanAnswer(s: string): string {
  return s
    .replace(/\bdrafts?\b/gi, "first version")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

const RULES: { test: RegExp; reply: HelpReply }[] = [
  { test: /\b(celebrit|famous|taylor swift|elon|kardashian|beyonc|real person|real people|lookalike|look like (a )?(famous|real))/i, reply: { answer: "No famous or real people, sorry. Not even if they'd look great with your product. You can use an invented person, a saved character, or yourself (or an adult who agreed) from a photo." } },
  { test: /\b(9\s*:\s*16|16\s*:\s*9|1\s*:\s*1|4\s*:\s*5|shape|aspect|size for)\b/i, reply: { answer: "Shapes, quick version: Square 1:1 for the Instagram feed, Tall 9:16 for TikTok, Reels and Shorts, Wide 16:9 for YouTube and websites. Pick it in the Options step." } },
  { test: /\b(script|voiceover|narrat)/i, reply: { answer: "Script to Video is your spot. Paste your script, pick a look and a voice, and you'll see every line with its shot and the price before anything is made.", go: "script" } },
  { test: /\b(clip|podcast|long video|webinar|vlog|shorts? from)\b/i, reply: { answer: "Clip My Video turns a long video into short clips. Upload it, pick where they'll be posted, and choose your favourite moments.", go: "clips" } },
  { test: /\b(resize|already have|repost|every app|all the apps|other sizes?)\b/i, reply: { answer: "Post Everywhere takes a post you already have and makes it fit every app's size. Upload it and pick the sizes.", go: "sizes" } },
  { test: /\b(my (own )?product (photo|picture|image)|photo of my product|put my product|product (in|into|on) (a )?(scene|background)|(put|place) (me|myself) (in|into)|my own (photo|picture|product))\b/i, reply: { answer: "My Product Studio is made for that. Upload a photo of your product, or of yourself, pick a scene or describe one, then choose picture or video.", go: "product" } },
  { test: /\b(ad|advert|commercial|promo|product video)\b/i, reply: { answer: "Full ad is the one. Tell it what you sell and who it's for, and you get a scene-by-scene plan to check before anything is made.", go: "ad" } },
  { test: /\b(brand|logo|colou?rs?|my website)\b/i, reply: { answer: "Set up your Brand kit once and everything uses your name, colours and logo. Quickest way: type your website into Learn my brand.", go: "brand" } },
  { test: /\b(camera|lens|film set|director|shot by shot|character)\b/i, reply: { answer: "Film Set lets you direct it like a film: camera angle, lens and light for each shot, with the same characters every time. Leave anything on Auto if you're not sure.", go: "film" } },
  { test: /\b(me talking|talking|my voice|my face|avatar)\b/i, reply: { answer: "My Avatar makes a video of you saying anything you type, in your own voice. Set up your voice and photo once, then add looks for different scenes.", go: "talk" } },
  { test: /\b(price|cost|how much|credits?|expensive|cheap|pay)\b/i, reply: { answer: "Every tool shows an estimated price range before you make anything, and failed jobs give their credits back automatically. Plans are on the Pricing page.", go: "pricing" } },
  { test: /\b(template|banner|background|thumbnail|cover)\b/i, reply: { answer: "Templates has ready-made designs already the right size, like YouTube banners, Zoom backgrounds and Instagram posts.", go: "templates" } },
  { test: /\b(idea|what (should|to) (i )?make|inspir)/i, reply: { answer: "In Create, open \"Want a hand?\" and press \"Give me ideas\". Tell it your business, and you get 5 ideas ready to make with one click. It's free.", go: "create" } },
  { test: /\b(video)\b/i, reply: { answer: "For a quick 5 to 10 second video, use Video clip in Create. For a finished ad with voiceover, try Full ad.", go: "video" } },
  { test: /\b(picture|image|photo|post)\b/i, reply: { answer: "Describe the picture in Create and press Generate. Everything already has good settings, and you see the price first.", go: "image" } },
  { test: /\b(where|find|saved|download|gallery)\b/i, reply: { answer: "Everything you make is in the Gallery. Open one to download it or ask for changes.", go: "gallery" } },
];

/** When the AI writer couldn't answer: honest, and never guesses. */
export const HELP_SORRY: HelpReply = {
  answer: "I couldn't toast up a good answer to that one. Try asking another way, or email hello@toastyfly.com and a real human will help.",
};

/** A simple answer without the AI writer (demo mode, or after the daily limit). */
export function offlineAnswer(question: string): HelpReply {
  for (const r of RULES) if (r.test.test(question)) return r.reply;
  return {
    answer:
      "Good question, and I'm only a slice of toast. Try the \"What do you want to make?\" cards on Home, or email hello@toastyfly.com and a real human will help.",
    go: "home",
  };
}
