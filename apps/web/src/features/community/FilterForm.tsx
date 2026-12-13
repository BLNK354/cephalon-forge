"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { BUILD_CONTENT, BUILD_GOALS } from "@cephalon-forge/shared";
import { communityHref, FORMA_LIMITS, readFilters, type CommunityFilters } from "./filters";
import { fieldClass, plainButton, primaryButton } from "./styles";

function Select(props: { name: string; label: string; value: string; children: ReactNode }) {
  const id = `filter-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-slate-300">
        {props.label}
      </label>
      <select id={id} name={props.name} defaultValue={props.value} className={fieldClass}>
        {props.children}
      </select>
    </div>
  );
}

function Check(props: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex min-h-6 items-center gap-2 text-sm text-slate-300">
      <input
        type="checkbox"
        name={props.name}
        value="1"
        defaultChecked={props.checked}
        className="accent-cyan-400"
      />
      {props.label}
    </label>
  );
}

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([id, label]) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));

/** Menus apply when changed; typed text waits for Search or Enter. Works without JavaScript too. */
export function FilterForm(props: {
  filters: CommunityFilters;
  families: { id: string; name: string }[];
}) {
  const { filters: f, families } = props;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(form: HTMLFormElement) {
    const entries = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const next = readFilters(entries, new Set(families.map((x) => x.id)));
    startTransition(() => router.push(communityHref(next) as Route, { scroll: false }));
  }

  return (
    <form
      action="/community"
      role="search"
      aria-label="Community builds"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        apply(e.currentTarget);
      }}
      onChange={(e) => {
        if ((e.target as Element).id !== "filter-q") apply(e.currentTarget);
      }}
      className="hud space-y-4 p-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor="filter-q" className="text-xs font-medium text-slate-300">
            Search builds
          </label>
          <input
            id="filter-q"
            name="q"
            type="search"
            maxLength={80}
            defaultValue={f.q}
            placeholder="Build or Warframe name"
            className={fieldClass}
          />
        </div>
        <button type="submit" className={primaryButton}>
          {pending ? "Searching…" : "Search"}
        </button>
        {communityHref(f) !== "/community" && (
          <Link href="/community" className={plainButton}>
            Clear filters
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Select name="warframe" label="Warframe" value={f.warframe}>
          <option value="">All Warframes</option>
          {families.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
        <Select name="goal" label="Goal" value={f.goal}>
          <option value="">Any goal</option>
          {options(BUILD_GOALS)}
        </Select>
        <Select name="content" label="Made for" value={f.content}>
          <option value="">Everything</option>
          {options(BUILD_CONTENT)}
        </Select>
        <Select name="forma" label="Forma" value={f.forma === null ? "" : String(f.forma)}>
          <option value="">Any number</option>
          {FORMA_LIMITS.map((n) => (
            <option key={n} value={n}>
              {n === 0 ? "No Forma" : `Up to ${n}`}
            </option>
          ))}
        </Select>
        <Select name="sort" label="Sort by" value={f.popular ? "popular" : ""}>
          <option value="">Recently updated</option>
          <option value="popular">Most liked</option>
        </Select>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Check name="picked" label="Moderators' picks" checked={f.picked} />
        <Check name="current" label="Only builds using the current game data" checked={f.current} />
      </div>
    </form>
  );
}
