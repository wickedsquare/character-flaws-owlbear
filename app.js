import OBR, { buildImage } from "./vendor/obr-sdk.js";
import { DICE, COLOR, pref, showDice } from "./diceopen.js?v=6";
import { ARCH, TRAITS, DIFF, needFor, effectiveAim, buildDice, readDice, rollDie } from "./rules.js?v=6";

const NS = "com.character-flaws";
const KEY_CHAR = `${NS}/char/`;
const KEY_LOG = `${NS}/log`;
const MSG = `${NS}/msg`;

/* ---------------- storage: Owlbear room metadata, or localStorage when opened on its own ---------------- */
const inOBR = OBR.isAvailable;
let chars = {};          // id -> character
let log = [];            // newest first
const me = { id: "local", role: "GM", name: "You" };

function ingest(meta) {
  const next = {};
  for (const [k, v] of Object.entries(meta)) if (k.startsWith(KEY_CHAR) && v) next[v.id] = v;
  chars = next;
  log = Array.isArray(meta[KEY_LOG]) ? meta[KEY_LOG] : [];
}
async function readMeta() {
  if (inOBR) return OBR.room.getMetadata();
  try { return JSON.parse(localStorage.getItem("cf-room") || "{}"); } catch { return {}; }
}
async function writeMeta(update) {
  if (inOBR) return OBR.room.setMetadata(update);
  const m = await readMeta();
  for (const [k, v] of Object.entries(update)) { if (v === undefined) delete m[k]; else m[k] = v; }
  try { localStorage.setItem("cf-room", JSON.stringify(m)); } catch {}
  ingest(m); render();
}
const save = (...list) => writeMeta(Object.fromEntries(list.map(c => [KEY_CHAR + c.id, c])));
const remove = id => writeMeta({ [KEY_CHAR + id]: undefined });

async function addLog(text, dice) {
  const entry = { t: Date.now(), text, dice: dice || null };
  const m = await readMeta();
  const cur = Array.isArray(m[KEY_LOG]) ? m[KEY_LOG] : [];
  await writeMeta({ [KEY_LOG]: [entry, ...cur].slice(0, 20) });
  if (inOBR) OBR.broadcast.sendMessage(MSG, text, { destination: "REMOTE" }).catch(() => {});
}
// Throws the dice for everyone; resolves once this player's dice have landed (at once if 3D dice are off).
let rolling = false;
async function throwDice(p) {
  if (inOBR) OBR.broadcast.sendMessage(DICE, p, { destination: "REMOTE" }).catch(() => {});
  rolling = true; render();
  try { await showDice(p); } finally { rolling = false; }
}
const toast = (text, kind = "DEFAULT") => { if (inOBR) OBR.notification.show(text, kind).catch(() => {}); };

/* ---------------- helpers ---------------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const isGM = () => me.role === "GM";
const mine = () => Object.values(chars).filter(c => c.owner === me.id);
const canEdit = c => c && (isGM() || c.owner === me.id);
const maxMask = c => ARCH[c.arch].mk;
const melting = c => c.st === "ride" || c.st === "storm" || c.st === "choose";
const statusText = c => ({ ok: "", choose: "Meltdown: choose", ride: c.arch === "goblin" ? (c.ride === "jail" ? "Dice Jail" : "Full Murder Hobo") : "Riding the Meltdown", storm: "Stormed off" })[c.st] || "";
const traitsOf = c => (c.arch === "mirror" ? c.copied || [] : c.traits || []);

function newChar(arch = "steve", name = "New character") {
  const a = ARCH[arch];
  return { id: uid(), owner: me.id, name, arch, sp: a.sp, mk: a.mk, st: "ok", ride: null, dq: false, hm: false,
    traits: arch === "undx" || arch === "mirror" ? [] : [], copied: [], copiedFrom: "",
    used: { rech: false, tricks: [], disc: false, copy: false } };
}

/* ---------------- rules that change a character ---------------- */
// Each returns notes for the log. They mutate the character passed in.
function loseMask(c, n, notes) {
  if (n <= 0) return;
  if (c.arch === "unmasked") { c.sp = Math.max(0, c.sp - n); notes.push(`${c.name} pays ${n} Spoon${n > 1 ? "s" : ""} instead of Mask`); return; }
  if (melting(c)) return;
  c.mk -= n;
  if (c.mk <= 0) meltDown(c, notes);
}
function meltDown(c, notes) {
  c.mk = 0;
  c.st = c.arch === "high" ? "ride" : "choose";
  if (c.arch === "drama") c.dq = true;
  if (c.arch === "undx") c.revealPending = true;
  notes.push(`${c.name} melts down!`);
}
function chooseMeltdown(c, how, mode) {
  if (how === "storm" && c.arch !== "high") c.st = "storm";
  else { c.st = "ride"; c.ride = c.arch === "goblin" ? mode || "murder" : null; }
}
function compel(c) {
  if (c.arch === "unmasked") { c.sp += 2; return `${c.name} accepts a compel (+2 Spoons).`; }
  if (melting(c)) { c.st = "ok"; c.ride = null; c.mk = 1; return `${c.name} accepts a compel: the Meltdown ends (+1 Mask).`; }
  c.mk += 1; return `${c.name} accepts a compel (+1 Mask).`;
}
function endScene(c) {
  c.used = { rech: false, tricks: [], disc: false, copy: false };
  c.dq = false;
  if (c.arch === "mirror") { c.copied = []; c.copiedFrom = ""; }
  if (c.arch === "high" && c.st === "ride") { c.st = "ok"; c.mk = 2; c.hm = true; }
  if (c.st === "storm") { c.st = "ok"; c.mk = 3; }
}
function catchBreath(c) {
  c.sp = ARCH[c.arch].sp;
  if (melting(c)) { c.st = "ok"; c.ride = null; c.mk = Math.floor(maxMask(c) / 2); }
  if (c.arch === "high" && c.hm) { c.mk = Math.max(c.mk, 5); c.hm = false; }
}
function endJob(c) {
  endScene(c);
  c.sp = ARCH[c.arch].sp; c.mk = maxMask(c); c.st = "ok"; c.ride = null; c.hm = false;
  if (c.arch === "undx") c.traits = [];
}

/* ---------------- tokens on the map ---------------- */
const TOKEN = `${NS}/char`;
const tokenUrl = c => new URL(`tokens/${c.arch}.svg`, location.href).href;
const isTokenOf = id => i => i.metadata && i.metadata[TOKEN] === id;
async function dropToken(c) {
  if (!inOBR) return;
  try {
    if (!(await OBR.scene.isReady())) { toast("Open a scene, then use Place token on your sheet.", "INFO"); return; }
    const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
    const pos = await OBR.viewport.inverseTransformPoint({ x: w / 2, y: h / 2 });
    const item = buildImage({ url: tokenUrl(c), mime: "image/svg+xml", width: 300, height: 300 }, { dpi: 300, offset: { x: 150, y: 150 } })
      .name(c.name).plainText(c.name).layer("CHARACTER").position(pos).metadata({ [TOKEN]: c.id }).build();
    await OBR.scene.items.addItems([item]);
  } catch (e) { toast(`Couldn't place a token: ${e && e.message ? e.message : e}`, "WARNING"); }
}
async function syncTokens(c) {
  if (!inOBR || !(await OBR.scene.isReady().catch(() => false))) return;
  await OBR.scene.items.updateItems(isTokenOf(c.id), ds => ds.forEach(d => {
    d.name = c.name; if (d.text) d.text.plainText = c.name; if (d.image) d.image.url = tokenUrl(c);
  })).catch(() => {});
}
async function removeTokens(id) {
  if (!inOBR || !(await OBR.scene.isReady().catch(() => false))) return;
  const items = await OBR.scene.items.getItems(isTokenOf(id)).catch(() => []);
  if (items.length) await OBR.scene.items.deleteItems(items.map(i => i.id)).catch(() => {});
}

/* ---------------- view state ---------------- */
let tab = "sheet";
let focusId = "";              // character shown on the Sheet and used by the Roller
let R = { type: "task", aim: "high", diff: 2, spoons: null, trait: "", unmask: false, empty: false, helpers: {}, given: 0, result: null };

function current() {
  if (focusId && chars[focusId] && canEdit(chars[focusId])) return chars[focusId];
  const m = mine()[0];
  if (m) { focusId = m.id; return m; }
  if (isGM()) { const f = Object.values(chars)[0]; if (f) { focusId = f.id; return f; } }
  return null;
}

/* ---------------- rendering ---------------- */
let pending = false;
function render() {
  const a = document.activeElement;
  if (a && a.closest && a.closest("#view") && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox") { pending = true; return; }
  pending = false;
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
  const v = $("#view");
  v.innerHTML = tab === "sheet" ? sheetView() : tab === "roll" ? rollView() : tab === "party" ? partyView() : logView();
  const melt = Object.values(chars).filter(c => melting(c)).length, n = Object.keys(chars).length;
  if (inOBR && isGM()) OBR.action.setBadgeText(n && melt * 2 >= n ? "!" : undefined).catch(() => {});
}
document.addEventListener("focusout", () => setTimeout(() => { if (pending) render(); }, 0));

function picker() {
  const list = isGM() ? Object.values(chars) : mine();
  if (list.length < 2) return "";
  return `<label class="pick">Character <select data-act="focus">${list.map(c => `<option value="${c.id}"${c.id === focusId ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>`;
}
function meters(c) {
  const a = ARCH[c.arch];
  const un = c.arch === "unmasked";
  return `<div class="meters">
    <div class="meter"><span>Spoons</span><button data-act="adj" data-f="sp" data-d="-1" aria-label="Remove a Spoon">−</button><b>${c.sp}<small>/${a.sp}</small></b><button data-act="adj" data-f="sp" data-d="1" aria-label="Add a Spoon">+</button></div>
    <div class="meter${un ? " off" : ""}"><span>Mask</span>${un ? "<b>none</b>" : `<button data-act="adj" data-f="mk" data-d="-1" aria-label="Remove a Mask">−</button><b>${c.mk}<small>/${a.mk}</small></b><button data-act="adj" data-f="mk" data-d="1" aria-label="Add a Mask">+</button>`}</div>
  </div>`;
}
function meltBox(c) {
  if (c.st === "choose") {
    const gob = c.arch === "goblin";
    return `<div class="alert"><b>${esc(c.name)} is melting down.</b> Choose now:
      <div class="row">${gob ? `<button data-act="melt" data-how="ride" data-mode="murder">Full Murder Hobo</button><button data-act="melt" data-how="ride" data-mode="jail">Dice Jail</button>` : `<button data-act="melt" data-how="ride">Ride the Meltdown</button>`}<button data-act="melt" data-how="storm">Storm off</button></div></div>`;
  }
  if (c.st === "ride") return `<div class="alert">${esc(statusText(c))}: ${c.arch === "goblin" && c.ride === "murder" ? "Aim High with the bag; every roll uses a trait (4+), and every success breaks something or offends someone." : "Aim Low only, and every roll uses a trait (1–3)."} You come down when the group Catches its Breath, or by accepting a compel.</div>`;
  if (c.st === "storm") return `<div class="alert">${esc(c.name)} stormed off. They come back at the end of the scene with 3 Mask. The DM adds a complication.</div>`;
  return "";
}
function sheetView() {
  const c = current();
  if (!c) {
    const free = Object.values(chars).filter(x => !x.owner || x.owner === "local");
    return `<h2>Make a character</h2>
      <p class="mute">Pick an archetype to start. You can change everything after.</p>
      <div class="arches">${Object.entries(ARCH).map(([k, a]) => `<button class="arch" data-act="create" data-arch="${k}"><b>${esc(a.name)}</b><span>${a.sp} Spoons · ${a.mk || "no"} Mask</span></button>`).join("")}</div>
      ${free.length ? `<h3>Or claim one</h3>${free.map(x => `<button data-act="claim" data-id="${x.id}">${esc(x.name)}</button>`).join(" ")}` : ""}`;
  }
  const a = ARCH[c.arch], ts = traitsOf(c), edit = canEdit(c);
  const others = Object.values(chars).filter(x => x.id !== c.id && x.arch !== "mirror");
  return `${picker()}
  <div class="head"><input class="name" data-act="name" value="${esc(c.name)}" aria-label="Character name">
    <select data-act="arch" aria-label="Archetype">${Object.entries(ARCH).map(([k, x]) => `<option value="${k}"${k === c.arch ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
  <p class="rule">${esc(a.text)}</p>
  ${meltBox(c)}
  ${c.revealPending ? `<div class="alert">The Meltdown revealed a trait. Add it below.<div class="row"><button data-act="reveal">Add the revealed trait</button></div></div>` : ""}
  ${meters(c)}
  <div class="row">
    <button data-act="recharge" ${c.used.rech || melting(c) ? "disabled" : ""}>Recharge ${c.arch === "unmasked" ? "(+2 Spoons)" : "(+1 Mask)"}</button>
    ${inOBR ? `<button data-act="token">Place token</button>` : ""}
    ${c.arch === "over" ? `<button data-act="overdo" ${melting(c) ? "disabled" : ""}>Overdo It (1 Mask)</button>` : ""}
    ${c.arch === "undx" ? `<button data-act="discover" ${c.used.disc || c.traits.length >= 5 ? "disabled" : ""}>Discover a trait</button>` : ""}
  </div>
  ${c.arch === "mirror" ? `<div class="row"><label>Copy traits from <select data-act="copy" ${c.used.copy ? "disabled" : ""}><option value="">${c.copiedFrom ? "Copied: " + esc(c.copiedFrom) : "choose someone"}</option>${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select></label></div>` : ""}
  <h3>Traits</h3>
  ${ts.length ? "" : `<p class="mute">${c.arch === "mirror" ? "No traits until you copy someone this scene." : "No traits yet."}</p>`}
  ${ts.map((t, i) => traitCard(c, t, i, c.arch !== "mirror" && edit)).join("")}
  ${c.arch !== "mirror" && edit && ts.length < 5 ? addTraitView() : ""}
  ${edit ? `<details><summary>More</summary><div class="row">
    <button data-act="compel">Accept a compel</button>
    <button data-act="delete" class="danger">Delete character</button></div></details>` : ""}`;
}
let addSel = "own", draft = { n: "", tr: "" };
function addTraitView() {
  const lib = addSel === "own" ? null : TRAITS[+addSel];
  return `<div class="trait addbox"><h4>Add a trait</h4>
    <select data-act="addSel" aria-label="Choose a trait"><option value="own"${addSel === "own" ? " selected" : ""}>Write your own</option>${TRAITS.map((t, i) => `<option value="${i}"${String(i) === addSel ? " selected" : ""}>${esc(t.n)}</option>`).join("")}</select>
    ${lib ? `<p><b>Trick:</b> ${esc(lib.tr)}</p>`
      : `<label>Trait<input id="newName" value="${esc(draft.n)}" placeholder="Name your trait"></label>
         <label>Trick<textarea id="newTrick" rows="2" placeholder="Spend 1 Mask to bend one rule: what happens?">${esc(draft.tr)}</textarea></label>`}
    <div class="row"><button data-act="addTrait">Add ${lib ? esc(lib.n) : "trait"}</button></div></div>`;
}
function traitCard(c, t, i, edit) {
  const used = c.used.tricks.includes(t.n);
  const f = (k, label, area) => edit
    ? (area ? `<label>${label}<textarea data-act="trait" data-i="${i}" data-k="${k}" rows="2">${esc(t[k])}</textarea></label>`
            : `<label>${label}<input data-act="trait" data-i="${i}" data-k="${k}" value="${esc(t[k])}"></label>`)
    : `<p><b>${label}</b> ${esc(t[k])}</p>`;
  return `<div class="trait">
    ${edit ? `<input class="tname" data-act="trait" data-i="${i}" data-k="n" value="${esc(t.n)}" aria-label="Trait name">` : `<h4>${esc(t.n)}</h4>`}
    ${f("tr", "Trick:", true)}
    <div class="row"><button data-act="trick" data-i="${i}" ${used || melting(c) ? "disabled" : ""}>${used ? "Trick used this scene" : "Use Trick (1 Mask)"}</button>
    ${edit ? `<button data-act="delTrait" data-i="${i}" class="ghost">Remove</button>` : ""}</div></div>`;
}

function rollView() {
  const c = current();
  if (!c) return `<p class="mute">Make a character on the Sheet tab first.</p>`;
  const aim = effectiveAim(c, R.aim);
  const need = needFor(c.arch, R.diff);
  const def = R.type === "defend";
  const maxSp = c.arch === "goblin" && !(c.st === "ride" && c.ride === "jail") ? Math.min(7, c.sp) : c.sp;
  if (R.spoons === null || R.spoons > maxSp) R.spoons = Math.min(maxSp, need + 2);
  const ts = traitsOf(c);
  const canUnmask = !def && !melting(c) && c.arch !== "unmasked" && c.arch !== "wild" && c.mk >= 1;
  const others = Object.values(chars).filter(x => x.id !== c.id && !melting(x) && x.sp > 0);
  const aimLocked = aim !== R.aim || c.arch === "wild";
  const empty = !def && c.sp === 0;
  return `${picker()}
  <div class="who"><b>${esc(c.name)}</b> <span class="mute">${esc(ARCH[c.arch].name)} · ${c.sp} Spoons · ${c.arch === "unmasked" ? "no" : c.mk} Mask</span> ${statusText(c) ? `<span class="chip">${esc(statusText(c))}</span>` : ""}</div>
  ${meltBox(c)}
  <div class="seg" role="group" aria-label="Roll type">${[["task", "Do a thing"], ["attack", "Attack"], ["defend", "Defend"]].map(([k, l]) => `<button data-act="r" data-k="type" data-v="${k}" aria-pressed="${R.type === k}">${l}</button>`).join("")}</div>
  ${`<div class="seg" role="group" aria-label="Aim">${[["high", "Aim High"], ["low", "Aim Low"]].map(([k, l]) => `<button data-act="r" data-k="aim" data-v="${k}" aria-pressed="${aim === k}" ${aimLocked ? "disabled" : ""}>${l}</button>`).join("")}</div>
  ${aim === "wild" ? `<p class="mute">Wild Card: the dice decide your aim.</p>` : aimLocked ? `<p class="mute">${c.arch === "goblin" ? "Dice Goblin always Aims High" : "Riding the Meltdown: Aim Low only"}${c.st === "ride" && c.ride === "jail" ? " (Dice Jail: d6s, Aim Low)" : ""}.</p>` : ""}`}
  <div class="lab">${def ? "Enemy difficulty" : "Difficulty"}</div>
  <div class="seg" role="group">${[1, 2, 3, 4].map(d => `<button data-act="r" data-k="diff" data-v="${d}" aria-pressed="${R.diff === d}">${DIFF[d]}</button>`).join("")}</div>
  <p class="mute">Needs ${need} success${need > 1 ? "es" : ""}${c.arch === "over" ? " (Overthinker)" : ""}.</p>
  ${def ? `<p class="mute">You roll 2 free dice. Traits can help, but you can't spend Spoons.</p>` : empty
    ? `<label class="chk"><input type="checkbox" data-act="rc" data-k="empty" ${R.empty ? "checked" : ""}> Running on Empty: roll 1 die${melting(c) || c.arch === "unmasked" ? " for free" : " for 1 Mask"}</label>`
    : `<div class="sl"><label for="sp">Spoons to spend</label><input type="range" id="sp" data-act="rs" min="0" max="${maxSp}" value="${R.spoons}"><output>${R.spoons}</output></div>
       ${c.arch === "goblin" && aim === "high" ? `<p class="mute">Bag: ${["d2", "d4", "d6", "d8", "d10", "d12", "d20"].slice(0, R.spoons).join(" ") || "no dice"}</p>` : ""}`}
  <label class="lab" for="tr">A trait helps</label>
  <select id="tr" data-act="rt">${melting(c) ? `<option>Every roll uses a trait</option>` : `<option value="">No trait fits</option>${ts.map(t => `<option value="${esc(t.n)}"${R.trait === t.n ? " selected" : ""}>${esc(t.n)}</option>`).join("")}<option value="*"${R.trait === "*" ? " selected" : ""}>Something else helps</option>`}</select>
  ${canUnmask ? `<label class="chk"><input type="checkbox" data-act="rc" data-k="unmask" ${R.unmask ? "checked" : ""}> Unmask: 1 Mask for 1 automatic success</label>` : ""}
  ${c.dq ? `<p class="mute">Drama Queen: every roll starts with 1 success.</p>` : ""}
  ${def ? "" : `<details class="help" ${R.given || Object.values(R.helpers).some(n => n > 0) ? "open" : ""}><summary>Get Help</summary>
    <div class="meter"><span>Dice given to you</span><button data-act="given" data-d="-1" aria-label="One die fewer" ${R.given ? "" : "disabled"}>−</button><b>${R.given}</b><button data-act="given" data-d="1" aria-label="One die more">+</button></div>
    <p class="mute">Other players pay these from their own Spoons. The dice use your success range, and their Glitches cost your Mask.</p>
    ${others.length ? `<p class="lab">Or take them from a party member's Spoons</p>${others.map(o => `<div class="sl"><label for="h${o.id}">${esc(o.name)}</label><input type="range" id="h${o.id}" data-act="rh" data-id="${o.id}" min="0" max="${o.sp}" value="${R.helpers[o.id] || 0}"><output>${R.helpers[o.id] || 0}</output></div>`).join("")}` : ""}</details>`}
  <div class="row prefs"><label class="chk"><input type="checkbox" data-act="pref" data-k="cf-dice" ${pref("cf-dice") ? "checked" : ""}> 3D dice</label><label class="chk"><input type="checkbox" data-act="pref" data-k="cf-sound" ${pref("cf-sound") ? "checked" : ""}> Dice sound</label></div>
  <button class="go" data-act="roll" ${rolling || c.st === "storm" || c.st === "choose" ? "disabled" : ""}>${rolling ? "Rolling…" : "Roll"}</button>
  ${R.result && R.result.cid === c.id ? resultView(c) : ""}`;
}
function resultView(c) {
  const r = R.result;
  return `<div class="result ${r.ok ? "good" : "bad"}">
    <div class="dice">${r.dice.map(d => `<span class="die${d.ok ? " ok" : ""}${d.g ? " gl" : ""}${d.who !== "own" ? " help" : ""}" title="d${d.s}${d.who === "help" ? " given by another player" : d.who !== "own" ? " from " + esc(d.who) : ""}">${d.v}<small>d${d.s}</small></span>`).join("")}${r.start ? `<span class="die ok auto">+${r.start}<small>auto</small></span>` : ""}</div>
    <p class="out">${esc(r.outcome)}</p>
    <p>${r.succ} of ${r.need} successes${r.glitch ? ` · ${r.glitch} Glitch${r.glitch > 1 ? "es" : ""}` : ""}</p>
    ${r.notes.map(n => `<p class="mute">${esc(n)}</p>`).join("")}
    ${r.gamble ? `<button data-act="gamble">Double or Nothing (${r.gamble} dice)</button>` : ""}
    ${r.hit ? hitView(c, r.hit) : ""}
  </div>`;
}
function hitView(c, h) {
  const forced = melting(c) || c.arch === "unmasked";
  return `<div class="hit"><b>You're hit: lose ${h.k}.</b>
    ${forced ? `<p class="mute">${c.arch === "unmasked" ? "Unmasked pays in Spoons." : "In a Meltdown, hits cost Spoons."}</p>` :
    `<div class="sl"><label for="hm">From Mask</label><input type="range" id="hm" data-act="hitmk" min="0" max="${h.k}" value="${h.mk}"><output>${h.mk} Mask · ${h.k - h.mk} Spoons</output></div>`}
    <button data-act="takeHit">Take the hit</button></div>`;
}

function partyView() {
  const list = Object.values(chars);
  const melt = list.filter(melting).length;
  return `<h2>The party</h2>
  ${list.length ? "" : `<p class="mute">No characters yet.</p>`}
  <div class="party">${list.map(c => {
    const a = ARCH[c.arch];
    return `<div class="pc"><div class="pch"><b>${esc(c.name)}</b><span class="mute">${esc(a.name)}</span>${statusText(c) ? `<span class="chip">${esc(statusText(c))}</span>` : ""}</div>
    <div class="bar"><span>Spoons</span><div><i style="width:${Math.min(100, c.sp / a.sp * 100)}%"></i></div><b>${c.sp}</b></div>
    ${c.arch === "unmasked" ? "" : `<div class="bar mk"><span>Mask</span><div><i style="width:${Math.min(100, c.mk / a.mk * 100)}%"></i></div><b>${c.mk}</b></div>`}
    ${isGM() ? `<div class="row"><button data-act="open" data-id="${c.id}">Open sheet</button><button data-act="compelOf" data-id="${c.id}">Compel accepted</button></div>` : ""}</div>`;
  }).join("")}</div>
  ${isGM() ? `<h3>DM controls</h3>
  ${list.length && melt * 2 >= list.length ? `<div class="alert">Half the group or more is in a Meltdown. You can Call it a day.</div>` : ""}
  <div class="row wrap">
    <button data-act="group" data-g="scene">End scene</button>
    <button data-act="group" data-g="breath">Catch Your Breath</button>
    <button data-act="group" data-g="day" ${list.length && melt * 2 >= list.length ? "" : "disabled"}>Call it a day</button>
    <button data-act="group" data-g="job">End the job</button>
    <button data-act="create" data-arch="steve">Add an NPC or character</button>
  </div>
  <p class="mute">End scene resets Recharge, Tricks and copies, brings back anyone who stormed off (3 Mask), and High Masker recovers 2. Catch Your Breath refills Spoons and brings everyone out of a Meltdown at half Mask. End the job refills everything.</p>` : ""}`;
}
function logView() {
  return `<h2>Rolls</h2>${log.length ? log.map(e => `<div class="log"><span class="mute">${new Date(e.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span> ${esc(e.text)}</div>`).join("") : `<p class="mute">No rolls yet.</p>`}`;
}

/* ---------------- actions ---------------- */
async function doRoll() {
  const c = clone(current()); if (!c) return;
  const notes = [], def = R.type === "defend";
  const need = needFor(c.arch, R.diff);
  let start = c.dq ? 1 : 0;
  const helped = melting(c) || !!R.trait;
  let spoons = 0, emptyDie = false;
  const helpers = [], touched = [];
  if (!def) {
    if (c.sp > 0) { spoons = Math.min(R.spoons || 0, c.sp); c.sp -= spoons; }
    else if (R.empty) { emptyDie = true; if (!melting(c) && c.arch !== "unmasked") loseMask(c, 1, notes); }
    if (R.unmask && !melting(c) && c.arch !== "unmasked" && c.arch !== "wild") { loseMask(c, 1, notes); start += 1; notes.push("Unmasked for 1 automatic success."); }
    for (const [id, n] of Object.entries(R.helpers)) {
      const h = chars[id]; if (!h || !n) continue;
      const hc = clone(h); const k = Math.min(n, hc.sp); hc.sp -= k; touched.push(hc);
      helpers.push({ name: hc.name, n: k });
    }
    if (R.given > 0) helpers.push({ name: "help", n: R.given });
  }
  if (def) { spoons = 0; }
  const dice = def ? [{ s: 6, who: "own" }, { s: 6, who: "own" }] : buildDice(c, spoons, emptyDie, helpers);
  if (!dice.length && start < need) { toast("Spend at least one Spoon, or Unmask.", "WARNING"); return; }
  dice.forEach(d => { d.v = rollDie(d.s); });
  const r = readDice(c, dice, { aim: R.aim, need, helped, start });
  if (r.note) notes.push(r.note);
  // archetype effects on the result
  if (c.arch === "gremlin" && !melting(c) && !r.ok) {
    if (r.glitch) { r.cost = 0; c.mk += 1; notes.push("Chaos Gremlin: the Backfire's Glitches are free, and you recover 1 Mask."); }
    else { loseMask(c, 2, notes); notes.push("Chaos Gremlin: a Fizzle costs 2 Mask."); }
  }
  if (c.arch === "unmasked") {
    for (let i = 0; i < r.glitch; i++) {
      const pool = Object.values(chars).filter(x => x.id !== c.id && x.arch !== "unmasked" && !melting(x));
      if (!pool.length) break;
      const v = clone(pool[Math.floor(Math.random() * pool.length)]);
      const vt = touched.find(t => t.id === v.id) || (touched.push(v), v);
      loseMask(vt, 1, notes); notes.push(`Contagious: ${vt.name} loses 1 Mask.`);
    }
    r.cost = 0;
  } else loseMask(c, r.cost, notes);
  if (r.cost && c.arch !== "unmasked") notes.push(`Glitches cost ${r.cost} Mask.`);
  const res = { cid: c.id, dice, start, need, ...r, notes, gamble: 0, hit: null };
  if (c.arch === "gambler" && !r.ok && !melting(c)) {
    const f = dice.filter(d => d.who === "own" && !d.ok && !d.g).length;
    if (f) res.gamble = f;
  }
  if (R.type === "attack") res.outcome = r.ok ? `Hit! The enemy loses ${r.succ} Spoon${r.succ > 1 ? "s" : ""}.` : "It bounces off.";
  if (def && !r.ok) {
    const k = need - r.succ;
    res.hit = { k, mk: !melting(c) && c.arch !== "unmasked" && c.mk - k >= 2 ? k : 0 };
    res.outcome = r.glitch ? "Hit, and it goes badly." : "Hit.";
  }
  if (def && r.ok) res.outcome = r.glitch ? "You get out of the way, with a twist." : "You tough it out.";
  R.unmask = false; R.empty = false; R.helpers = {}; R.given = 0; R.result = null;
  const kind = { task: "", attack: "attacks: ", defend: "defends: " }[R.type];
  const byName = Object.fromEntries(Object.values(chars).map(x => [x.name, x.arch]));
  const own = COLOR[c.arch] || "#f4f1ea";
  // Nothing about the result (the panel, Spoons and Mask, the log) shows until the dice land.
  await throwDice({
    who: `${c.name} · ${{ task: "Do a thing", attack: "Attack", defend: "Defend" }[R.type]} · ${DIFF[R.diff]}`,
    dice: dice.map(d => { let col = d.who === "own" ? own : COLOR[byName[d.who]] || "#f4f1ea"; if (d.who !== "own" && col === own) col = "#f4f1ea"; return { s: d.s, v: d.v, c: col }; }),
    outcome: res.outcome, good: r.ok,
    sub: `${r.succ} of ${need} success${need > 1 ? "es" : ""}${start ? ` (${start} automatic)` : ""}${r.glitch ? ` · ${r.glitch} Glitch${r.glitch > 1 ? "es" : ""}` : ""}`,
  });
  R.result = res;
  await save(c, ...touched);
  await addLog(`${c.name} ${kind}${dice.map(d => d.v).join(" ")} vs ${DIFF[R.diff]} → ${res.outcome}`);
  notes.filter(n => n.includes("melts down")).forEach(n => toast(n, "WARNING"));
}
async function doGamble() {
  const c = clone(current()); const r = R.result; if (!c || !r || !r.gamble) return;
  const notes = [];
  const heads = Math.random() < 0.5;
  if (heads) { r.succ += r.gamble; r.dice.forEach(d => { if (d.who === "own" && !d.ok && !d.g) d.ok = true; }); }
  else { r.glitch += r.gamble; r.dice.forEach(d => { if (d.who === "own" && !d.ok && !d.g) d.g = true; }); loseMask(c, r.gamble, notes); }
  r.ok = r.succ >= r.need;
  r.outcome = r.ok ? (r.glitch ? "It works, with a twist." : "It works.") : (r.glitch ? "Backfire. The opposite happens." : "Fizzle. Nothing happens.");
  r.notes.push(heads ? `Heads! ${r.gamble} dice become successes.` : `Tails. ${r.gamble} dice become Glitches.`, ...notes);
  const shown = R.result; R.result = null;
  await throwDice({ who: `${c.name} · Double or Nothing (2 = heads)`, dice: [{ s: 2, v: heads ? 2 : 1, c: COLOR[c.arch] }], outcome: `${heads ? "Heads" : "Tails"}: ${r.outcome}`, good: r.ok, sub: "" });
  r.gamble = 0; R.result = shown;
  await save(c);
  await addLog(`${c.name} goes Double or Nothing: ${heads ? "heads" : "tails"} → ${r.outcome}`);
}

const handlers = {
  given(el) { R.given = Math.max(0, Math.min(20, R.given + +el.dataset.d)); render(); },
  async create(el) {
    const c = newChar(el.dataset.arch);
    if (isGM() && tab === "party") c.owner = "";
    focusId = c.id; tab = "sheet"; await save(c); await dropToken(c);
  },
  async claim(el) { const c = clone(chars[el.dataset.id]); c.owner = me.id; focusId = c.id; await save(c); },
  focus(el) { focusId = el.value; R.result = null; R.spoons = null; render(); },
  async adj(el) {
    const c = clone(current()); const f = el.dataset.f, d = +el.dataset.d;
    if (f === "mk" && d < 0) { const notes = []; loseMask(c, 1, notes); notes.forEach(n => toast(n, "WARNING")); }
    else c[f] = Math.max(0, c[f] + d);
    await save(c);
  },
  async melt(el) { const c = clone(current()); chooseMeltdown(c, el.dataset.how, el.dataset.mode); await save(c); await addLog(`${c.name}: ${statusText(c)}.`); },
  async recharge() {
    const c = clone(current()); if (c.used.rech) return;
    c.used.rech = true; if (c.arch === "unmasked") c.sp += 2; else c.mk += 1;
    await save(c); await addLog(`${c.name} recharges.`);
  },
  async overdo() { const c = clone(current()); const n = []; loseMask(c, 1, n); await save(c); await addLog(`${c.name} overdoes it: the Easy task becomes Hard (1 success).`); },
  async discover() { const c = clone(current()); c.used.disc = true; c.traits.push({ n: "New trait", hi: "", lo: "", tr: "" }); await save(c); },
  async reveal() { const c = clone(current()); c.revealPending = false; if (c.traits.length < 5) c.traits.push({ n: "Revealed trait", hi: "", lo: "", tr: "" }); await save(c); },
  async addTrait() {
    const c = clone(current());
    if (addSel === "own") {
      const n = ($("#newName")?.value || "").trim();
      if (!n) { toast("Give your trait a name first.", "WARNING"); $("#newName")?.focus(); return; }
      c.traits.push({ n, hi: "", lo: "", tr: ($("#newTrick")?.value || "").trim() });
    } else c.traits.push(clone(TRAITS[+addSel]));
    addSel = "own"; draft = { n: "", tr: "" };
    await save(c);
  },
  async delTrait(el) { const c = clone(current()); c.traits.splice(+el.dataset.i, 1); await save(c); },
  async trick(el) {
    const c = clone(current()); const t = traitsOf(c)[+el.dataset.i]; if (!t) return;
    const notes = []; loseMask(c, 1, notes); c.used.tricks.push(t.n);
    await save(c); await addLog(`${c.name} uses ${t.tr ? t.tr.split(":")[0] : t.n + "'s Trick"}.`);
  },
  async compel() { const c = clone(current()); const m = compel(c); await save(c); await addLog(m); },
  async compelOf(el) { const c = clone(chars[el.dataset.id]); const m = compel(c); await save(c); await addLog(m); },
  open(el) { focusId = el.dataset.id; tab = "sheet"; render(); },
  async delete() { const c = current(); if (!c) return; if (!el_confirm()) return; focusId = ""; await remove(c.id); await removeTokens(c.id); },
  async token() { const c = current(); if (c) await dropToken(c); },
  async group(el) {
    const g = el.dataset.g, list = Object.values(chars).map(clone);
    const fn = { scene: endScene, breath: catchBreath, job: endJob, day: endJob }[g];
    list.forEach(fn);
    await save(...list);
    await addLog({ scene: "The scene ends.", breath: "The group catches its breath. Spoons refill; the world doesn't wait.", job: "The job ends. Everyone resets.", day: "Call it a day: the job pauses, everyone resets, and the DM adds one piece of Fallout." }[g]);
  },
  r(el) { const k = el.dataset.k; R[k] = k === "diff" ? +el.dataset.v : el.dataset.v; if (k !== "aim") R.spoons = null; R.result = null; render(); },
  roll: doRoll,
  gamble: doGamble,
  async takeHit() {
    const c = clone(current()); const h = R.result && R.result.hit; if (!h) return;
    const notes = [];
    let mk = melting(c) || c.arch === "unmasked" ? 0 : h.mk, sp = h.k - mk;
    const fromSp = Math.min(c.sp, sp); c.sp -= fromSp; mk += sp - fromSp;
    if (melting(c)) mk = 0;
    loseMask(c, mk, notes);
    R.result.hit = null; R.result.notes.push(`Took the hit: ${fromSp} Spoon${fromSp === 1 ? "" : "s"}, ${mk} Mask.`, ...notes);
    await save(c); await addLog(`${c.name} takes a hit: ${fromSp} Spoons, ${mk} Mask.`);
  },
};
let armed = 0;
function el_confirm() { // two-click delete: first click arms, second within 3s deletes
  const now = Date.now(); if (now - armed < 3000) { armed = 0; return true; }
  armed = now; toast("Click Delete again to confirm.", "WARNING"); if (!inOBR) document.querySelector('[data-act="delete"]').textContent = "Click again to delete"; return false;
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT" || b.tagName === "TEXTAREA") return;
  const h = handlers[b.dataset.act]; if (h) h(b);
});
document.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.tab; render(); } });
document.addEventListener("input", e => {
  const el = e.target, a = el.dataset.act;
  if (el.id === "newName") draft.n = el.value;
  if (el.id === "newTrick") draft.tr = el.value;
  if (a === "rs") { R.spoons = +el.value; el.nextElementSibling.textContent = el.value; const c = current(); if (c && c.arch === "goblin") render(); }
  if (a === "rh") { R.helpers[el.dataset.id] = +el.value; el.nextElementSibling.textContent = el.value; }
  if (a === "hitmk") { const h = R.result.hit; h.mk = +el.value; el.nextElementSibling.textContent = `${h.mk} Mask · ${h.k - h.mk} Spoons`; }
});
document.addEventListener("change", async e => {
  const el = e.target, a = el.dataset.act; if (!a) return;
  if (a === "focus") return handlers.focus(el);
  if (a === "addSel") { addSel = el.value; return render(); }
  if (a === "rt") { R.trait = el.value; return; }
  if (a === "rc") { R[el.dataset.k] = el.checked; return; }
  if (a === "pref") { try { localStorage.setItem(el.dataset.k, el.checked ? "on" : "off"); } catch {} return; }
  const c = current(); if (!c) return;
  const x = clone(c);
  if (a === "name") x.name = el.value.trim() || "Unnamed";
  if (a === "arch") { const n = newChar(el.value, x.name); Object.assign(x, { arch: n.arch, sp: n.sp, mk: n.mk, st: "ok", ride: null }); if (el.value === "undx" || el.value === "mirror") x.traits = []; }
  if (a === "trait") { x.traits[+el.dataset.i][el.dataset.k] = el.value; }
  if (a === "name" || a === "arch") { await save(x); return syncTokens(x); }
  if (a === "copy" && el.value) { const o = chars[el.value]; x.copied = clone(traitsOf(o)); x.copiedFrom = o.name; x.used.copy = true; await addLog(`${x.name} mirrors ${o.name}.`); }
  await save(x);
});

/* ---------------- start ---------------- */
async function boot() {
  if (inOBR) {
    me.id = OBR.player.id; me.role = await OBR.player.getRole(); me.name = await OBR.player.getName();
    OBR.player.onChange(p => { if (p.role !== me.role) { me.role = p.role; render(); } });
    ingest(await OBR.room.getMetadata());
    OBR.room.onMetadataChange(m => { ingest(m); render(); });
    OBR.broadcast.onMessage(MSG, ev => toast(String(ev.data)));
    const th = await OBR.theme.getTheme(); document.documentElement.dataset.theme = th.mode === "LIGHT" ? "light" : "dark";
    OBR.theme.onChange(t => { document.documentElement.dataset.theme = t.mode === "LIGHT" ? "light" : "dark"; });
  } else {
    ingest(await readMeta());
    $("#demo").hidden = false;
  }
  render();
}
if (inOBR) OBR.onReady(boot); else boot();
