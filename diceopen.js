// Opens the full-screen 3D dice overlay (dice.html) for a roll that has already been made.
import OBR from "./vendor/obr-sdk.js";

export const DICE = "com.character-flaws/dice";       // broadcast channel
const DICE_ID = "com.character-flaws/dice";            // modal id, also used in dice.js
export const COLOR = { aon: "#e2492a", drama: "#ff4f8b", gambler: "#e0b020", goblin: "#ffc93c", gremlin: "#5fd08c", high: "#c9cfd6", jinx: "#9b6bd6", mirror: "#7fd6e0", over: "#4aa3df", steve: "#8a9a96", undx: "#b9c46a", unmasked: "#ff7a5c", wild: "#f06aa8" };
export const pref = k => { try { return localStorage.getItem(k) !== "off"; } catch { return true; } };

export const LANDED = "com.character-flaws/dice-landed"; // dice.js says this when the dice stop
const waiting = new Map(); // roll id -> resolve
let listening = false;
function landed(id) { const done = waiting.get(id); if (done) { waiting.delete(id); done(); } }

// Shows the dice. The promise resolves when they have landed (at once if this player turned 3D dice off).
export function showDice(p) {
  if (!p || !Array.isArray(p.dice) || !p.dice.length || !pref("cf-dice")) return Promise.resolve();
  const id = Math.random().toString(36).slice(2);
  const wait = new Promise(res => { waiting.set(id, res); setTimeout(() => landed(id), 12000); });
  const url = new URL("dice.html?v=6", import.meta.url).href + "#" + encodeURIComponent(JSON.stringify({ ...p, id }));
  if (OBR.isAvailable) {
    if (!listening) { listening = true; OBR.broadcast.onMessage(LANDED, ev => landed(ev.data)); }
    OBR.modal.open({ id: DICE_ID, url, fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true }).catch(() => landed(id));
    return wait;
  }
  document.querySelector("#diceFrame")?.remove();
  const f = Object.assign(document.createElement("iframe"), { id: "diceFrame", src: url, title: "Dice" });
  f.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;z-index:50;color-scheme:normal";
  document.body.append(f);
  return wait;
}
addEventListener("message", e => {
  if (e.data === "cf-dice-done") document.querySelector("#diceFrame")?.remove();
  if (e.data && e.data.cf === "landed") landed(e.data.id);
});
