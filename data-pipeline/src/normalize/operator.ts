import type {
  AmpPart,
  AmpPartKind,
  FocusNode,
  FocusNodeGroup,
  FocusSchool,
  FocusSchoolId,
  OperatorArcane,
} from "@cephalon-forge/shared";
import { AMP_BRACE_BONUS, AMP_BRACE_TEXT, AMP_FIRE } from "../authored/amps";
import type { IssueLog } from "../issues";
import type { RawArcane, RawMiscItem, RawMod } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";

/** Amp parts sit in Misc.json with this type. */
export const AMP_PART_TYPE = "Amp";

/** The folder in a part's internal name says which part it is; the Mote Amp's use the name. */
const PART_BY_FOLDER: Record<string, AmpPartKind> = {
  Barrel: "prism",
  Chassis: "scaffold",
  Grip: "brace",
};

const wikiUrl = (name: string) => `https://wiki.warframe.com/w/${name.replace(/ /g, "_")}`;

function partKind(raw: RawMiscItem): AmpPartKind | undefined {
  const folders = raw.uniqueName.split("/");
  const folder = folders[folders.length - 2] ?? "";
  if (PART_BY_FOLDER[folder]) return PART_BY_FOLDER[folder];
  const last = raw.name.split(" ").at(-1) ?? "";
  return (["prism", "scaffold", "brace"] as const).find((k) => k === last.toLowerCase());
}

/** Prisms, scaffolds and braces, with their stats from authored/amps.ts. */
export function normalizeAmpParts(raws: RawMiscItem[], dataset: string, log: IssueLog): AmpPart[] {
  const parts: AmpPart[] = [];
  for (const raw of raws) {
    if (raw.type !== AMP_PART_TYPE) continue;
    const part = partKind(raw);
    if (!part) {
      log.error("UNKNOWN_PART", `Amp part ${raw.name}: can't tell which part ${raw.uniqueName} is`);
      continue;
    }
    const mote = raw.name.startsWith("Mote ");
    let fire: AmpPart["fire"] = null;
    let bonus: AmpPart["bonus"] = null;
    if (part === "brace") {
      bonus = AMP_BRACE_BONUS[raw.name] ?? null;
      if (!bonus) log.error("MISSING_FIELD", `Amp brace ${raw.name}: no bonus written for it`);
    } else {
      if (!(raw.name in AMP_FIRE)) {
        log.error("MISSING_FIELD", `Amp ${part} ${raw.name}: no stats written for it`);
        continue;
      }
      fire = AMP_FIRE[raw.name] ?? null;
    }
    if (part === "brace" && !bonus) continue;
    parts.push({
      id: slugify(raw.name),
      name: raw.name,
      part,
      description: stripGameMarkup(raw.description ?? "") || (AMP_BRACE_TEXT[raw.name] ?? ""),
      fire,
      bonus,
      mote,
      wikiUrl: wikiUrl(mote ? "Mote Amp" : raw.name),
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return parts.sort((a, b) => a.name.localeCompare(b.name));
}

const OPERATOR_ARCANE_TYPES: Record<string, OperatorArcane["equips"]> = {
  "Operator Arcane": "operator",
  "Amp Arcane": "amp",
};

/** Magus and Emergence arcanes (Operator), Virtuos and Eternal arcanes (Amp). */
export function normalizeOperatorArcanes(
  raws: RawArcane[],
  dataset: string,
  log: IssueLog,
): OperatorArcane[] {
  const arcanes: OperatorArcane[] = [];
  for (const raw of raws) {
    const equips = raw.type ? OPERATOR_ARCANE_TYPES[raw.type] : undefined;
    if (!equips || raw.excludeFromCodex) continue;
    if (!raw.levelStats?.length) {
      log.error("MISSING_FIELD", `Arcane ${raw.name}: levelStats missing`);
      continue;
    }
    arcanes.push({
      id: slugify(raw.name),
      name: raw.name,
      equips,
      rarity: raw.rarity ?? "unknown",
      maxRank: raw.levelStats.length - 1,
      rankDescriptions: raw.levelStats.map((l) => l.stats.map(stripGameMarkup).filter(Boolean)),
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return arcanes.sort((a, b) => a.id.localeCompare(b.id));
}

/** The source's folder for each school, and a line on what it's for (wiki: Focus). */
const SCHOOLS: Record<string, { id: FocusSchoolId; name: string; description: string }> = {
  Attack: {
    id: "madurai",
    name: "Madurai",
    description: "Damage: Operator and Amp damage, and more Amp energy.",
  },
  Defense: {
    id: "vazarin",
    name: "Vazarin",
    description: "Protection: healing, and guarding allies from death.",
  },
  Tactic: {
    id: "naramon",
    name: "Naramon",
    description: "Melee and stealth: combo upkeep, and unseen Void Mode.",
  },
  Ward: {
    id: "unairu",
    name: "Unairu",
    description: "Toughness: armour, and stripping enemy defences.",
  },
  Power: {
    id: "zenurik",
    name: "Zenurik",
    description: "Energy: Warframe energy regeneration and ability efficiency.",
  },
};

const GROUPS: Record<string, FocusNodeGroup> = {
  Residual: "waybound",
  Stats: "passive",
  Active: "ability",
  Ultimate: "tauron",
};

const GROUP_ORDER: FocusNodeGroup[] = ["waybound", "passive", "ability", "tauron"];

/** The five Focus schools and their nodes (Mods.json, type "Focus Way"). */
export function normalizeFocusSchools(
  raws: RawMod[],
  dataset: string,
  log: IssueLog,
): FocusSchool[] {
  const nodes = new Map<FocusSchoolId, FocusNode[]>();
  for (const raw of raws) {
    if (raw.type !== "Focus Way") continue;
    // "/Lotus/Upgrades/Focus/Attack/Active/…": the school, then the group.
    const [, , , , folder, groupFolder] = raw.uniqueName.split("/");
    const school = folder ? SCHOOLS[folder] : undefined;
    const group = groupFolder ? GROUPS[groupFolder] : undefined;
    if (!school || !group) {
      log.warn("UNKNOWN_FOCUS", `Focus node ${raw.name}: can't place ${raw.uniqueName}`);
      continue;
    }
    const last = raw.levelStats?.at(-1)?.stats ?? [];
    const list = nodes.get(school.id) ?? [];
    list.push({
      id: slugify(raw.name),
      name: raw.name,
      group,
      maxRank: raw.fusionLimit ?? Math.max(0, (raw.levelStats?.length ?? 1) - 1),
      description: last
        .map(stripGameMarkup)
        .join(" ")
        // The source leaves a few numbers as placeholders.
        .replace(/\s*(by\s+)?\|[A-Z_]+\|%?/g, "")
        .replace(/(\d+\.\d{3,})/g, (n) => String(Math.round(Number(n) * 100) / 100))
        .trim(),
      source: { dataset, uniqueName: raw.uniqueName },
    });
    nodes.set(school.id, list);
  }
  return Object.entries(SCHOOLS)
    .filter(([, s]) => nodes.has(s.id))
    .map(([folder, s]) => ({
      ...s,
      source: { dataset, uniqueName: `/Lotus/Upgrades/Focus/${folder}` },
      nodes: nodes
        .get(s.id)!
        .sort(
          (a, b) =>
            GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
            a.name.localeCompare(b.name),
        ),
    }));
}
