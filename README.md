# Character Flaws for Owlbear Rodeo

An Owlbear Rodeo extension for the Character Flaws tabletop RPG.

- **Sheet:** name, archetype, traits (Aim High, Aim Low, Trick), Spoons and Mask, Meltdown status, Recharge, Tricks, compels and archetype actions (Overdo It, Discover a trait, Mirror copies).
- **Roll:** do a thing, attack or defend. It applies every archetype's dice rules (Dice Goblin's bag, Jinx, Wild Card, All or Nothing, Gambler, Chaos Gremlin, Unmasked's Contagious Glitches, Drama Queen), Unmasking, helpers, Running on Empty and hits. Spoons and Mask update automatically, and the table sees each result.
- **Party:** everyone's Spoons and Mask. The DM gets End scene, Catch Your Breath, Call it a day and End the job.
- **Tokens:** making a character drops a token, colour-coded by archetype, in the middle of your view. Renaming the character or changing its archetype updates its token, and deleting the character removes it. Place token on the sheet drops another.
- **3D dice:** every roll is thrown as animated 3D dice with sound, on everyone's screen. Your dice are your archetype's colour and helpers' dice are theirs. The result is decided by the extension first, so the dice always show the real roll. Each player can turn off 3D dice or the sound on the Roll tab.
- **Log:** the last 20 rolls and events.

Everything is stored in the Owlbear room, so it stays with the room and syncs live.

## Install

1. In Owlbear Rodeo, open your profile → **Extensions** → **Add Custom Extension**.
2. Paste the manifest link: `https://wickedsquare.github.io/character-flaws-owlbear/manifest.json`
3. Open a room, click the room's extension menu, and turn on **Character Flaws**.

## Host it on GitHub Pages

Repository **Settings → Pages → Build and deployment**: Source "Deploy from a branch", branch `main`, folder `/ (root)`. The site appears at `https://wickedsquare.github.io/character-flaws-owlbear/` a minute later.

## Files

- `manifest.json`: what Owlbear reads to install the extension.
- `index.html`, `style.css`, `app.js`: the extension window.
- `tokens/`: one token image per archetype.
- `dice.html`, `dice.js`, `diceopen.js`: the full-screen 3D dice overlay. `background.html`/`background.js` keep listening for other players' rolls while the extension window is closed.
- `vendor/dice-box.js`, `dice-assets/sounds/`: @3d-dice/dice-box-threejs v0.0.12 with three.js and cannon-es, and its dice sounds (MIT licence, see `vendor/dice-box.LICENSE.txt`).
- `rules.js`: archetypes, example traits and dice rules, with no Owlbear code.
- `vendor/obr-sdk.js`: the Owlbear Rodeo SDK v3.1.0 (MIT licence), bundled so nothing loads from a CDN.

Opening `index.html` outside Owlbear runs it in demo mode, with data kept in that browser.
