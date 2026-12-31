/** Password generator + strength estimate. Uses only the CSPRNG in crypto.ts (rejection-sampled, unbiased). */
import { randomInt } from "./crypto";

const WORDS_RAW = `able acid aged also area army away baby back ball band bank base bath bear beat bell belt best bird blow blue boat body bone book boot born boss both bowl bulk burn bush busy cake calm came camp card care cart case cash cast cell chip city clay club coal coat code cold cook cool cope copy core corn cost crew crop dark data dawn deal dear deep deer desk dial diet dish disk dock door dose down draw drop drum duck dust duty each earn ease east easy edge else epic even ever exit face fact fair fall farm fast fate fear feed feel file fill film find fine fire firm fish flag flat flow folk food foot ford form fort four free frog fuel full fund gain game gate gear gift girl glad glow goal gold golf good grab gray grew grid grow gulf hair half hall hand hang hard harm head heat held help herb hero high hill hint hold hole holy home hook hope horn host hour huge hunt idea inch into iron item jazz join joke jump jury just keen keep kept kick kind king kite knee knot know lake lamp land lane last late lawn lead leaf lean left lens life lift like lily lime line link lion list live load loan lock loft long look loop lord lose loud love luck lung made mail main make mall many mark mask mass meal meat melt menu mild milk mill mind mint miss mode mood moon more most move much myth nail name navy near neat neck need nest news next nice nine node noon norm nose note oval oven over pace pack page pain pair palm park part pass past path peak pear pick pile pine pink pipe plan play plot plug plus poem poet pole pond pool port pose post pour pull pump pure push race rail rain rank rare rate read real rely rent rest rice rich ride ring rise risk road rock role roof room root rope rose ruby rule rush safe sail salt same sand save seal seat seed seek self sell send ship shoe shop shot show side sign silk sing site size skin slow snow soap sock soft soil sold sole song soon sort soul soup spin spot star stay stem step stir stop suit sure swim tail take tale talk tall tank tape task taxi team tear tell tent term test text than tide tile time tiny tone tool tour town tree trip true tube tune turn twin type unit upon used user vast verb very view vine visa void vote wage wait wake walk wall warm wave weak wear week well west wide wild will wind wine wing wire wise wish wolf wood wool word work yard yarn year yoga zero zinc zone amber apple arrow aspen bacon badge basil beach berry blaze bloom brave bread brick brook brush cabin candy canoe cedar chalk charm chess chief cider civic cliff clock cloud coast cobra comet coral crane creek crisp crown curry daisy dance delta denim depot diary disco dough dream drift eagle earth elbow ember fable fairy feast fence ferry fiber field flame flute focus forge frost fruit gecko ghost giant globe glove grain grape grass gravy guava habit happy harbor hazel heart honey horse hotel house igloo image ivory jelly jewel judge juice kayak koala label lemon level light lilac linen llama lodge lotus lucky lunar mango maple march medal melon metal mocha model money motor mount mouse music noble north novel ocean olive onion opera orbit otter owner paint panda paper party pasta patio peach pearl pedal penny piano pilot pizza plaza poppy pouch prism prize proud pulse quail quest quiet quilt radar radio raven razor relay ridge river robin rover royal rumba salad sauce scarf scout shark shell shore sight skate slope smile smoke snack solar sonic space spark spice spoon sport squid stamp steam stone storm story sugar sunny swift table tango tiger toast topaz torch tower trail train tulip ultra uncle union urban valid value vapor vault velvet video vivid vocal voice wagon watch water whale wheat wheel woods world yacht yeast young zebra`;
export const WORDS = Array.from(new Set(WORDS_RAW.split(/\s+/).filter(Boolean)));

export type GenMode = "random" | "memorable" | "pin";
export type GenOpts = { mode: GenMode; length: number; digits: boolean; symbols: boolean; words: number; separator: string; capitalize: boolean };
export const DEFAULT_GEN: GenOpts = { mode: "random", length: 20, digits: true, symbols: true, words: 5, separator: "-", capitalize: true };

const LOWER = "abcdefghijkmnopqrstuvwxyz"; // no l
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I, O
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*-_=+?";

const pick = (s: string) => s[randomInt(s.length)];

function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function generate(o: GenOpts): string {
  if (o.mode === "pin") {
    let s = "";
    for (let i = 0; i < Math.max(4, Math.min(12, o.length)); i++) s += String(randomInt(10));
    return s;
  }
  if (o.mode === "memorable") {
    const n = Math.max(3, Math.min(8, o.words));
    const parts = Array.from({ length: n }, () => {
      const w = WORDS[randomInt(WORDS.length)];
      return o.capitalize ? w[0].toUpperCase() + w.slice(1) : w;
    });
    if (o.digits) parts[randomInt(n)] += String(randomInt(10));
    let s = parts.join(o.separator);
    if (o.symbols) s += pick(SYMBOLS);
    return s;
  }
  const len = Math.max(8, Math.min(64, o.length));
  const pool = LOWER + UPPER + (o.digits ? DIGITS : "") + (o.symbols ? SYMBOLS : "");
  // guarantee at least one of each enabled class
  const req = [pick(LOWER), pick(UPPER), ...(o.digits ? [pick(DIGITS)] : []), ...(o.symbols ? [pick(SYMBOLS)] : [])];
  const rest = Array.from({ length: len - req.length }, () => pick(pool));
  return shuffle([...req, ...rest]).join("");
}

/** Entropy of a generated password, in bits (exact for our generator). */
export function generatedBits(o: GenOpts): number {
  if (o.mode === "pin") return Math.max(4, Math.min(12, o.length)) * Math.log2(10);
  if (o.mode === "memorable") {
    const n = Math.max(3, Math.min(8, o.words));
    return n * Math.log2(WORDS.length) + (o.digits ? Math.log2(10 * n) : 0) + (o.symbols ? Math.log2(SYMBOLS.length) : 0);
  }
  const pool = LOWER.length + UPPER.length + (o.digits ? DIGITS.length : 0) + (o.symbols ? SYMBOLS.length : 0);
  return Math.max(8, Math.min(64, o.length)) * Math.log2(pool) - 2;
}

const COMMON = new Set(
  "password pass 123456 12345678 123456789 qwerty abc123 111111 iloveyou admin welcome letmein monkey dragon football baseball sunshine princess master login passw0rd password1 qwerty123 1q2w3e4r zaq12wsx trustno1 starwars whatever shadow superman michael qwertyuiop asdf asdfgh asdfghjkl zxcvbnm abcdef abcd1234 changeme secret hello freedom computer internet google india cricket".split(" "),
);

const WORD_SET = new Set(WORDS);

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: "Very weak" | "Weak" | "Fair" | "Good" | "Excellent"; bits: number };

/** Heuristic strength for user-typed passwords (penalises common words, repeats and sequences). */
export function strength(pw: string | undefined): Strength {
  const p = pw ?? "";
  if (!p) return { score: 0, label: "Very weak", bits: 0 };
  const lower = p.toLowerCase();
  const letters = lower.replace(/[^a-z]/g, "");
  if (COMMON.has(lower) || COMMON.has(letters) || COMMON.has(lower.replace(/[\d\W_]+$/, ""))) return { score: 0, label: "Very weak", bits: 5 };
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
  // effective length: collapse repeats and simple sequences
  let eff = 0;
  for (let i = 0; i < p.length; i++) {
    const prev = p.charCodeAt(i - 1);
    const cur = p.charCodeAt(i);
    const repeat = i > 0 && cur === prev;
    const seq = i > 0 && Math.abs(cur - prev) === 1;
    eff += repeat ? 0.2 : seq ? 0.5 : 1;
  }
  // passphrases with separators get word-based credit
  const words = p.split(/[\s\-_.]+/).filter((w) => w.length >= 3);
  let bits = eff * Math.log2(Math.max(pool, 2));
  if (words.length >= 3) bits = Math.max(bits, words.length * 11);
  if (/^(19|20)\d{2}$/.test(p) || /^\d{1,8}$/.test(p)) bits = Math.min(bits, 20);
  // one dictionary word plus a few digits/symbols ("Sunshine2024!") is guessable
  if (WORD_SET.has(letters) || (letters.length <= 10 && /^[a-z]+$/i.test(p.replace(/[\d\W_]{1,6}$/, "")) && p.replace(/[\d\W_]{1,6}$/, "").length <= 10))
    bits = Math.min(bits, 34);
  const score = (bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4) as Strength["score"];
  return { score, label: (["Very weak", "Weak", "Fair", "Good", "Excellent"] as const)[score], bits: Math.round(bits) };
}
