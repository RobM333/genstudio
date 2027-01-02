// Public pages for people searching by topic ("AI product photos") rather than
// by name. Words only: components/TopicPage.tsx draws them.
//
// Keep these honest, same rules as the landing page: only things the app really
// does, prices are estimates, no "perfect", no other companies' names, and never
// say the examples came from an uploaded photo (they were made from words).

export type TopicPage = {
  path: string;
  /** Short name for links. */
  name: string;
  title: string;
  description: string;
  kicker: string;
  h1: string;
  h1em: string;
  lede: string;
  /** Files in public/showcase that are on the landing wall. The first is the big one. */
  examples: string[];
  stepsTitle: string;
  steps: { title: string; text: string }[];
  pointsTitle: string;
  points: { title: string; text: string }[];
  faq: { q: string; a: string }[];
};

const INVITE = {
  q: "Can I use it today?",
  a: "ToastyFly is invite only for now. Claim a founding spot and we email you when yours is ready. Founding members get one month of the Creator plan free, with no card needed.",
};
const USE = {
  q: "Can I use what I make in ads and posts?",
  a: "Yes, you can use it commercially, subject to our Terms. Check each result before you publish it, and only upload photos you have the right to use.",
};

export const SEO_PAGES: TopicPage[] = [
  {
    path: "/ai-product-photos",
    name: "AI product photos",
    title: "AI product photos for online sellers · ToastyFly",
    description: "Turn a phone photo of your product into pictures for your shop, Instagram and ads. Each one is compared with your own photo before you see it.",
    kicker: "My Product Studio",
    h1: "AI product photos",
    h1em: "from one phone photo",
    lede: "Upload a photo of the thing you sell, pick a scene, and get a picture ready for your shop or your next post. No studio, no props.",
    examples: ["product-hero", "lifestyle", "instagram-portrait", "instagram-post"],
    stepsTitle: "How to make a product photo with AI",
    steps: [
      { title: "Upload a photo of your product", text: "A phone photo is fine. Near a window with a plain background works best." },
      { title: "Pick a scene", text: "A marble kitchen counter, a beach at sunset, a clean studio shot, or describe your own." },
      { title: "See the estimated price, then make it", text: "Go straight to one picture, or see 4 looks and pick a favourite." },
    ],
    pointsTitle: "Made for people who sell things",
    points: [
      { title: "Compared with your real product", text: "The result is checked against your own photo. If something clear is off, like a changed label, we remake it before you see it." },
      { title: "The right shape for each place", text: "Square for an Instagram post, tall for TikTok and Reels, wide for YouTube and websites." },
      { title: "Not right? The remake is free", text: "Tap thumbs down and say what's wrong, within a day, up to a monthly allowance." },
      { title: "Turn it into a video", text: "The same product photo can become a short video clip too." },
    ],
    faq: [
      { q: "Will my product look the same?", a: "We keep it as close to your photo as we can and check it before you see it. AI can still get small details wrong, such as tiny text on a label, so look closely before you publish." },
      { q: "Do I need a good camera?", a: "No. A clear, sharp phone photo is enough. Our free checklist shows the 5 phone photos every product needs." },
      { q: "Can I use these for an online shop or marketplace?", a: "They're made for shop pages, posts and ads. Some marketplaces have their own rules about main listing photos and AI pictures, so check those first." },
      USE,
      INVITE,
    ],
  },
  {
    path: "/ai-product-photos-for-etsy",
    name: "AI product photos for Etsy",
    title: "AI product photos for Etsy sellers · ToastyFly",
    description: "How Etsy sellers can use AI product photos: which pictures AI can help with, which one must stay a real photo, and how to make them from a phone photo.",
    kicker: "For Etsy sellers",
    h1: "AI product photos",
    h1em: "for Etsy sellers",
    lede: "Keep one real, unedited photo of your item in every listing. Then use AI for the extra pictures: your item in a room, on a table or in a gift scene, made from a phone photo.",
    examples: ["lifestyle", "product-hero", "instagram-post", "instagram-portrait"],
    stepsTitle: "How to add AI pictures to an Etsy listing",
    steps: [
      { title: "Take one real photo first", text: "The actual item, in a real place, with no edits. Etsy asks for at least one of these in most listings." },
      { title: "Make the extra pictures from it", text: "Upload a phone photo to My Product Studio, pick a scene, and see the estimated price before anything is made." },
      { title: "Compare each one with your item", text: "Use only the pictures that show what the buyer will really get: the right colour, size, parts and label." },
    ],
    pointsTitle: "Where AI pictures help a small shop",
    points: [
      { title: "Showing it in use", text: "A mug on a breakfast table or a print on a wall helps people picture it at home." },
      { title: "Seasonal scenes", text: "The same item in a winter, spring or gift setting, without buying props." },
      { title: "Posts that bring people to your shop", text: "Tall for TikTok and Reels, square for an Instagram post, wide for a banner." },
      { title: "Compared with your real product", text: "ToastyFly checks the result against your own photo. If something clear is off, like a changed label, we remake it before you see it." },
    ],
    faq: [
      { q: "Does Etsy allow AI product photos?", a: "For extra pictures, yes, as long as they accurately show what the buyer will receive. Most listings also need at least one unedited photo of the actual item against a real background. That is how we read Etsy's rules in January 2027. They changed in late 2026 and may change again, so check Etsy's own policy before you list." },
      { q: "Does the real photo have to be the first picture?", a: "No. Etsy says it can be anywhere in the listing, and one is enough even if the item comes in several versions." },
      { q: "Do I have to say a picture was made with AI?", a: "Etsy was recommending it rather than requiring it when we checked in January 2027. We think it's a good habit: a short line in the description keeps buyers' trust." },
      { q: "Will my product look the same?", a: "We keep it as close to your photo as we can and check it before you see it. AI can still get small details wrong, such as tiny text or a fine pattern, so look closely before you list it." },
      { q: "Is ToastyFly connected to Etsy?", a: "No. ToastyFly is separate from Etsy and isn't endorsed by it. You download your pictures and add them to your listing yourself." },
      USE,
      INVITE,
    ],
  },
  {
    path: "/ai-video-ads",
    name: "AI video ads",
    title: "AI video ads for small businesses · ToastyFly",
    description: "Make a video ad from a few words or a product photo: scenes, voiceover and music, with the plan and an estimated price shown first.",
    kicker: "Video clips and full ads",
    h1: "AI video ads",
    h1em: "for small businesses",
    lede: "Describe what you sell and get a short clip, or a full ad with scenes, a voiceover and music. For a full ad, you see the plan before anything is made.",
    examples: ["reveal", "product-hero", "ugc", "vertical-video"],
    stepsTitle: "How to make a video ad with AI",
    steps: [
      { title: "Say what the ad is for", text: "Type it in plain words, and add your product photo or logo if you want it in the ad." },
      { title: "Check the plan", text: "For a full ad, you see the scenes and the voiceover words first, and you can change them." },
      { title: "See the estimated price, then make it", text: "Afterwards, ask for changes in plain words." },
    ],
    pointsTitle: "What you get",
    points: [
      { title: "A short clip or a full ad", text: "A 5 to 10 second clip for a quick post, or a longer ad made of several scenes." },
      { title: "Voiceover and music", text: "A full ad comes with both, so you don't need to record anything." },
      { title: "Sized for each app", text: "Tall for TikTok, Reels and Shorts, wide for YouTube. Post Everywhere helps you fit one post to the others." },
      { title: "Your brand, saved once", text: "Keep your name, colours, logo and voice in your Brand kit and use them in what you make." },
    ],
    faq: [
      { q: "Do I need to know how to edit video?", a: "No. You describe the ad, check the plan and ask for changes in plain words." },
      { q: "How much does a video ad cost?", a: "It depends on the length and quality you choose. Every job shows an estimated price before anything is made, and jobs that fail are refunded automatically." },
      { q: "Can I use my own script?", a: "Yes. Script to Video turns your own words into a full video with a voice and a shot for each line." },
      USE,
      INVITE,
    ],
  },
  {
    path: "/ai-tools-for-creators",
    name: "AI tools for creators",
    title: "AI content tools for creators · ToastyFly",
    description: "AI images, videos, thumbnails and captioned clips for TikTok, Instagram and YouTube creators, in one place, with estimated prices shown first.",
    kicker: "For creators",
    h1: "AI tools for creators",
    h1em: "in one place",
    lede: "Make pictures, videos, thumbnails and short clips, then fit them to TikTok, Instagram and YouTube without jumping between apps.",
    examples: ["thumbnail", "rocket", "instagram-post", "youtube-intro"],
    stepsTitle: "How it works",
    steps: [
      { title: "Describe it, or pick a template", text: "Thumbnails, posts, stories and banners come out at the right size." },
      { title: "See the estimated price, then make it", text: "Every result gets a final check before it reaches you." },
      { title: "Fit it to every app", text: "Turn one post into the sizes you need with Post Everywhere." },
    ],
    pointsTitle: "What creators can make",
    points: [
      { title: "AI images and thumbnails", text: "From a few words, or from a template with a blank or two to fill in." },
      { title: "AI video clips", text: "Short clips for Reels, Shorts and TikTok." },
      { title: "Videos from your own script", text: "Paste your script and get a full video, every word kept." },
      { title: "Short clips from long videos", text: "Upload a long video, pick the best moments, and get tall clips with captions." },
    ],
    faq: [
      { q: "Do I need design or editing skills?", a: "No. You type what you want, check the options and ask for changes in plain words." },
      { q: "Which apps are the sizes for?", a: "TikTok, Instagram, YouTube, Facebook and LinkedIn, plus Zoom and Teams backgrounds." },
      { q: "What if I don't like the result?", a: "Tap thumbs down and say what's wrong. The remake is free within a day, up to a monthly allowance." },
      USE,
      INVITE,
    ],
  },
];

export function topicPage(path: string): TopicPage {
  const page = SEO_PAGES.find((p) => p.path === path);
  if (!page) throw new Error(`No topic page at ${path}`);
  return page;
}
