/** Registry of games shown on the overview page. Add an entry when adding a folder under games/. */
import { bubbleIcon } from "../games/bubble-pop/art";
import { critters } from "../games/critter-match/art";
import { drawEgg, eggFor } from "../games/egg-hatchery/art";
import { drawCritter } from "./shared/critter";
import { drawSpaIcon } from "../games/critter-spa/art";
import { drawClinicIcon } from "../games/critter-clinic/art";
import { drawHouseIcon } from "../games/doll-house/art";
import { drawWayHomeCard } from "../games/way-home/art";
import { drawCafeIcon } from "../games/critter-cafe/art";
import { drawBakeryIcon } from "../games/bakery/art";
import { drawPuddleRunCard } from "../games/puddle-run/art";
import { drawBounceTowerIcon } from "../games/bounce-tower/art";
import { drawSplashHoopsIcon } from "../games/splash-hoops/art";
import { drawPatch } from "../games/garden/art";
import type { Localized } from "./shared/i18n";
import type { PixelColors } from "./shared/pixel-canvas";
import { palette } from "./shared/theme";

export interface GameInfo {
  /** Folder name under games/. */
  id: string;
  title: Localized;
  description: Localized;
  /** Card icon: a pixel-art text grid, or a function drawing a canvas (hi-res procedural art). */
  icon: readonly string[] | (() => HTMLCanvasElement);
  iconColors?: PixelColors;
  /** Card background colour. */
  color: number;
  /** Shown as a wide card above the others (the Doll House hub). */
  featured?: boolean;
  /** Label for the best-score badge. Defaults to the shared "BEST". */
  bestLabel?: Localized;
}

/** Shown in this order on the overview: the Doll House hub first, then the games it links to. */
export const games: GameInfo[] = [
  {
    id: "doll-house",
    title: { en: "Doll House", sv: "Dockskåpet" },
    description: {
      en: "Your critters' home! Move them around and visit the spa.",
      sv: "Djurens hem! Flytta runt dem och hälsa på i spat.",
    },
    icon: () => drawHouseIcon().toCanvas(),
    color: palette.sky,
    featured: true,
  },
  {
    id: "egg-hatchery",
    title: { en: "Egg Hatchery", sv: "Äggkläckeriet" },
    description: {
      en: "Keep an egg warm and see who hatches!",
      sv: "Håll ägget varmt och se vem som kläcks!",
    },
    icon: () => drawEgg({ ...eggFor(palette.pink), pattern: "hearts" }, 1).toCanvas(),
    color: palette.lemon,
  },
  {
    id: "face-maker",
    title: { en: "Face Maker", sv: "Ansiktsfabriken" },
    description: {
      en: "Make your own critter: ears, eyes, colours and hats!",
      sv: "Gör ditt eget djur: öron, ögon, färger och hattar!",
    },
    icon: () =>
      drawCritter({
        species: "bunny",
        color: palette.lavender,
        eyes: "star",
        mouth: "open",
        cheeks: true,
        accessory: "crown",
        pattern: "none",
      }).toCanvas(),
    color: palette.pink,
  },
  {
    id: "critter-spa",
    title: { en: "Critter Spa", sv: "Djurspa" },
    description: {
      en: "Wash, dry, brush and feed your critters!",
      sv: "Tvätta, torka, borsta och mata dina djur!",
    },
    icon: () =>
      drawSpaIcon({
        species: "bunny",
        color: palette.pink,
        eyes: "happy",
        mouth: "open",
        cheeks: true,
        accessory: "none",
        pattern: "none",
      }),
    color: palette.mint,
  },
  {
    id: "critter-clinic",
    title: { en: "Critter Clinic", sv: "Djurdoktorn" },
    description: {
      en: "A critter feels poorly. Pick the right thing to make it better!",
      sv: "Ett djur mår dåligt. Välj rätt sak så blir det friskt!",
    },
    icon: () => drawClinicIcon().toCanvas(),
    color: palette.peach,
  },
  {
    id: "critter-match",
    title: { en: "Critter Match", sv: "Djurmemory" },
    description: {
      en: "Flip the cards and find the critter pairs! 1 or 2 players.",
      sv: "Vänd korten och hitta djurparen! 1 eller 2 spelare.",
    },
    icon: () => drawCritter(critters[0].look).toCanvas(),
    color: palette.lavender,
    bestLabel: { en: "FEWEST MOVES", sv: "MINST DRAG" },
  },
  {
    id: "bubble-pop",
    title: { en: "Bubble Pop", sv: "Bubbelpop" },
    description: {
      en: "Tap the bubbles before they float away!",
      sv: "Tryck på bubblorna innan de flyger iväg!",
    },
    icon: bubbleIcon,
    color: palette.sky,
  },
  {
    id: "way-home",
    title: { en: "Way Home", sv: "Hitta hem" },
    description: {
      en: "Guide a critter through the maze to its home!",
      sv: "Hjälp djuret genom labyrinten hem!",
    },
    icon: () => drawWayHomeCard().toCanvas(),
    color: palette.mint,
  },
  {
    id: "critter-cafe",
    title: { en: "Critter Café", sv: "Djurkaféet" },
    description: {
      en: "Make the food each critter wishes for, layer by layer!",
      sv: "Gör maten som djuren önskar sig, lager för lager!",
    },
    icon: () => drawCafeIcon().toCanvas(),
    color: palette.peach,
  },
  {
    id: "bakery",
    title: { en: "Bakery", sv: "Bageriet" },
    description: {
      en: "Bake a cake and decorate it any way you like!",
      sv: "Baka en tårta och dekorera den som du vill!",
    },
    icon: () => drawBakeryIcon().toCanvas(),
    color: palette.pink,
  },
  {
    id: "puddle-run",
    title: { en: "Puddle Run", sv: "Pölhoppet" },
    description: {
      en: "Run home through the garden! Tap to hop over puddles.",
      sv: "Spring hem genom trädgården! Tryck för att hoppa över pölar.",
    },
    icon: () => drawPuddleRunCard().toCanvas(),
    color: palette.sky,
  },
  {
    id: "bounce-tower",
    title: { en: "Bounce Tower", sv: "Studstornet" },
    description: {
      en: "Bounce up through clouds and pillows to the rainbow!",
      sv: "Studsa upp genom moln och kuddar till regnbågen!",
    },
    icon: () => drawBounceTowerIcon().toCanvas(),
    color: palette.lavender,
  },
  {
    id: "splash-hoops",
    title: { en: "Splash Hoops", sv: "Plaskringar" },
    description: {
      en: "Push a critter under the water and let go: fly through the hoops!",
      sv: "Tryck ner ett djur under vattnet och släpp: flyg genom ringarna!",
    },
    icon: () => drawSplashHoopsIcon().toCanvas(),
    color: palette.sky,
  },
  {
    id: "garden",
    title: { en: "Garden", sv: "Trädgården" },
    description: {
      en: "Plant seeds, water them and pick what grows!",
      sv: "Så frön, vattna dem och skörda det som växer!",
    },
    icon: () => drawPatch().toCanvas(),
    color: palette.mint,
  },
];
