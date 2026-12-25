import type { CharacterClasses } from "../engine/players";
import janitorImg from "../assets/characters/Janitor.webp";
import sentinelImg from "../assets/characters/Sentinel.webp";
import survivorImg from "../assets/characters/Survivor.webp";
import xenobiologistImg from "../assets/characters/Xenobiologist.webp";
import labRatImg from "../assets/characters/Lab-Rat.webp";
import hackerImg from "../assets/characters/Hacker.webp";

export const CHARACTER_IMAGES: Partial<Record<CharacterClasses, string>> = {
  cleaner: janitorImg,
  watchman: sentinelImg,
  survivor: survivorImg,
  astrobiologist: xenobiologistImg,
  rabbit: labRatImg,
  hacker: hackerImg,
};
