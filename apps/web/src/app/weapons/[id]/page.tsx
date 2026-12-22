import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Damage, DamageType, Weapon, WeaponAttack } from "@cephalon-forge/shared";
import {
  getArcanesForWeapon,
  getModsForWeapon,
  getSpecificWeaponMods,
  getWeapon,
  getWeaponPart,
  getWeaponVariants,
  weapons,
} from "@cephalon-forge/game-data";
import { GameArt } from "@/components/game/GameArt";
import { DataSourceNote } from "@/components/shared/DataSourceNote";
import {
  companionWeaponLabel,
  DAMAGE_LABEL,
  SLOT_LABEL,
  TYPE_LABEL,
  percent,
  short,
} from "@/components/weapons/labels";

export function generateStaticParams() {
  return weapons.map((w) => ({ id: w.id }));
}

export async function generateMetadata(props: PageProps<"/weapons/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const weapon = getWeapon(id);
  return weapon
    ? { title: weapon.name, description: weapon.description || `${weapon.name} stats and mods.` }
    : { title: "Weapon not found" };
}

export default function WeaponPage(props: PageProps<"/weapons/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <WeaponDetail params={props.params} />
    </Suspense>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-10" aria-busy="true">
      <p className="text-sm text-slate-400">Weapons</p>
      <div className="mt-4 h-10 w-64 animate-pulse rounded bg-slate-800" />
      <div className="mt-8 h-64 animate-pulse rounded-lg bg-slate-900" />
    </div>
  );
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function damageEntries(damage: Damage): [DamageType, number][] {
  return (Object.entries(damage) as [DamageType, number][]).filter(([, v]) => v > 0);
}

function DamageText({ damage }: { damage: Damage }) {
  const entries = damageEntries(damage);
  if (!entries.length) return <span className="text-slate-500">No direct damage</span>;
  return (
    <>
      {entries.map(([type, value], i) => (
        <span key={type}>
          {i > 0 && ", "}
          {short(value)} {DAMAGE_LABEL[type]}
        </span>
      ))}
    </>
  );
}

function StatList({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="mt-3 divide-y divide-slate-800">
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between gap-4 py-2 text-sm">
          <dt className="text-slate-400">{r.label}</dt>
          <dd className="text-right font-mono text-slate-100">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function mainStats(
  weapon: Weapon,
  s: Weapon["stats"] = weapon.stats,
): { label: string; value: string }[] {
  const rows = [
    ...damageEntries(s.damage).map(([type, value]) => ({
      label: DAMAGE_LABEL[type],
      value: short(value),
    })),
    { label: "Total damage", value: short(s.totalDamage) },
    { label: "Critical chance", value: percent(s.criticalChance) },
    { label: "Critical multiplier", value: `${short(s.criticalMultiplier)}×` },
    { label: "Status chance", value: percent(s.statusChance) },
    {
      label: weapon.slot === "melee" || weapon.slot === "arch-melee" ? "Attack speed" : "Fire rate",
      value: short(s.fireRate),
    },
  ];
  if (s.multishot !== null && s.multishot !== 1) {
    rows.push({ label: "Multishot", value: short(s.multishot) });
  }
  if (s.magazineSize !== null) rows.push({ label: "Magazine", value: String(s.magazineSize) });
  if (s.reloadTime !== null) rows.push({ label: "Reload", value: `${short(s.reloadTime)} s` });
  return rows;
}

/** "Ramble grip and Arcroid loader" for a Kitgun's or Zaw's default parts. */
function partNames(weapon: Weapon): string {
  const d = weapon.modular?.defaultParts;
  if (!d) return "";
  const name = (id: string | undefined) => (id ? (getWeaponPart(id)?.name ?? id) : "");
  return `${name(d.grip)} grip and ${d.loader ? `${name(d.loader)} loader` : `${name(d.link)} link`}`;
}

function meleeStats(weapon: Weapon): { label: string; value: string }[] {
  const m = weapon.melee;
  if (!m) return [];
  // Beast claws have no range in the source.
  const rows: { label: string; value: string }[] =
    m.range > 0 ? [{ label: "Range", value: `${short(m.range)} m` }] : [];
  const add = (label: string, value: number | null, unit = "") => {
    if (value !== null) rows.push({ label, value: `${short(value)}${unit}` });
  };
  add("Follow-through", m.followThrough !== null ? m.followThrough * 100 : null, "%");
  add("Combo duration", m.comboDuration, " s");
  add("Heavy attack", m.heavyAttackDamage);
  add("Heavy wind-up", m.windUp, " s");
  add("Slam attack", m.slamAttack);
  add("Heavy slam", m.heavySlamAttack);
  add("Slide attack", m.slideAttack);
  add("Block angle", m.blockingAngle, "°");
  return rows;
}

function PolarityList({ values }: { values: string[] }) {
  if (!values.length) return <span className="text-slate-500">None</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {values.map((p, i) => (
        <span
          key={`${p}-${i}`}
          className="rounded border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-200"
        >
          {titleCase(p)}
        </span>
      ))}
    </span>
  );
}

function AttackCard({ attack, melee }: { attack: WeaponAttack; melee: boolean }) {
  return (
    <li className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-sm">
      <p className="font-medium text-slate-100">{attack.name}</p>
      <p className="mt-1 text-slate-300">
        <DamageText damage={attack.damage} />
      </p>
      <p className="mt-1 text-slate-400">
        {percent(attack.criticalChance)} critical at {short(attack.criticalMultiplier)}× ·{" "}
        {percent(attack.statusChance)} status · {melee ? "attack speed" : "fire rate"}{" "}
        {short(attack.fireRate)}
        {attack.chargeTime !== null && ` · ${short(attack.chargeTime)} s charge`}
        {attack.shotType && ` · ${attack.shotType}`}
      </p>
    </li>
  );
}

async function WeaponDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const weapon = getWeapon(id);
  if (!weapon) notFound();

  const variants = getWeaponVariants(weapon);
  const specificMods = getSpecificWeaponMods(weapon).filter((m) => m.sourceVariant !== "pvp");
  const stances =
    weapon.slot === "melee"
      ? getModsForWeapon(weapon).filter((m) => m.category === "stance" && m.sourceVariant !== "pvp")
      : [];
  const arcanes = getArcanesForWeapon(weapon);
  const isMelee = weapon.slot === "melee";

  return (
    <div className="arsenal mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
        <Link
          href="/weapons"
          className="hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
        >
          Weapons
        </Link>{" "}
        / <span className="text-slate-300">{weapon.name}</span>
      </nav>

      <header className="mt-4 grid items-center gap-6 md:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="hud flex h-56 items-center justify-center p-6">
          <GameArt
            folder="weapons"
            id={weapon.id}
            eager
            className="max-h-full max-w-full object-contain"
            fallback={
              <span aria-hidden className="font-display text-6xl text-cyan-300/60">
                {weapon.name.slice(0, 2).toUpperCase()}
              </span>
            }
          />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-5xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
              {weapon.name}
            </h1>
            <span className="rounded border border-cyan-400/40 px-2 py-0.5 text-xs text-cyan-200">
              {companionWeaponLabel(weapon) ?? SLOT_LABEL[weapon.slot]}
            </span>
            <span className="rounded border border-slate-600 px-2 py-0.5 text-xs text-slate-300">
              {weapon.className}
            </span>
            {weapon.vaulted && (
              <span className="rounded border border-amber-400/40 px-2 py-0.5 text-xs text-amber-200">
                Vaulted
              </span>
            )}
          </div>
          {weapon.description && (
            <p className="mt-3 max-w-3xl text-slate-300">{weapon.description}</p>
          )}
          {variants.length > 0 && (
            <p className="mt-3 text-sm text-slate-400">
              Other variants:{" "}
              {variants.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link href={`/weapons/${v.id}`} className="text-cyan-300 hover:underline">
                    {v.name}
                  </Link>
                </span>
              ))}
            </p>
          )}
          <Link
            href={`/builder/weapon/${weapon.id}`}
            className="mt-4 inline-flex min-h-10 items-center rounded-md bg-cyan-400 px-4 text-sm font-medium text-slate-950 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Build this weapon
          </Link>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <section aria-labelledby="stats-heading" className="space-y-6">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
            <h2 id="stats-heading" className="text-sm font-semibold text-slate-200">
              Main attack, unmodded
            </h2>
            {weapon.modular && (
              <p className="mt-2 text-xs text-slate-400">
                With the default parts: {partNames(weapon)}. Pick other parts in the builder.
              </p>
            )}
            <StatList rows={mainStats(weapon)} />
            {isMelee && (
              <>
                <h3 className="mt-5 text-sm font-semibold text-slate-200">Melee</h3>
                <StatList rows={meleeStats(weapon)} />
              </>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Values as reported by the data source, at rank 0 with no mods.
            </p>
          </div>
          {weapon.atmosphere && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
              <h2 className="text-sm font-semibold text-slate-200">As a heavy weapon, unmodded</h2>
              <StatList rows={mainStats(weapon, weapon.atmosphere.stats)} />
              <p className="mt-3 text-xs text-slate-500">
                In normal missions an arch-gun is the heavy weapon, with these stats. The numbers
                above are for space, with an Archwing.
              </p>
            </div>
          )}

          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200">Pre-installed polarities</h2>
            <dl className="mt-3 space-y-3 text-sm">
              {isMelee && (
                <div>
                  <dt className="text-slate-400">Stance</dt>
                  <dd className="mt-1">
                    <PolarityList
                      values={weapon.polarities.stance ? [weapon.polarities.stance] : []}
                    />
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-slate-400">Exilus</dt>
                <dd className="mt-1">
                  <PolarityList
                    values={weapon.polarities.exilus ? [weapon.polarities.exilus] : []}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Mod slots</dt>
                <dd className="mt-1">
                  <PolarityList values={weapon.polarities.normal} />
                </dd>
              </div>
            </dl>
          </div>

          <dl className="space-y-1 text-sm text-slate-400">
            <div>
              <dt className="inline">Type: </dt>
              <dd className="inline text-slate-200">{TYPE_LABEL[weapon.type]}</dd>
            </div>
            {weapon.trigger && (
              <div>
                <dt className="inline">Trigger: </dt>
                <dd className="inline text-slate-200">{weapon.trigger}</dd>
              </div>
            )}
            <div>
              <dt className="inline">Max rank: </dt>
              <dd className="inline text-slate-200">{weapon.maxRank}</dd>
            </div>
            {weapon.masteryRequirement > 0 && (
              <div>
                <dt className="inline">Mastery rank: </dt>
                <dd className="inline text-slate-200">{weapon.masteryRequirement}</dd>
              </div>
            )}
            {weapon.disposition !== null && (
              <div>
                <dt className="inline">Riven disposition: </dt>
                <dd className="inline text-slate-200">
                  <span aria-hidden>
                    {"●".repeat(weapon.disposition)}
                    {"○".repeat(5 - weapon.disposition)}
                  </span>{" "}
                  ({weapon.disposition} of 5)
                </dd>
              </div>
            )}
            {weapon.introducedIn && (
              <div>
                <dt className="inline">Introduced: </dt>
                <dd className="inline text-slate-200">{weapon.introducedIn}</dd>
              </div>
            )}
            {weapon.wikiUrl && (
              <div>
                <a
                  href={weapon.wikiUrl}
                  className="text-cyan-300 hover:underline"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Warframe Wiki page ↗
                </a>
              </div>
            )}
          </dl>
        </section>

        <div className="space-y-6">
          {weapon.attacks.length > 0 && (
            <section aria-labelledby="attacks-heading">
              <h2 id="attacks-heading" className="text-sm font-semibold text-slate-200">
                Attacks
              </h2>
              <ul className="mt-3 space-y-3">
                {weapon.attacks.map((a, i) => (
                  <AttackCard key={`${a.name}-${i}`} attack={a} melee={isMelee} />
                ))}
              </ul>
            </section>
          )}

          {stances.length > 0 && (
            <section aria-labelledby="stances-heading">
              <h2 id="stances-heading" className="text-sm font-semibold text-slate-200">
                Stances for {weapon.className}
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {stances.map((m) => (
                  <li
                    key={m.id}
                    className="rounded border border-slate-700 px-2 py-1 text-sm text-slate-300"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {specificMods.length > 0 && (
            <section aria-labelledby="mods-heading">
              <h2 id="mods-heading" className="text-sm font-semibold text-slate-200">
                Mods made for {weapon.familyName}
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {specificMods.map((m) => (
                  <li
                    key={m.id}
                    className="rounded border border-slate-700 px-2 py-1 text-sm text-slate-300"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {arcanes.length > 0 && (
            <section aria-labelledby="arcanes-heading">
              <h2 id="arcanes-heading" className="text-sm font-semibold text-slate-200">
                {SLOT_LABEL[weapon.slot]} arcanes it can use
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {arcanes.map((a) => (
                  <li
                    key={a.id}
                    className="rounded border border-slate-700 px-2 py-1 text-sm text-slate-300"
                  >
                    {a.name}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
