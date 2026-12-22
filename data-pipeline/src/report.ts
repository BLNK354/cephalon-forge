import type { GameDataManifest } from "@cephalon-forge/shared";
import type { Catalog } from "./checks";
import type { CatalogDiff } from "./diff";
import type { ImportIssue } from "./issues";

export function renderReport(input: {
  manifest: GameDataManifest;
  catalog: Catalog;
  excluded: { name: string; reason: string }[];
  issues: ImportIssue[];
  diff: CatalogDiff;
}): string {
  const { manifest, catalog, excluded, issues, diff } = input;
  const lines: string[] = [];
  const bySeverity = (s: ImportIssue["severity"]) => issues.filter((i) => i.severity === s);

  lines.push(`# Game-data import report: ${manifest.version}`, "");
  lines.push(`- **Source:** ${manifest.source.dataset} ${manifest.source.sourceVersion}`);
  lines.push(`- **Game version (as reported by source):** ${manifest.gameVersion}`);
  lines.push(`- **Licence:** ${manifest.source.license}`);
  lines.push(`- **Built:** ${manifest.publishedAt}`);
  lines.push(
    `- **Result:** ${bySeverity("error").length} errors, ${bySeverity("warning").length} warnings, ${bySeverity("info").length} notes`,
    "",
  );

  lines.push("## Counts", "", "| File | Records |", "| --- | --- |");
  for (const [key, list] of Object.entries(catalog)) lines.push(`| ${key} | ${list.length} |`);
  lines.push("");

  const variants = catalog.mods.reduce<Record<string, number>>((acc, m) => {
    acc[m.sourceVariant] = (acc[m.sourceVariant] ?? 0) + 1;
    return acc;
  }, {});
  lines.push(
    "Mods by source variant: " +
      Object.entries(variants)
        .map(([k, v]) => `${k} ${v}`)
        .join(", "),
    "",
  );

  const weaponVariants = catalog.weaponMods.reduce<Record<string, number>>((acc, m) => {
    acc[m.sourceVariant] = (acc[m.sourceVariant] ?? 0) + 1;
    return acc;
  }, {});
  if (catalog.weaponMods.length) {
    lines.push(
      "Weapon mods by source variant: " +
        Object.entries(weaponVariants)
          .map(([k, v]) => `${k} ${v}`)
          .join(", "),
      "",
    );
  }

  lines.push("## Excluded source records", "");
  if (!excluded.length) lines.push("None.");
  for (const e of excluded) lines.push(`- **${e.name}**: ${e.reason}`);
  lines.push("");

  for (const severity of ["error", "warning", "info"] as const) {
    const list = bySeverity(severity);
    const title = { error: "Errors", warning: "Warnings", info: "Notes" }[severity];
    lines.push(`## ${title} (${list.length})`, "");
    if (!list.length) lines.push("None.");
    for (const i of list) lines.push(`- \`${i.code}\` ${i.message}`);
    lines.push("");
  }

  lines.push(`## Changes since ${diff.previousVersion ?? "(no previous release)"}`, "");
  for (const [key, s] of Object.entries(diff.sections)) {
    lines.push(
      `- **${key}:** +${s.added.length} added, -${s.removed.length} removed, ~${s.changed.length} changed`,
    );
    if (diff.previousVersion) {
      for (const [label, ids] of [
        ["removed", s.removed],
        ["changed", s.changed],
      ] as const) {
        if (ids.length)
          lines.push(`  - ${label}: ${ids.slice(0, 50).join(", ")}${ids.length > 50 ? " …" : ""}`);
      }
    }
  }
  lines.push("");

  lines.push(
    "## Not in this release",
    "",
    "- Machine-readable mod effects and drain-per-rank rules (authored and verified in Milestones C/D).",
    "- Railjack turret heat, house armaments' and Mk III components' random extra traits, Railjack Intrinsics, and Plexus mods' conditional effects (shown as text). Component stats are typed in by the player within the wiki's ranges.",
    "- Operator arcane and Focus node effects as numbers (shown as text). Amp numbers count the brace, Madurai's Amp energy passives and Amp arcanes at full strength.",
    "- K-Drive double jump height (0 at base, so Poppin' Vert's bonus isn't a number) and trick effects.",
    "- Zaw heavy attack, slam and slide numbers (the wiki has none), and Kitgun art (the source has none).",
    "- Images (Digital Extremes artwork; licensing not cleared).",
    "",
  );

  return lines.join("\n");
}
