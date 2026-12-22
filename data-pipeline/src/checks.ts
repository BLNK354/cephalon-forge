import {
  AbilityListSchema,
  ArcaneListSchema,
  ArchwingListSchema,
  ArchwingModListSchema,
  archwingModFits,
  CompanionListSchema,
  CompanionModListSchema,
  CompanionPartListSchema,
  WeaponPartListSchema,
  MODULAR_COMPANION_PARTS,
  companionModFits,
  KNOWN_POLARITIES,
  ModListSchema,
  NecramechListSchema,
  KDriveListSchema,
  KDriveModListSchema,
  KDrivePartListSchema,
  AmpPartListSchema,
  FocusSchoolListSchema,
  PlexusModListSchema,
  RailjackArmamentListSchema,
  RailjackComponentListSchema,
  RailjackListSchema,
  RAILJACK_COMPONENT_KINDS,
  RAILJACK_COMPONENT_STATS,
  PLEXUS_ABILITY_TYPES,
  type PlexusMod,
  type Railjack,
  type RailjackArmament,
  type RailjackComponent,
  OperatorArcaneListSchema,
  KDRIVE_PART_KINDS,
  NecramechModListSchema,
  ShardListSchema,
  WarframeListSchema,
  WeaponArcaneListSchema,
  WeaponListSchema,
  WeaponModListSchema,
  weaponArcaneFits,
  weaponModFits,
  type Ability,
  type Arcane,
  type Archwing,
  type ArchwingMod,
  type Companion,
  type CompanionMod,
  type CompanionPart,
  type Mod,
  type Necramech,
  type KDrive,
  type KDriveMod,
  type KDrivePart,
  type AmpPart,
  type FocusSchool,
  type OperatorArcane,
  type NecramechMod,
  type Shard,
  type Warframe,
  type Weapon,
  type WeaponArcane,
  type WeaponPart,
  weaponPartFits,
  type WeaponMod,
} from "@cephalon-forge/shared";
import type { IssueLog } from "./issues";

export interface Catalog {
  warframes: Warframe[];
  abilities: Ability[];
  mods: Mod[];
  arcanes: Arcane[];
  shards: Shard[];
  weapons: Weapon[];
  weaponMods: WeaponMod[];
  weaponArcanes: WeaponArcane[];
  weaponParts: WeaponPart[];
  companions: Companion[];
  companionMods: CompanionMod[];
  companionParts: CompanionPart[];
  archwings: Archwing[];
  archwingMods: ArchwingMod[];
  necramechs: Necramech[];
  necramechMods: NecramechMod[];
  kdrives: KDrive[];
  kdriveParts: KDrivePart[];
  kdriveMods: KDriveMod[];
  ampParts: AmpPart[];
  operatorArcanes: OperatorArcane[];
  focusSchools: FocusSchool[];
  railjacks: Railjack[];
  railjackComponents: RailjackComponent[];
  railjackArmaments: RailjackArmament[];
  plexusMods: PlexusMod[];
}

/** Schema, duplicate, reference and vocabulary checks on a normalized catalog. */
export function checkCatalog(catalog: Catalog, log: IssueLog): void {
  const schemaChecks = [
    ["warframes", WarframeListSchema.safeParse(catalog.warframes)],
    ["abilities", AbilityListSchema.safeParse(catalog.abilities)],
    ["mods", ModListSchema.safeParse(catalog.mods)],
    ["arcanes", ArcaneListSchema.safeParse(catalog.arcanes)],
    ["shards", ShardListSchema.safeParse(catalog.shards)],
    ["weapons", WeaponListSchema.safeParse(catalog.weapons)],
    ["weaponMods", WeaponModListSchema.safeParse(catalog.weaponMods)],
    ["weaponArcanes", WeaponArcaneListSchema.safeParse(catalog.weaponArcanes)],
    ["weaponParts", WeaponPartListSchema.safeParse(catalog.weaponParts)],
    ["companions", CompanionListSchema.safeParse(catalog.companions)],
    ["companionMods", CompanionModListSchema.safeParse(catalog.companionMods)],
    ["companionParts", CompanionPartListSchema.safeParse(catalog.companionParts)],
    ["archwings", ArchwingListSchema.safeParse(catalog.archwings)],
    ["archwingMods", ArchwingModListSchema.safeParse(catalog.archwingMods)],
    ["necramechs", NecramechListSchema.safeParse(catalog.necramechs)],
    ["necramechMods", NecramechModListSchema.safeParse(catalog.necramechMods)],
    ["kdrives", KDriveListSchema.safeParse(catalog.kdrives)],
    ["kdriveParts", KDrivePartListSchema.safeParse(catalog.kdriveParts)],
    ["kdriveMods", KDriveModListSchema.safeParse(catalog.kdriveMods)],
    ["ampParts", AmpPartListSchema.safeParse(catalog.ampParts)],
    ["operatorArcanes", OperatorArcaneListSchema.safeParse(catalog.operatorArcanes)],
    ["focusSchools", FocusSchoolListSchema.safeParse(catalog.focusSchools)],
    ["railjacks", RailjackListSchema.safeParse(catalog.railjacks)],
    ["railjackComponents", RailjackComponentListSchema.safeParse(catalog.railjackComponents)],
    ["railjackArmaments", RailjackArmamentListSchema.safeParse(catalog.railjackArmaments)],
    ["plexusMods", PlexusModListSchema.safeParse(catalog.plexusMods)],
  ] as const;
  for (const [name, result] of schemaChecks) {
    if (!result.success) {
      for (const issue of result.error.issues.slice(0, 20)) {
        log.error("SCHEMA", `${name}[${issue.path.join(".")}]: ${issue.message}`);
      }
    }
  }

  for (const [name, list] of Object.entries(catalog) as [string, { id: string }[]][]) {
    const seen = new Set<string>();
    for (const { id } of list) {
      if (seen.has(id)) log.error("DUPLICATE_ID", `${name}: duplicate id "${id}"`);
      seen.add(id);
    }
  }

  for (const [name, list] of Object.entries(catalog) as [
    string,
    { source: { uniqueName: string } }[],
  ][]) {
    const seen = new Set<string>();
    for (const { source } of list) {
      if (seen.has(source.uniqueName)) {
        log.error("DUPLICATE_SOURCE", `${name}: uniqueName ${source.uniqueName} appears twice`);
      }
      seen.add(source.uniqueName);
    }
  }

  const abilityIds = new Set(catalog.abilities.map((a) => a.id));
  const warframeIds = new Set(catalog.warframes.map((w) => w.id));

  for (const w of catalog.warframes) {
    for (const abilityId of w.abilityIds) {
      if (!abilityIds.has(abilityId)) {
        log.error("MISSING_REFERENCE", `${w.name}: ability "${abilityId}" not in catalog`);
      }
    }
  }
  for (const m of catalog.mods) {
    if (m.compatibility.kind === "warframe-specific") {
      for (const id of m.compatibility.warframeIds) {
        if (!warframeIds.has(id)) {
          log.error("MISSING_REFERENCE", `Mod ${m.name}: Warframe "${id}" not in catalog`);
        }
      }
    }
  }

  checkWeapons(catalog, log);
  checkCompanions(catalog, log);
  checkVehicles("Archwing", catalog.archwings, catalog.archwingMods, 8, log);
  checkVehicles("Necramech", catalog.necramechs, catalog.necramechMods, 12, log);
  checkVehicles("K-Drive", catalog.kdrives, catalog.kdriveMods, 8, log);
  // Every board takes a nose, reactor and jet (synthetic fixtures have no K-Drives at all).
  for (const part of KDRIVE_PART_KINDS.filter((p) => p !== "board")) {
    if (catalog.kdrives.length > 0 && !catalog.kdriveParts.some((p) => p.part === part)) {
      log.error("MISSING_REFERENCE", `No K-Drive ${part}s in the catalog`);
    }
  }
  checkOperator(catalog, log);
  checkRailjack(catalog, log);

  for (const s of catalog.shards) {
    if (new Set(s.effects.map((e) => e.id)).size !== s.effects.length) {
      log.error("DUPLICATE_ID", `${s.name}: duplicate effect id`);
    }
  }

  const known = new Set<string>(KNOWN_POLARITIES);
  const seenPolarities = new Map<string, number>();
  const note = (p: string) => seenPolarities.set(p, (seenPolarities.get(p) ?? 0) + 1);
  for (const w of catalog.warframes) {
    [...w.polarities.aura, ...w.polarities.normal].forEach(note);
    if (w.polarities.exilus) note(w.polarities.exilus);
  }
  catalog.mods.forEach((m) => note(m.polarity));
  for (const w of catalog.weapons) {
    w.polarities.normal.forEach(note);
    if (w.polarities.exilus) note(w.polarities.exilus);
    if (w.polarities.stance) note(w.polarities.stance);
  }
  catalog.weaponMods.forEach((m) => note(m.polarity));
  catalog.companions.forEach((c) => c.polarities.forEach(note));
  catalog.companionMods.forEach((m) => note(m.polarity));
  catalog.archwings.forEach((a) => a.polarities.forEach(note));
  catalog.archwingMods.forEach((m) => note(m.polarity));
  catalog.necramechs.forEach((n) => n.polarities.forEach(note));
  catalog.necramechMods.forEach((m) => note(m.polarity));
  catalog.kdrives.forEach((k) => k.polarities.forEach(note));
  catalog.kdriveMods.forEach((m) => note(m.polarity));
  for (const [p, count] of seenPolarities) {
    if (!known.has(p))
      log.warn("UNKNOWN_POLARITY", `Polarity "${p}" used ${count}× is not recognised`);
  }
  for (const p of ["aura", "universal"]) {
    if (seenPolarities.has(p)) {
      log.info(
        "UNVERIFIED_POLARITY",
        `Source polarity "${p}" used ${seenPolarities.get(p)}×; its in-game meaning must be verified before capacity rules use it`,
      );
    }
  }
}

/** References and coverage for weapons: every mod and arcane fits something, every weapon gets mods. */
function checkWeapons(catalog: Catalog, log: IssueLog): void {
  const weaponIds = new Set(catalog.weapons.map((w) => w.id));
  const weaponModIds = new Set(catalog.weaponMods.map((m) => m.id));
  for (const m of catalog.weaponMods) {
    for (const id of m.incompatibleModIds) {
      if (!weaponModIds.has(id)) {
        log.error(
          "MISSING_REFERENCE",
          `Weapon mod ${m.name}: incompatible mod "${id}" not in catalog`,
        );
      }
    }
    const c = m.compatibility;
    if (c.kind !== "rule") continue;
    for (const id of c.weaponIds ?? []) {
      if (!weaponIds.has(id)) {
        log.error("MISSING_REFERENCE", `Weapon mod ${m.name}: weapon "${id}" not in catalog`);
      }
    }
    if (m.sourceVariant !== "pvp" && !catalog.weapons.some((w) => weaponModFits(m, w))) {
      log.warn("MOD_FITS_NOTHING", `Weapon mod ${m.name} (${m.id}) fits no weapon in the catalog`);
    }
  }
  for (const a of catalog.weaponArcanes) {
    if (!catalog.weapons.some((w) => weaponArcaneFits(a, w))) {
      log.warn("ARCANE_FITS_NOTHING", `Weapon arcane ${a.name} fits no weapon in the catalog`);
    }
  }

  const usable = catalog.weaponMods.filter((m) => m.sourceVariant === "standard");
  for (const w of catalog.weapons) {
    const fits = usable.filter((m) => weaponModFits(m, w));
    if (fits.filter((m) => m.category !== "stance").length < 10) {
      log.warn("FEW_MODS", `${w.name} fits only ${fits.length} mods; check its type and tags`);
    }
    if (w.slot === "melee" && !fits.some((m) => m.category === "stance")) {
      log.info("NO_STANCE", `${w.name} (${w.className}) has no stance`);
    }
    if (w.slot !== "melee" && !w.attacks.length) {
      log.warn("NO_ATTACKS", `${w.name} lists no attacks`);
    }
    if (w.slot === "arch-gun" && !w.atmosphere) {
      log.warn("NO_HEAVY_WEAPON_STATS", `${w.name} has no heavy weapon stats`);
    }
    if (w.slot !== "arch-gun" && w.atmosphere) {
      log.error("HEAVY_WEAPON_STATS", `${w.name} isn't an arch-gun but has heavy weapon stats`);
    }
  }

  // Kitguns and Zaws: their default parts exist and fit, and every part fits some weapon.
  const partById = new Map(catalog.weaponParts.map((p) => [p.id, p]));
  for (const w of catalog.weapons) {
    if (!w.modular) continue;
    for (const id of Object.values(w.modular.defaultParts)) {
      const part = id ? partById.get(id) : undefined;
      if (!part || !weaponPartFits(part, w)) {
        log.error("MISSING_REFERENCE", `${w.name}: default part "${id}" missing or doesn't fit`);
      }
    }
  }
  for (const p of catalog.weaponParts) {
    if (!catalog.weapons.some((w) => weaponPartFits(p, w))) {
      log.warn("PART_FITS_NOTHING", `Weapon part ${p.name} fits no weapon in the catalog`);
    }
  }
}

/**
 * Every Archwing or Necramech gets enough mods to fill its slots, every mod fits one, and the
 * max rank stats aren't below rank 0.
 */
function checkVehicles(
  label: string,
  items: (Archwing | KDrive)[],
  mods: ArchwingMod[],
  slots: number,
  log: IssueLog,
): void {
  for (const a of items) {
    const fits = mods.filter((m) => m.sourceVariant !== "pvp" && archwingModFits(m, a));
    if (fits.length < slots) log.warn("FEW_MODS", `${a.name} fits only ${fits.length} mods`);
    if (!("rank30Stats" in a)) continue;
    for (const stat of ["health", "shield", "energy"] as const) {
      if (a.rank30Stats[stat] < a.baseStats[stat]) {
        log.error("RANK_30_BELOW_BASE", `${a.name}: max rank ${stat} is below rank 0`);
      }
    }
  }
  for (const m of mods) {
    if (m.compatibility.kind === "rule" && !items.some((a) => archwingModFits(m, a))) {
      log.warn("MOD_FITS_NOTHING", `${label} mod ${m.name} (${m.id}) fits no ${label}`);
    }
  }
}

/** Every beast has its claws, every companion gets mods, every companion mod fits someone. */
function checkCompanions(catalog: Catalog, log: IssueLog): void {
  const weapons = new Map(catalog.weapons.map((w) => [w.id, w]));
  const companionIds = new Set(catalog.companions.map((c) => c.id));
  const modIds = new Set(catalog.companionMods.map((m) => m.id));
  for (const c of catalog.companions) {
    if (c.class === "beast") {
      const claws = c.weaponId ? weapons.get(c.weaponId) : undefined;
      if (!claws || claws.companion !== "beast") {
        log.error("MISSING_REFERENCE", `Beast ${c.name}: claws "${c.weaponId}" not in catalog`);
      }
    }
    if (c.modular) {
      for (const kind of MODULAR_COMPANION_PARTS[c.modular]) {
        if (!catalog.companionParts.some((p) => p.modular === c.modular && p.part === kind)) {
          log.error("MISSING_REFERENCE", `${c.name}: no ${kind} parts to build it with`);
        }
      }
      if (
        c.modular === "hound" &&
        !weapons.get(c.weaponId ?? "")?.compatibilityTags.includes("HOUND_WEAPON")
      ) {
        log.error(
          "MISSING_REFERENCE",
          `Hound ${c.name}: weapon "${c.weaponId}" isn't a Hound weapon`,
        );
      }
    }
    const fits = catalog.companionMods.filter(
      (m) => m.sourceVariant !== "pvp" && companionModFits(m, c),
    );
    if (fits.length < 15) log.warn("FEW_MODS", `${c.name} fits only ${fits.length} mods`);
    if (!fits.some((m) => m.isPrecept)) log.warn("NO_PRECEPTS", `${c.name} has no precepts`);
  }
  for (const p of catalog.companionParts) {
    if (p.preceptModId && !modIds.has(p.preceptModId)) {
      log.error("MISSING_REFERENCE", `Part ${p.name}: precept "${p.preceptModId}" not in catalog`);
    }
    if (MODULAR_COMPANION_PARTS[p.modular].every((k) => k !== p.part)) {
      log.error("INVALID_PART", `Part ${p.name}: a ${p.modular} has no ${p.part}`);
    }
  }
  for (const m of catalog.companionMods) {
    for (const id of m.incompatibleModIds) {
      if (!modIds.has(id)) {
        log.error("MISSING_REFERENCE", `Companion mod ${m.name}: mod "${id}" not in catalog`);
      }
    }
    if (m.compatibility.kind === "rule") {
      for (const id of m.compatibility.companionIds ?? []) {
        if (!companionIds.has(id)) {
          log.error("MISSING_REFERENCE", `Companion mod ${m.name}: "${id}" not in catalog`);
        }
      }
    }
    if (!catalog.companions.some((c) => companionModFits(m, c))) {
      log.warn("MOD_FITS_NOTHING", `Companion mod ${m.name} (${m.id}) fits no companion`);
    }
  }
}

/**
 * The Railjack needs every component kind at every Mk with the stats its kind rolls, pilot and
 * gunner turrets, ordnance and artillery, and Plexus mods of every group and ability type.
 */
function checkRailjack(catalog: Catalog, log: IssueLog): void {
  // Synthetic fixtures have no Railjack at all.
  if (catalog.railjacks.length === 0) return;
  for (const kind of RAILJACK_COMPONENT_KINDS) {
    for (let mark = 0; mark <= 3; mark++) {
      const sigma = catalog.railjackComponents.find(
        (c) => c.kind === kind && c.mark === mark && c.house === "sigma",
      );
      if (!sigma) log.error("MISSING_REFERENCE", `No Sigma ${kind} Mk ${mark}`);
    }
  }
  for (const c of catalog.railjackComponents) {
    const want = [...RAILJACK_COMPONENT_STATS[c.kind]].sort().join(",");
    if (Object.keys(c.stats).sort().join(",") !== want) {
      log.error("MISSING_FIELD", `${c.name}: stats should be ${want}`);
    }
  }
  for (const slot of ["turret", "ordnance", "artillery"] as const) {
    if (!catalog.railjackArmaments.some((a) => a.slot === slot)) {
      log.error("MISSING_REFERENCE", `No Railjack ${slot} in the catalog`);
    }
  }
  for (const a of catalog.railjackArmaments) {
    if (Object.keys(a.damage).length === 0) log.error("MISSING_FIELD", `${a.name} has no damage`);
  }
  for (const group of ["integrated", "aura"] as const) {
    if (!catalog.plexusMods.some((m) => m.group === group)) {
      log.error("MISSING_REFERENCE", `No ${group} Plexus mods`);
    }
  }
  for (const group of ["battle", "tactical"] as const) {
    for (const type of PLEXUS_ABILITY_TYPES) {
      if (!catalog.plexusMods.some((m) => m.group === group && m.abilityType === type)) {
        log.error("MISSING_REFERENCE", `No ${type} ${group} Plexus mods`);
      }
    }
  }
}

/** Amps need all three parts, and the Operator both kinds of arcane and all five schools. */
function checkOperator(catalog: Catalog, log: IssueLog): void {
  // Synthetic fixtures have no Amp parts at all.
  if (catalog.ampParts.length === 0) return;
  for (const part of ["prism", "scaffold", "brace"] as const) {
    if (!catalog.ampParts.some((p) => p.part === part && !p.mote)) {
      log.error("MISSING_REFERENCE", `No Amp ${part}s in the catalog`);
    }
  }
  for (const p of catalog.ampParts) {
    if (p.part === "brace" ? !p.bonus : !p.fire && !p.mote) {
      log.error("MISSING_FIELD", `Amp part ${p.name} has no stats`);
    }
  }
  if (catalog.ampParts.filter((p) => p.mote).length !== 3) {
    log.error("MISSING_REFERENCE", "The Mote Amp needs its prism, scaffold and brace");
  }
  for (const equips of ["operator", "amp"] as const) {
    if (!catalog.operatorArcanes.some((a) => a.equips === equips)) {
      log.error("MISSING_REFERENCE", `No ${equips} arcanes in the catalog`);
    }
  }
  if (catalog.focusSchools.length !== 5) {
    log.error("MISSING_REFERENCE", `${catalog.focusSchools.length} Focus schools, not 5`);
  }
  const ids = [...catalog.ampParts, ...catalog.operatorArcanes].map((x) => x.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) {
    log.error("DUPLICATE_ID", `Operator item id "${id}" is used twice`);
  }
}
