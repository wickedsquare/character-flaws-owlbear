// Opens the full-screen 3D dice overlay (dice.html) for a roll that has already been made.
import OBR from "./vendor/obr-sdk.js";

export const DICE = "com.character-flaws/dice";       // broadcast channel
const DICE_ID = "com.character-flaws/dice";            // modal id, also used in dice.js
export const COLOR = { aon: "#e2492a", drama: "#ff4f8b", gambler: "#e0b020", goblin: "#ffc93c", gremlin: "#5fd08c", high: "#c9cfd6", jinx: "#9b6bd6", mirror: "#7fd6e0", over: "#4aa3df", steve: "#8a9a96", undx: "#b9c46a", unmasked: "#ff7a5c", wild: "#f06aa8" };
export const pref = k => { try { return localStorage.getItem(k) !== "off"; } catch { return true; } };

export function showDice(p) {
  if (!p || !Array.isArray(p.dice) || !p.dice.length || !pref("cf-dice")) return;
  const url = new URL("dice.html", import.meta.url).href + "#" + encodeURIComponent(JSON.stringify(p));
  if (OBR.isAvailable) {
    OBR.modal.open({ id: DICE_ID, url, fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true }).catch(() => {});
    return;
  }
  document.querySelector("#diceFrame")?.remove();
  const f = Object.assign(document.createElement("iframe"), { id: "diceFrame", src: url, title: "Dice" });
  f.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;z-index:50;color-scheme:normal";
  document.body.append(f);
}
addEventListener("message", e => { if (e.data === "cf-dice-done") document.querySelector("#diceFrame")?.remove(); });
