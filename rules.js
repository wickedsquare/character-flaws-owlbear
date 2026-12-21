// Character Flaws rules: archetypes, example traits and dice resolution.
// Pure functions with no Owlbear code, so they can be tested on their own.

export const DIFF = ["", "Easy", "Normal", "Hard", "Big Deal"];
export const BAG = [2, 4, 6, 8, 10, 12, 20];

export const ARCH = {
  steve: { name: "Just Steve", sp: 10, mk: 10, text: "No other rules. A good first archetype." },
  unmasked: { name: "Unmasked", sp: 16, mk: 0, text: "No Mask, never melts down. Anything that costs Mask costs that many Spoons. Glitches cost nothing but are Contagious: someone else in the scene loses 1 Mask. Can't Unmask. Recharge and compels give 2 Spoons. Out of Spoons, still rolls 1 die free." },
  gambler: { name: "The Gambler", sp: 10, mk: 10, text: "Double or Nothing: after a roll, flip a coin for your failed dice that aren't Glitches. Heads, all successes. Tails, all Glitches." },
  gremlin: { name: "Chaos Gremlin", sp: 12, mk: 10, text: "Backfires fuel you: their Glitches are free and you recover 1 Mask. Fizzles cost 2 Mask." },
  aon: { name: "All or Nothing", sp: 10, mk: 10, text: "Succeed on 4+ (3+ with a trait); Aiming Low 1–3 (1–4). Glitch on 1–2 (Aiming Low: 5–6)." },
  jinx: { name: "Jinx", sp: 10, mk: 10, text: "Aim Low succeeds on 1–3 (1–4 with a trait). Aim High only on a 6 (5–6 with a trait), and 1s and 2s are Glitches." },
  wild: { name: "Wild Card", sp: 10, mk: 8, text: "Don't choose an aim: the dice decide. Glitches cost 2 Mask each. Can't Unmask. On a tie, count high successes and every 1 and 6 is a Glitch costing 1 Mask." },
  over: { name: "The Overthinker", sp: 8, mk: 9, text: "Hard needs 1 success, Big Deal 2, Easy 3. Overdo It: 1 Mask turns an Easy task into a Hard one." },
  high: { name: "High Masker", sp: 8, mk: 11, text: "Must Ride the Meltdown. At scene end, recovers 2 Mask and comes down. At Catch Your Breath, Mask charges back up to 5." },
  drama: { name: "Drama Queen", sp: 10, mk: 6, text: "When you melt down, every roll starts with 1 success until the scene ends." },
  mirror: { name: "Mirror", sp: 10, mk: 8, text: "No traits of your own. Once per scene, copy another character's traits until the scene ends." },
  undx: { name: "The Undiagnosed", sp: 10, mk: 8, text: "Start with no traits. Once per scene, discover one that fits. Every Meltdown reveals one too. Keep them until the job ends, up to 5." },
  goblin: { name: "Dice Goblin", sp: 14, mk: 9, text: "Each Spoon rolls the next die in the bag: d2, d4, d6, d8, d10, d12, d20. Successes 5+ (4+ with a trait). Can never Aim Low. Helpers roll d6s." },
};

export const TRAITS = [
  { n: "Tinker", hi: "building or fixing things", lo: "breaking things", tr: "Upgrade: instantly build or upgrade a helpful machine." },
  { n: "Special Interest", hi: "you can connect what you're doing to your topic", lo: "info-dump at someone who did not ask", tr: "Info Dump: ask the DM one question connected to your topic. The answer is true, and way more detailed than anyone wanted." },
  { n: "Manic Energy", hi: "moving fast, getting physical, being loud", lo: "too much, too fast: crash into it, knock it over, set it off", tr: "Burst: take two actions in a row before anyone else can react." },
  { n: "Sensory Sensitivity", hi: "noticing, searching, listening, tracking", lo: "flinching at the loud bang to dodge an attack", tr: "Hypervigilant: ask the DM one question about your surroundings. The answer is true." },
  { n: "Time Blind", hi: "initiating difficult tasks, delaying something", lo: "zone out and endure a painful ordeal", tr: "I've been here for hours: a long, boring task is simply done, no roll needed." },
  { n: "Nerd Rage", hi: "arguing, correcting, intimidating someone over details", lo: "pick a fight over something tiny and make a scene", tr: "Rage Mode: +1 success to hostile actions, but nothing else until the scene ends." },
  { n: "Pattern Recognition", hi: "spotting connections, codes, routines, or the one thing that doesn't fit", lo: "convince people of a pattern that isn't there", tr: "Connect the Dots: name two clues, people, or events. The DM tells you the true connection. If none exists, it does now." },
  { n: "Doom Pile", hi: "finding something others can't, or retrieving something unusual", lo: "set something down to make it disappear", tr: "It's In Here Somewhere: pull exactly the right object out of the pile. That task becomes Easy." },
  { n: "Stimmy", hi: "your hands or body are busy: fiddling, climbing, picking locks", lo: "be the distraction: clicking, tapping, rocking, fidgeting with the wrong thing", tr: "Self-Regulate: until the scene ends, rolls where your hands or body are busy count as helped, and their Glitches cost no Mask." },
  { n: "Crime Junkie", hi: "investigating, interrogating, checking alibis, assuming the worst", lo: "accuse the wrong person, dramatically", tr: "The Killer Is...: ask the DM who's behind something. You get one true clue." },
  { n: "Dramatic", hi: "performing, making a scene, or making it all about you", lo: "overreact so hard that everyone stops what they're doing", tr: "Main Event: when you Backfire, everyone else's next roll this scene counts as helped." },
  { n: "Broke", hi: "improvising, scavenging, haggling, making do", lo: "your knock-off item breaks in the best way", tr: "Duct Tape: turn a Fizzle into \"it works, with a twist.\"" },
  { n: "Overconfident", hi: "trying something you've never done", lo: "do it wrong, confidently", tr: "Watch This: before you roll, double your dice for free. Whatever happens, it happens big." },
  { n: "Do You Even Lift, Bro?", hi: "lifting, carrying, smashing, flexing, or intimidating with muscles", lo: "show off, overdo it, and break or drop it", tr: "Spot Me: when you Help, their roll counts as helped AND you add 2 dice without spending Spoons." },
];

/** Successes needed: the Overthinker reads difficulty differently. */
export function needFor(arch, diff) {
  return arch === "over" ? [0, 3, 2, 1, 2][diff] : diff;
}

/** Which aim a roll uses, given the character's state. */
export function effectiveAim(ch, chosen) {
  const melting = ch.st === "ride";
  if (ch.arch === "goblin") return melting && ch.ride === "jail" ? "low" : "high";
  if (melting) return "low";
  if (ch.arch === "wild") return "wild";
  return chosen;
}

/** The dice a roll uses: one entry per die, with its sides and who it belongs to. */
export function buildDice(ch, spoons, emptyDie, helpers) {
  const jail = ch.arch === "goblin" && ch.st === "ride" && ch.ride === "jail";
  const bag = ch.arch === "goblin" && !jail;
  const dice = [];
  const n = spoons > 0 ? spoons : emptyDie ? 1 : 0;
  for (let i = 0; i < n; i++) dice.push({ s: bag ? BAG[Math.min(i, 6)] : 6, who: "own" });
  for (const h of helpers) for (let i = 0; i < h.n; i++) dice.push({ s: 6, who: h.name });
  return dice;
}

/**
 * Read a set of rolled dice.
 * dice: [{s, v, who}], opts: {aim, need, helped, start}
 * Returns successes, Glitches, the Mask cost of those Glitches and the outcome.
 */
export function readDice(ch, dice, opts) {
  const melting = ch.st === "ride";
  const aim = effectiveAim(ch, opts.aim);
  const helped = melting || opts.helped;
  const aon = ch.arch === "aon" && !melting;
  const jinx = ch.arch === "jinx" && !melting;
  let succ = opts.start || 0, glitch = 0, per = 1, note = "";
  const mark = (d, ok, g) => { d.ok = ok; d.g = g; };

  if (aim === "wild") {
    const lo = helped ? 4 : 5, top = 7 - lo;
    const hi = dice.filter(d => d.v >= lo).length, lw = dice.filter(d => d.v <= top).length;
    if (hi === lw) {
      succ += hi;
      dice.forEach(d => mark(d, d.v >= lo, d.v === 1 || d.v === 6));
      note = "A tie: it works with a twist. High successes count, and every 1 and 6 is a Glitch.";
    } else {
      const high = hi > lw;
      succ += Math.max(hi, lw);
      dice.forEach(d => mark(d, high ? d.v >= lo : d.v <= top, d.v === (high ? 1 : 6)));
      per = 2;
      note = high ? "The dice went high: you were Aiming High." : "The dice went low: you were Aiming Low.";
    }
  } else if (aim === "high") {
    let lo = helped ? 4 : 5;
    if (aon) lo -= 1;
    if (jinx) lo = helped ? 5 : 6;
    const gmax = aon || jinx ? 2 : 1;
    dice.forEach(d => mark(d, d.v >= lo, d.v <= gmax));
  } else {
    let top = helped ? 3 : 2;
    if (aon || jinx) top = helped ? 4 : 3;
    dice.forEach(d => {
      const gmin = aon ? d.s - 1 : d.s;
      mark(d, d.v <= top, d.v >= gmin);
    });
  }
  if (aim !== "wild") succ += dice.filter(d => d.ok).length;
  glitch = dice.filter(d => d.g).length;
  let cost = glitch * per;
  if (melting || ch.st === "storm") cost = 0;
  const ok = succ >= opts.need;
  return { aim, helped, succ, glitch, cost, ok, note, outcome: outcome(ok, glitch) };
}

export function outcome(ok, glitch) {
  if (ok) return glitch ? "It works, with a twist." : "It works.";
  return glitch ? "Backfire. The opposite happens." : "Fizzle. Nothing happens.";
}

export const rollDie = s => 1 + Math.floor(Math.random() * s);
