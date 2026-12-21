// Full-screen dice overlay. The roll is already decided by the extension:
// this page only animates it, with the values passed in the URL hash.
import OBR from "./vendor/obr-sdk.js";
import DiceBox from "./vendor/dice-box.js";

export const MODAL_ID = "com.character-flaws/dice";
const inOBR = OBR.isAvailable;
const cap = document.getElementById("cap");
let closed = false;
const D2_UP = 1; // value printed on the coin's +Y face

let rollId = null, told = false;
function tellLanded() { // lets the extension window show the result
  if (told || !rollId) return; told = true;
  if (inOBR) OBR.broadcast.sendMessage("com.character-flaws/dice-landed", rollId, { destination: "LOCAL" }).catch(() => {});
  else parent.postMessage({ cf: "landed", id: rollId }, "*");
}
function close() {
  if (closed) return; closed = true; tellLanded();
  if (inOBR) OBR.modal.close(MODAL_ID).catch(() => {});
  else parent.postMessage("cf-dice-done", "*");
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

async function run() {
  let p;
  try { p = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { return close(); }
  if (!p || !Array.isArray(p.dice) || !p.dice.length) return close();
  rollId = p.id || null;
  setTimeout(close, 15000); // never leave the overlay up

  // The library merges dice of the same size, so sort by size to keep values and colours lined up.
  const dice = p.dice.map((d, i) => ({ ...d, i })).sort((a, b) => a.s - b.s || a.i - b.i);
  const groups = [];
  for (const d of dice) {
    const g = groups[groups.length - 1];
    if (g && g.s === d.s) g.n++; else groups.push({ s: d.s, n: 1 });
  }
  const notation = groups.map(g => `${g.n}d${g.s}`).join("+") + "@" + dice.map(d => d.v).join(",");

  let sound = true;
  try { sound = localStorage.getItem("cf-sound") !== "off"; } catch {}

  const box = new DiceBox("#box", {
    assetPath: "./dice-assets/",
    sounds: sound,
    volume: 60,
    shadows: true,
    theme_material: "none",
    theme_customColorset: { name: "cf-base", foreground: "#10202a", background: "#f4f1ea", outline: "none", texture: "none", material: "none" },
    baseScale: Math.min(110, Math.max(70, Math.min(innerWidth, innerHeight) / 7)),
    strength: 1.3,
  });
  await box.initialize();

  // One colour set per die: the roller's colour, and each helper's own colour.
  const sets = {};
  for (const d of dice) {
    const col = d.c || "#f4f1ea";
    if (!sets[col]) sets[col] = await box.DiceColors.makeColorSet({ name: "cf" + col, foreground: "#10202a", background: col, outline: "none", texture: "none", material: "none" });
  }
  let k = 0;
  const spawn = box.spawnDice.bind(box);
  box.spawnDice = (vec, existing) => {
    if (!existing) {
      const d = dice[k++ % dice.length];
      const cs = sets[d.c || "#f4f1ea"];
      box.colorData = cs; box.DiceFactory.applyColorSet(cs);
    }
    const out = spawn(vec, existing);
    // The library can't tell which side of a d2 coin is up, so read it from the coin's axis instead.
    const die = existing || box.diceList[box.diceList.length - 1];
    if (die && vec.type === "d2" && !die.cfFixed) {
      die.cfFixed = true;
      die.getFaceValue = function () {
        const up = this.body.quaternion.vmult({ x: 0, y: 1, z: 0 });
        const value = up.z > 0 ? D2_UP : 3 - D2_UP;
        return { value, label: String(value), reason: this.resultReason };
      };
    }
    return out;
  };

  await box.roll(notation);
  tellLanded();
  cap.innerHTML = `<div class="who">${esc(p.who)}</div><div class="out ${p.good ? "good" : "bad"}">${esc(p.outcome)}</div>${p.sub ? `<div class="sub">${esc(p.sub)}</div>` : ""}`;
  cap.classList.add("show");
  setTimeout(close, 2800);
}

if (inOBR) OBR.onReady(() => run().catch(close)); else run().catch(close);
