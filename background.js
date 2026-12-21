// Runs for every player while the room is open, even with the popover closed,
// so everyone sees the dice when someone else rolls.
import OBR from "./vendor/obr-sdk.js";
import { DICE, showDice } from "./diceopen.js?v=5";

OBR.onReady(() => {
  OBR.broadcast.onMessage(DICE, ev => showDice(ev.data));
});
