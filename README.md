# Mini Games

A collection of small touch-friendly browser games in TypeScript + [PixiJS](https://pixijs.com), with a shared kawaii-retro look. Static frontend only, built with Vite. Tasks run with [just](https://github.com/casey/just).

## Run

```sh
just dev       # dev server, also reachable on your local network (installs deps if needed)
just build     # typecheck + static build into dist/
just preview   # build, then serve dist/ on the network
just           # list all recipes
```

### Tests

`just test` (or `npm test`) runs browser smoke tests: it starts the Vite dev server, opens every page in headless Chrome and fails on any page or console error, then walks a Doll House trip (sick wish → doctor's bag → Critter Clinic → back). It uses the system Chrome at `/usr/bin/google-chrome`; set `CHROME_PATH` to use another. `node tests/smoke.mjs doll` runs only the tests whose name contains "doll". The Pages workflow runs the same tests before deploying, so a failure stops the deploy.

### Resetting progress

The small gear in the overview's top-right corner opens a panel for grown-ups. Each game with saved progress (Way Home level, Café orders, Pack & Go trips, Garden, best scores) has a reset button that must be held for 2 s; "start over" (held 3 s) erases everything, critters and postcards included, except the language. What each game saves is listed in `src/shared/progress.ts`; add new games there.

### Publishing

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/pages.yml`): https://bysse.github.io/mini-games/. The build uses a relative base, so it works from that subfolder. One-time setup: in the repository's Settings → Pages, set the source to "GitHub Actions". The workflow can also be run by hand from the Actions tab.

### Playing on a tablet

`just dev` listens on all interfaces. Vite prints a `Network:` URL such as `http://192.168.x.y:5173/`; open that on any device on the same Wi-Fi. If it doesn't load, allow port 5173 through the firewall (e.g. `sudo ufw allow 5173/tcp`).

On iPad/Android, "Add to Home Screen" gives a full-screen launcher.

## Layout

```
index.html              overview page (lists games)
src/overview/           overview page script + styles
src/games.ts            game registry shown on the overview
src/shared/             modules shared by all games
games/<id>/index.html   one page per game (auto-discovered by vite.config.ts)
games/<id>/main.ts      the game
games/<id>/art.ts       pixel art for the game
```

### Shared modules (`@shared/*`)

| Module            | What it does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `app.ts`          | `createGame()` – Pixi app with a fixed design resolution scaled to fit; `view` gives the full visible area for edge-to-edge backgrounds |
| `theme.ts`        | Pastel palette, pixel font (self-hosted, works offline)                      |
| `pixel.ts`        | `artTexture()` – crisp Pixi texture from `PixelArt`                         |
| `pixel-canvas.ts` | Text-grid pixel art for DOM pages (overview flags)                           |
| `pixel-draw.ts`   | `PixelArt` – procedural pixel art (ellipses, polygons, lines, auto ink outline, shading helpers); use this for new, higher-resolution art |
| `critter.ts`      | Parametric 48×48 kawaii critters (`CritterLook`: species, colour, eyes, mouth, cheeks, accessory, pattern, shiny) + expressions, `randomLook`, `randomName`; hatch-only traits (`HATCH_SPECIES`, `HATCH_COLORS`, `HATCH_PATTERNS`, `HATCH_ACCESSORIES`), `hatchLook()` for eggs, `isHatchOnly`/`hasHatchOnly`, `rarity()` (common, rare, super-rare: hatch-only species or shiny) |
| `critter-sprite.ts` | `CritterSprite` (blinks, breathes, hops, reacts; `overlay` for things drawn on the fur that move with it) and cached `critterTexture` |
| `effects.ts`      | Shared juice: `floatHearts`, `sparkleBurst`, `pixelBurst`, `confettiRain`, heart/sparkle art |
| `collection.ts`   | The player's critters, shared by all games (hatched, made, cared for)       |
| `nav.ts`          | Links between games: `gameHref(id, { critter, critters, from })`, `?critter=` (`critterParams()` reads a comma-separated group), back button returns to the calling game |
| `vacation.ts`     | `MAX_CRITTERS` (24), `VACATION_FROM` (12), `isHouseFull()`, `wantsVacations()`, `vacationCandidates()` (the N + 2 oldest with N over the limit), `vacationWeight()`, `MAX_GROUP` (4), `houseFullCard()`, `sendOnVacation()`/`sendGroupOnVacation()` and postcards |
| `season.ts`       | the real calendar and clock: `season()` from the month (or `?season=`), `isChristmasTime()`, `isNightTime()` for 19:00–07:00 (or `?time=night\|day`) and `nextSunChange()`, `isBirthday(born)` |
| `music.ts`        | generated background music in five moods (`playMusic("calm" \| "night" \| "dance" \| "march" \| "waltz")`, `stopMusic()`) |
| `voice.ts`        | Critter voices: `chirp(look, name)` – each critter's signature tune (one note per name syllable, species range, stable per critter); `babble(look)` giggles |
| `drag.ts`         | `draggable()` one-finger dragging in design coordinates                      |
| `i18n.ts`         | `strings({ en, sv })`, shared `common` strings, language persisted from the overview switch |
| `ui.ts`           | `label()`, `panel()`, `button()`, `IconButton`, `messageCard()`, `toast()` in the retro style |
| `chrome.ts`       | Back-to-overview button                                                      |
| `tween.ts`        | Promise-based tweens with easings; pass an `owner` to stop when it's destroyed |
| `sound.ts`        | Synthesised blips via Web Audio (auto-unlocked on first touch)               |
| `storage.ts`      | Safe localStorage + best scores (`lowerIsBetter` for moves/time)             |
| `basket.ts`       | The Garden's basket of picked harvest: read it, count it, add to it and take from it (Garden, Bakery, the Doll House picnic, the progress summary); always reads storage fresh |
| `pick-critter.ts` | The critter a game plays with: `pickCritter({ starter, only, remember, otherwise })` takes `?critter=`, else the game's last one (`rememberCritter()`), else the first or a random one of those allowed, falling back to the game's own starter critter; `critterChoices()` for the list alone |
| `news.ts`         | Notes games leave for the Doll House (`tellHouse("healed" \| "pampered", critterId)`); the house reads and clears them (`takeNews()`) when it opens or comes back from the browser's page cache |
| `table-cake.ts`   | The Bakery's finished cake waiting on the Doll House kitchen table (small pixel art), bites taken out until it's eaten; `tableCakeIcon()` shrinks it for the eat wish's bubble |
| `random.ts`, `math.ts` | Small helpers                                                           |
| `base.css`        | Full-screen, no-scroll, no-zoom page styles for game pages                   |

## Games

- **Bubble Pop** – tap the rising bubbles before they float away; 3 hearts.
- **Critter Match** – flip cards to find pairs of pixel critters on a board of 8, 12 or 18 pairs (picked with little board pictures under the title card, remembered); the cards size themselves to fit the screen. 1 player (fewest moves, best kept per board size) or 2 players taking turns.
- **Egg Hatchery** – pick an egg, tap and rub it warm until it cracks; the critter that hatches joins your album. Eggs can give things Face Maker can't: about 1 in 4 hatches with a hatch-only colour (gold, midnight), pattern (rainbow, stars, hearts) or accessory (halo, wings, star clip), and about 1 in 20 eggs is golden or starry and holds a rare species (dragon, unicorn, penguin, owl). Shiny critters stay rare too. Each hatch leaves its nest resting: at most three eggs hatch in five minutes, and an empty nest's little clock fills up until a new egg pops in (`?eggs=free` turns the limit off). While a nest rests, drag one of your critters onto it to brood: it dozes there with little z's and hearts and the nest fills three times faster, and a tap sends it off again.
- **Face Maker** – build a critter from parts with picture-only choices and save it to the collection. Hatch-only traits aren't offered, except a hatched critter's own while editing it.
- **Critter Spa** – soap, shower, towel, brush and feed a critter from the collection.
- **Doll House** – the collection's home: six rooms on three floors (bedroom, nursery, living room, kitchen, playroom, bathroom); tap a room to zoom in, arrows walk between rooms. Drag critters onto the bed, sofa, slide or into the tub, or out onto the lawn to play in the yard (anywhere on the grass the screen shows, near or far, and in portrait also in front of the house; rotating the tablet moves them aside and back again); day and night follow the clock (night from 19:00 to 07:00; the moon/sun button switches until the next sunset or sunrise, and `?time=night|day` tries them out): when night falls critters yawn and a couple go to bed, and at sunrise sleepers wake up, birds sing and one drops by; lamps, fridge and stove. Tap a window to draw its curtains, open the fridge and drag a snack to a hungry critter, or pop the bubbles floating up from the bath. Soft generated music plays from the living-room radio; tap it to switch between a calm tune (a lullaby at night), a toy march, a waltz, a dance tune that gets everyone dancing, and off (remembered). The tub opens the Spa, the mirror opens Face Maker (editing that critter), the nest opens Egg Hatchery, the playroom toy box opens Bubble Pop and Critter Match, the stove opens the Critter Café (with the critter dropped on it as the first customer), the cake on the kitchen table opens the Bakery, the garden gate on the lawn opens Way Home, the garden patch on the right opens the Garden, and Back returns to the house. With 3+ foods in the Garden's basket, a picnic basket appears on the lawn: tap it for a picnic where every critter gathers round a blanket with the harvest; drag food to a critter to feed it, and when it's all eaten the flowers go into a vase on the kitchen table. A cake finished in the Bakery takes the plain cake's place on the kitchen table, looking just as it was decorated; tapping it while critters are in the kitchen (or dropping a critter on the table) takes a bite, and after three bites the plain cake is back. Critters wander on their own now and then (across the room, next door, out into the yard and back, or over to say hi), and idle ones bounce the playroom ball, nap on the sofa or admire themselves in the bedroom mirror (at night they only nap, and sleep on until morning). Hold a piece of furniture (bed, sofa, vanity, table, radio, toy box, ball, plant or a lamp) until it wiggles, then drag it to another spot or room: it settles on the floor (or ceiling or wall) of the room under it, springs back if there's no space (dropped on another big piece, the two swap places; lamps, the radio, ball and plant can stand in front of big pieces), and critters in the bed or on the sofa ride along (remembered). A mailbox on the lawn raises its flag when a vacation postcard arrives (about 2 minutes after the trip); tap it to open the card, which then goes on the fridge. The weather follows the real season (rain, falling leaves in autumn, snow in winter with a snowman on the lawn, and in December a tree in the nursery and lights on the roof) and changes every few minutes; `?season=winter|spring|summer|autumn|christmas` and `?weather=clear|rain|snow|leaves` try them out. On a critter's birthday (the day it hatched or was made, a year or more on) it sparkles, floats hearts and chirps happily now and then. Touch the screen and nearby critters lean to look at your finger. Two critters out in the yard play catch now and then (one alone bounces a ball). Visitors drop by: a bird on the roof, a mouse from its hole in the kitchen, and in spring and summer a butterfly; tap them and they scurry or fly off. Critters left side by side snuggle; one shows a wish bubble 10 s into a visit and then 10 s after the last one ends — bath, nap, cake (the Bakery cake itself when one is on the table), slide or music — that fades quietly after 40 s if nobody grants it. About one wish in five is feeling poorly instead (a thermometer; not again within an hour of a visit to the doctor): tapping it shows a doctor's bag that opens Critter Clinic with that critter, and back home it hops about happily. Tapping a critter shows its wish straight away; tapping it again is like tapping the bubble. With more than 12 critters the oldest ones wish for a vacation (with N over 12, only the N + 2 oldest may go, so the newest always stay; common critters wish 3× as often as rare ones, super-rare ones about a tenth as often as common); the others still wish for ordinary things. Tapping a vacation wish opens a picker with everyone who may go, the wishing critter already packed: tap faces to bring up to three friends along (a suitcase badge marks who's going), then the big suitcase button opens Pack & Go for the group.
- **Critter Clinic** – opened from a Doll House critter that feels poorly, or from its overview card with a random critter from the collection. It sits on the exam bed with one or two little ailments, each shown on the fur and as a badge at the top: sniffles (a drip and sneezes; the tissue), a boo-boo (a scrape; a plaster that stays on), a fever (flushed cheeks and heat lines; hold the cold cloth on its head) or a tummy ache (a grumbly swirl; a spoon of syrup). The wrong tool only tickles; the right tool's badge gets a star, and the next tool wiggles as a hint after a while. All better: a star sticker, confetti and home (or again).
- **Way Home** – guide a critter through a hedge maze to its house: it walks along the paths towards your finger. Mazes grow over 12 levels from 4×3 to 14×9 (and turn to fit a portrait tablet), and once all 12 are cleared each maze is a random one from levels 7–12; up to three hearts wait in dead ends as treats.
- **Critter Café** – critters come to the counter with an order in a thought bubble (sandwich, cake or ice cream); tap the ingredients in the right order to stack it. Wrong layers slide off, the next layer pulses, a stuck kid gets a hint. Orders grow from 1 to 4 fillings; coins fill a tip jar.
- **Bakery** – free play, no orders or timer: pick a shape (round cake, heart cake, cupcake, cookie) and a batter (vanilla, chocolate, strawberry, mint), drag the tin into the oven (or tap it), and out comes the bake. Decorate it like a little drawing app: pick an icing bag and draw with a finger, drag a sprinkle jar over the cake and shake it (tap a jar and it shakes itself), drag on candles, hearts, stars and cherries (tap one and it hops on), plus anything picked in the Garden as bonus toppings (nothing gets used up). Placed toppings can be dragged to a new spot or off the cake. The big arrow undoes the last thing. The tick sends the cake to the Doll House kitchen table and a critter comes to admire it. The decorating lives in `games/bakery/decorate.ts`, which knows nothing about cakes, so another game (a pizza place) can reuse it with its own base, colours and toppings.
- **Garden** – pick a seed packet or the watering can, then tap a bed. Each watering lets a plant grow one stage (seed, sprout, young, bud, ripe) about 12 s later, even while the game is closed; nothing ever dies. Tap ripe plants to pick them into the basket while your critter helps.
- **Sky Hop** (no overview card; a Doll House secret for winged critters) – only critters with wings (owls, dragons, or anyone wearing the wings accessory) can play. Tap a winged critter in the Doll House and a wings button pops up over it; that opens Sky Hop with that critter. Tap to flap through rings and collect stars on the way to a floating island. Bumping a sleepy cloud just puffs it and slows you down, and the cloud sea bounces you back up, so a flight always ends with a happy landing. Trait games are listed in `traitGames` in `games/doll-house/portals.ts`.
- **Puddle Run** – the chosen critter runs through the garden by itself; tap anywhere to hop over puddles and snails, bounce high on mushrooms and pick berries on the way. Bumping into something only makes it stumble. Each run is a short course (about 40 s) that ends at the critter's own house with a celebration. The garden follows the real season (`?season=` to try others): blossom, summer green, autumn leaves or snow, with parallax hills, trees and fence. `course.ts` lays out the spacing so young kids always have time to land and see what's next.
- **Rainbow Slide** (no overview card; unicorns only, from the Doll House) – tap a unicorn in the Doll House and a rainbow button pops up. Draw a rainbow with a finger; the unicorn slides along it collecting stars and leaps off the end into its cloud, which always catches it. Five stars make a round.
- **Bounce Tower** – a critter from the collection bounces by itself. Slide a finger left or right to steer it up a tower of clouds and pillows to a rainbow at the top, catching stars on the way (tilt steering can be switched on). A missed jump lands softly on a big pillow just below, so there is nothing to lose. Rounds grow longer, and later ones add drifting clouds.
- **Splash Hoops** – up to three of your critters float in a pool. Press one down under the water and let go: the deeper the press, the higher it flies, and it shoots off away from the way you pulled, like a slingshot. A dotted arc shows the shot. Fly through the hoops hanging from balloons; six hoops make a round, ending with a party. Landing on the rubber duck makes it squeak, and the swim ring bounces you back up. Heavy critters arc fast and splash big, light ones float, slimes and frogs bounce. There are no misses, only splashes. The water is a row of springy columns (`stepWater`): pressing dents it and splashes send waves along it.
- **Penguin Slide** (no overview card; penguins only, from the Doll House) – tap a penguin in the Doll House and a sliding-penguin button pops up. The penguin belly-slides down a snowy hill seen from above; drag to steer through fish rings, jump off snow bumps and catch fish in the air. Bumping a sleepy snowdrift only puffs snow and slows it down. Each slide ends with a splash into a pool.
- **Starry Sky** (no overview card; critters with the stars pattern, from the Doll House) – tap a star-patterned critter in the Doll House and a night-sky button pops up. The critter watches from a hill while you slide a finger from star to star, in any order; each finished constellation turns into a little pixel animal (bunny, fish, cat, bird, critter, turtle) that hops, swims or flies across the sky. Three make a round, ending in shooting stars.
- **Owl Night Hunt** (no overview card; owls only, from the Doll House) – tap an owl in the Doll House and an owl-eyes button pops up (next to Sky Hop's wings). The owl's big eyes light a circle in the moonlit garden wherever you drag; find the sleepy fireflies, hedgehog, teddy and friends shown as shadows in the tray, and when all are found the garden lights up.
- **Crystal Cave** (no overview card; shiny critters only, from the Doll House) – tap a shiny critter in the Doll House and a crystal button pops up. The critter glows in a dark cave; touch or strum eight pentatonic crystals to light them and make music. Now and then they hum a short tune to echo back (every answer is praised), and lighting all of them makes the cave shimmer in rainbow colours.
- **Lantern Night** (no overview card; dragons only, from the Doll House) – tap a dragon in the Doll House and a lantern button pops up (next to Sky Hop's wings). In a dusky garden, tap a sleepy paper lantern and the dragon flies over and puffs warm sparks to light it; when every lantern glows, fireflies come out and the pond fills with moonlight.
- **Pack & Go** (no overview card; reached from a vacation wish) – the house holds 24 critters (when it's full the Egg Hatchery closes and Face Maker can't save new ones), and with more than 12 the oldest critters wish for a vacation in the Doll House: tap a critter to see it, and pick up to three friends to come along. Granting it opens a packing puzzle (`?critter=<id>` or `?critter=<id>,<id>,…` for a group): clothes (shirt, trousers, socks, scarf, towel, jumper, dress, shoes, cap) are cut to exactly fill the suitcase; drag them in and tap to turn. Then the critters leave for good (a group climbs on top of the suitcase and rolls off together) and each one's postcard (beach, snow or camping, with a stamp, a short greeting and "hugs, name") appears on the Doll House fridge. Puzzles grow from a tiny 3×2 to 7×5 with each trip, then each trip picks one of those sizes at random; a group's suitcase is one size bigger per friend, up to 7×5; on the first three trips the clothes already lie the right way round and the hint comes sooner.

## Art style

Kawaii retro: pastel palette with a dark plum ink outline, chunky pixel panels with hard drop shadows, the *VT323* pixel font (readable for kids: clear digits and å ä ö), and characters with little faces and blush cheeks. All game art is drawn procedurally with `PixelArt` at roughly 24–48 px and shown at 2.5–7 design units per pixel (see `src/shared/critter.ts`, `games/*/art.ts`). Small hand-placed details use `PixelArt.grid()`. Use the shared effects (`floatHearts`, `sparkleBurst`, `pixelBurst`, `confettiRain`) so celebrations look the same everywhere.

Keep one pixel size per kind of thing in a scene instead of scaling art to in-between sizes (mixed pixel sizes look off). In the Doll House: the house at `A`, furniture and everything else in the world at `F`, critters and what belongs to them (wish bubble, the egg) at `C`; draw new art at the size it should appear rather than scaling it. Give art that fills its canvas a 1 px outline margin (`new PixelArt(w, h, 1)`) so the outline isn't cut off at the edges.

All text goes through `strings({ en, sv })`: the players are kids who read Swedish better than English, so keep words few and short.

## Adding a game

1. Copy a game folder (e.g. `games/egg-hatchery/`) to `games/<id>/` and change `main.ts`/`art.ts`.
2. Add an entry to `src/games.ts` (titles and descriptions in English and Swedish).

The build picks up the new page automatically.
