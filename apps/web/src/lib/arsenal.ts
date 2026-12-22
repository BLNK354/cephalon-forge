import type { ArtFolder } from "./gameArt";

/** Every kind of equipment: the header's Arsenal menu and the home page's tiles. */
export const ARSENAL: {
  href: string;
  label: string;
  hint: string;
  art: { folder: ArtFolder; id: string };
}[] = [
  {
    href: "/warframes",
    label: "Warframes",
    hint: "Frames and their abilities",
    art: { folder: "warframes", id: "excalibur-umbra" },
  },
  {
    href: "/weapons",
    label: "Weapons",
    hint: "Primary, secondary and melee",
    art: { folder: "weapons", id: "soma-prime" },
  },
  {
    href: "/companions",
    label: "Companions",
    hint: "Sentinels, beasts, MOAs, Hounds",
    art: { folder: "companions", id: "carrier-prime" },
  },
  {
    href: "/archwings",
    label: "Archwings",
    hint: "Wings, arch-guns, arch-melee",
    art: { folder: "archwings", id: "amesha" },
  },
  {
    href: "/archwings#necramechs",
    label: "Necramechs",
    hint: "Bonewidow and Voidrig",
    art: { folder: "necramechs", id: "voidrig" },
  },
  {
    href: "/archwings#k-drives",
    label: "K-Drives",
    hint: "Boards and their mods",
    art: { folder: "kdrives", id: "bad-baby" },
  },
  {
    href: "/operator",
    label: "Operator",
    hint: "Amps, Focus and arcanes",
    art: { folder: "amp-parts", id: "raplak-prism" },
  },
  {
    href: "/builder/railjack/railjack",
    label: "Railjack",
    hint: "Plexus, parts and turrets",
    art: { folder: "railjacks", id: "railjack" },
  },
];
