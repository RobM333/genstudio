import assert from "node:assert/strict";
import { FIRST_TIPS, helpGuide, MORE_TOOLS, offlineAnswer, parseHelp, PLACES, shapeName, START_CARDS, TOOLS } from "../lib/help";

// The writer's JSON is read, and a place it doesn't know is dropped
assert.deepEqual(parseHelp('{"answer":"Use Script to Video.","go":"script"}'), { answer: "Use Script to Video.", go: "script" });
assert.deepEqual(parseHelp('Sure! {"answer":"Hi","go":"moon"}'), { answer: "Hi", go: undefined });
assert.equal(parseHelp('```json\n{"answer":"Ok","go":null}\n```')?.answer, "Ok");
assert.equal(parseHelp("Plain words back")?.answer, "Plain words back");
assert.equal(parseHelp(""), null);
// Rob's rule: no "draft" wording
assert.ok(!/draft/i.test(parseHelp('{"answer":"Make a draft first"}')!.answer));

// Without the writer, simple rules still point the right way
assert.equal(offlineAnswer("I want to turn my podcast into reels").go, "clips");
assert.equal(offlineAnswer("paste my script").go, "script");
assert.equal(offlineAnswer("make an ad for my candle shop").go, "ad");
assert.equal(offlineAnswer("resize my post for every app").go, "sizes");
assert.equal(offlineAnswer("Can I upload a photo of my product and put my product in a scene?").go, "product");
assert.ok(START_CARDS.some((c) => c.place === "product"));
assert.match(offlineAnswer("what does 9:16 mean").answer, /Tall 9:16/);
assert.equal(offlineAnswer("how much does it cost").go, "pricing");
assert.ok(offlineAnswer("zzz").answer.includes("hello@toastyfly.com"));

// Every card and tool goes somewhere real
for (const c of START_CARDS) assert.ok(PLACES.includes(c.place));
for (const t of TOOLS) assert.ok(PLACES.includes(t.place));
for (const k of Object.keys(FIRST_TIPS)) assert.ok(PLACES.includes(k as never));
assert.equal(START_CARDS.length, 5);

// My Product Studio is the front door: first card, first tool; the extras sit under "More tools" but are still there.
assert.equal(START_CARDS[0].place, "product");
assert.equal(TOOLS[0].place, "product");
assert.deepEqual(MORE_TOOLS, ["film", "script", "clips", "talk"]);
for (const p of MORE_TOOLS) assert.ok(!START_CARDS.some((c) => c.place === p));

// Shapes get plain names
assert.equal(shapeName("9:16"), "Tall 9:16");
assert.equal(shapeName("1:1"), "Square 1:1");
assert.equal(shapeName("7:3"), "7:3");

// The guide carries the price ranges and the rules
const g = helpGuide({ image: "about 1 to 15 credits", video: "about 20 to 40 credits", ad: "about 95 to 110 credits" }, "home");
assert.match(g, /estimated ranges/);
assert.match(g, /95 to 110 credits/);
assert.match(g, /Never use the word "draft"/);

console.log("help tests passed");
assert.match(offlineAnswer("Can you make a video of Taylor Swift holding my product?").answer, /No famous or real people/);
