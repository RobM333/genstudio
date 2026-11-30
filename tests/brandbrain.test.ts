import assert from "node:assert/strict";
import { brandLine, brandVoiceLine, cleanBrand } from "../lib/brand";
import { addNote, cleanBrain, colorsFromPixels, EMPTY_BRAIN, noteChange, parseBrandGuess, readBrandPage, rememberWish, removeNote, skipTaste, tastesIn } from "../lib/brandbrain";

// "Remember" wishes from the chat.
assert.equal(rememberWish("remember: always show the product on a wooden table")?.note, "show the product on a wooden table");
assert.equal(rememberWish("Remember that I always want warm light")?.note, "warm light");
assert.equal(rememberWish("From now on, use warm light")?.note, "use warm light");
assert.equal(rememberWish("Always keep the logo top left")?.note, "keep the logo top left");
assert.equal(rememberWish("always"), null);
assert.equal(rememberWish("Remember the dog from before?"), null);
assert.equal(rememberWish("make it brighter"), null);
assert.equal(rememberWish("remember: ")?.ok, false);
assert.equal(rememberWish("remember: always make Taylor Swift hold it")?.ok ?? true, true); // the safety filter decides on names elsewhere; never crashes

// Tastes: offered once the same kind of change comes up on two different results.
assert.deepEqual(tastesIn("make it warmer and less busy"), ["warmer", "simpler"]);
let r = noteChange(EMPTY_BRAIN, "make it brighter", "a");
assert.equal(r.offer, undefined);
r = noteChange(r.brain, "brighter please", "a");
assert.equal(r.offer, undefined, "same result twice doesn't count");
r = noteChange(r.brain, "too dark", "b");
assert.equal(r.offer, "brighter");
assert.equal(noteChange(skipTaste(r.brain, "brighter"), "brighter", "c").offer, undefined, "never offered again after Don't ask again");
let b = addNote(r.brain, "bright, well-lit look", "learned", "brighter");
assert.equal(noteChange(b, "brighter", "c").offer, undefined, "already remembered");
b = addNote(b, "darker, moodier light", "learned", "moodier");
assert.deepEqual(b.notes.map((n) => n.text), ["darker, moodier light"], "an opposite taste replaces the old one");
b = addNote(b, "use warm light", "you");
assert.equal(removeNote(b, b.notes[1].id).notes.length, 1);
assert.deepEqual(cleanBrain({ notes: [{ id: "x", text: "hi", from: "hacker", taste: "nope" }, { text: "no id" }], tally: { brighter: ["a"], bad: ["b"] }, skipped: ["warmer", "zzz"] }), {
  notes: [{ id: "x", text: "hi", from: "you", at: 0, taste: undefined }],
  tally: { brighter: ["a"] },
  skipped: ["warmer"],
});

// The kit's words: notes go into picture prompts; who it's for and how it talks go to the writers.
const info = cleanBrand({ name: "Glow", colors: ["#d22328"], style: "clean", audience: "busy mums", tone: "warm and cheeky", avoid: "plastic", music: "calm acoustic", font: "bold", notes: ["use warm light", ""] });
assert.deepEqual(info, { name: "Glow", colors: ["#d22328"], style: "clean", audience: "busy mums", tone: "warm and cheeky", avoid: "plastic", music: "calm acoustic", font: "bold", notes: ["use warm light"] });
assert.equal(brandLine(info), "Brand name: Glow; brand colours: red; brand style: clean; always: use warm light");
assert.equal(brandVoiceLine(info), "it is for busy mums; it talks like this: warm and cheeky; never say or show: plastic");
assert.equal(cleanBrand({ font: "comic sans" }), undefined);

// Reading a website.
const site = readBrandPage(
  `<html><head><title>Glow Candles | Handmade soy candles</title><meta name="theme-color" content="#E85D2A"><meta name="description" content="Hand-poured soy candles &amp; more."><style>body{color:#222;background:#fff} .a{color:#1f6feb} .b{color:#1e6eea} .c{background:#1f6feb}</style><link rel="icon" href="/logo.png"></head><body><nav><a>Home</a></nav><h1>Light up slow evenings</h1><p>Made in small batches.</p><script>var x="#ff00ff"</script></body></html>`,
  "https://glow.example/",
);
assert.equal(site.name, "Glow Candles");
assert.equal(site.description, "Hand-poured soy candles & more.");
assert.deepEqual(site.colors, ["#e85d2a", "#1f6feb"]);
assert.equal(site.logo, "https://glow.example/logo.png");
assert.ok(site.text.includes("Light up slow evenings") && !site.text.includes("Home"));
assert.deepEqual(parseBrandGuess('Sure! {"business":"soy candles","style":"warm cosy light","tone":"","audience":"home lovers","music":"soft piano","extra":"x"}'), {
  business: "soy candles",
  style: "warm cosy light",
  audience: "home lovers",
  music: "soft piano",
});
assert.equal(parseBrandGuess("no json"), null);

// Colours from a logo's pixels: greys, white, black and see-through are skipped.
assert.deepEqual(colorsFromPixels([255, 0, 0, 255, 250, 5, 5, 255, 255, 255, 255, 255, 0, 0, 255, 255, 0, 0, 0, 255, 0, 200, 0, 0]), ["#ff0000", "#0000ff"]);
console.log("brand brain tests passed");
