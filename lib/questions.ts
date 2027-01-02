// Plain answers to what people ask about ToastyFly, for the public /questions
// page and /llms.txt (the summary AI assistants can read). Each answer makes
// sense on its own, because search engines and assistants often quote just one.
//
// Same honesty rules as lib/seoPages.ts. Prices come from the founding offer's
// own words, which are public already and say they are estimates.

import { BRAND_NAME } from "./appBrand";
import { OFFER, TOTAL_SPOTS } from "./founding";
import { FREE_MONTH_MAKES, foundingPriceShort } from "./foundingOffer";

export type Question = { q: string; a: string };

/** What it is, in two sentences. */
export const SUMMARY = `${BRAND_NAME} is a website for making AI images, videos and ads, built for online sellers, small businesses and content creators. Its main tool, My Product Studio, turns a phone photo of a product into pictures and short videos, and compares each picture with the original photo before showing it.`;

export const QUESTION_GROUPS: { title: string; items: Question[] }[] = [
  {
    title: `About ${BRAND_NAME}`,
    items: [
      { q: `What is ${BRAND_NAME}?`, a: SUMMARY },
      {
        q: `Who is ${BRAND_NAME} for?`,
        a: "People who sell things online, small businesses that need pictures and ads, and creators who post on TikTok, Instagram and YouTube. You don't need design or editing skills.",
      },
      {
        q: `What can I make with ${BRAND_NAME}?`,
        a: "Product photos in new scenes, pictures for posts, video clips of 5 to 10 seconds, full video ads with scenes, voiceover and music, videos from your own script, and short captioned clips cut from a long video. Post Everywhere then fits a post to each app's size.",
      },
      {
        q: `What makes ${BRAND_NAME} different?`,
        a: "Three things. Every result gets a final check before you see it, and product pictures are also compared with your own photo. If it's still not right, you can ask for a free remake within a day, up to a monthly allowance. And every job shows an estimated price before anything is made.",
      },
    ],
  },
  {
    title: "Price and getting in",
    items: [
      {
        q: `Can I use ${BRAND_NAME} today?`,
        a: `${BRAND_NAME} is invite only for now. You can claim a founding spot on the website, and we email you when yours is ready.`,
      },
      {
        q: `How much does ${BRAND_NAME} cost?`,
        a: `The first ${TOTAL_SPOTS} founding members get ${OFFER.freeMonths} month free, with ${OFFER.freeCredits} credits to create with and no card needed. That makes ${FREE_MONTH_MAKES}. After that the planned founding price is ${foundingPriceShort("creator")}, or ${foundingPriceShort("pro")}. These are estimates, and we confirm the exact price before anyone pays.`,
      },
      {
        q: "How do credits work?",
        a: "Each picture or video uses some credits, and you see the estimated amount before it's made. Jobs that fail are refunded automatically, and unused credits roll over for a month.",
      },
    ],
  },
  {
    title: "Making product photos and ads",
    items: [
      {
        q: "How do I turn a phone photo into a product photo with AI?",
        a: "Take a clear, sharp photo near a window with a plain background. Upload it to My Product Studio, pick a scene such as a marble kitchen counter or a clean studio shot, check the estimated price, and make it. You can also see 4 looks first and pick a favourite.",
      },
      {
        q: "What should I look for in an AI tool for product photos?",
        a: "Check four things: does it start from your real product photo, does your product still look like itself afterwards (labels, colours and shape), do you know the price before you make something, and what happens when a result is wrong. Try any tool with a product that has small text on it, because that is where AI slips most often.",
      },
      {
        q: "Will AI change how my product looks?",
        a: `It can. AI sometimes gets small details wrong, such as tiny text on a label. ${BRAND_NAME} compares each product picture with your photo and remakes it if something clear is off, but you should still look closely before you publish.`,
      },
      {
        q: "Can I use AI product photos on online marketplaces?",
        a: "Often for extra pictures, but the rules differ. Etsy, for example, asks for at least one unedited photo of the actual item in most listings, as we read its rules in January 2027. Check each marketplace's own policy before you list.",
      },
      {
        q: "Can I use what I make in ads and posts?",
        a: "Yes, you can use it commercially, subject to our Terms. Check each result before you publish it, and only upload photos you have the right to use.",
      },
    ],
  },
];

export const ALL_QUESTIONS: Question[] = QUESTION_GROUPS.flatMap((g) => g.items);
