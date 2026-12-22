import { describe, expect, it } from "vitest";
import { checkLoadoutReading, fakeLoadoutReading, placeReading } from "./loadoutRequest";

const reading = {
  warframe: "Saryn Prime",
  weapons: ["Braton Prime", "Lex Prime"],
  companion: "Carrier Prime",
  archwing: null,
  necramech: null,
  goal: "survival",
  maxForma: 3,
  offTopic: false,
};

describe("typed loadout requests", () => {
  it("accepts only answers that match the schema", () => {
    expect(checkLoadoutReading(reading)).toEqual(reading);
    expect(checkLoadoutReading({ ...reading, goal: "win" })).toBeNull();
    expect(checkLoadoutReading({ ...reading, weapons: "Braton Prime" })).toBeNull();
    expect(checkLoadoutReading({ ...reading, maxForma: -1 })).toBeNull();
  });

  it("puts each weapon in its slot by the game data", () => {
    const placed = placeReading({
      ...checkLoadoutReading(reading)!,
      weapons: ["Lex P", "Orthos Prime", "Vulklok", "Braton Prime", "Nope Gun"],
      maxForma: 40,
    });
    expect(Object.fromEntries(Object.entries(placed.items).map(([k, v]) => [k, v.id]))).toEqual({
      warframe: "saryn-prime",
      companion: "carrier-prime",
      secondary: "lex-prime",
      melee: "orthos-prime",
      companionWeapon: "vulklok",
      primary: "braton-prime",
    });
    expect(placed.unknown).toEqual(["Nope Gun"]);
    expect(placed.maxForma).toBe(10);
  });

  it("puts an arch-gun in the heavy weapon slot, or the Archwing's with an Archwing", () => {
    const ids = (r: ReturnType<typeof placeReading>) =>
      Object.fromEntries(Object.entries(r.items).map(([k, v]) => [k, v.id]));
    const base = { ...checkLoadoutReading(reading)!, companion: null };
    expect(ids(placeReading({ ...base, weapons: ["Kuva Ayanga", "Braton Prime"] }))).toEqual({
      warframe: "saryn-prime",
      heavyWeapon: "kuva-ayanga",
      primary: "braton-prime",
    });
    expect(
      ids(placeReading({ ...base, archwing: "Odonata Prime", weapons: ["Imperator", "Kaszas"] })),
    ).toEqual({
      warframe: "saryn-prime",
      archwing: "odonata-prime",
      archGun: "imperator",
      archMelee: "kaszas",
    });
    expect(ids(placeReading({ ...base, weapons: ["Fluctus", "Veritux"] }))).toMatchObject({
      archGun: "fluctus",
      archMelee: "veritux",
    });
  });

  it("puts a Necramech in its slot, with its arch-gun as the heavy weapon", () => {
    const ids = (r: ReturnType<typeof placeReading>) =>
      Object.fromEntries(Object.entries(r.items).map(([k, v]) => [k, v.id]));
    const base = { ...checkLoadoutReading(reading)!, companion: null, warframe: null };
    expect(ids(placeReading({ ...base, necramech: "Voidrig", weapons: ["Mausolon"] }))).toEqual({
      necramech: "voidrig",
      heavyWeapon: "mausolon",
    });
    expect(placeReading({ ...base, necramech: "Bonemech" }).unknown).toEqual(["Bonemech"]);
    // An answer without the field (as before Necramechs) still counts as none named.
    const older: Record<string, unknown> = { ...reading };
    delete older.necramech;
    expect(checkLoadoutReading(older)?.necramech).toBeNull();
    expect(fakeLoadoutReading("survival loadout for Bonewidow").necramech).toBe("Bonewidow");
  });

  it("the test stand-in reads names and a goal", () => {
    const r = fakeLoadoutReading("Steel Path loadout for Saryn Prime with Braton Prime, 2 forma");
    expect(r).toMatchObject({
      warframe: "Saryn Prime",
      weapons: ["Braton Prime"],
      goal: "survival",
      maxForma: 2,
      offTopic: false,
    });
    expect(fakeLoadoutReading("hello there").offTopic).toBe(true);
  });
});
