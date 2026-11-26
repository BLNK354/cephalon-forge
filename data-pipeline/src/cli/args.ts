import { parseArgs } from "node:util";

export function readArgs<const K extends string>(required: readonly K[]): Record<K, string> {
  const { values } = parseArgs({
    options: Object.fromEntries(required.map((k) => [k, { type: "string" as const }])),
    allowPositionals: false,
  });
  const missing = required.filter((k) => !values[k]);
  if (missing.length) {
    console.error(`Missing required option(s): ${missing.map((k) => `--${k}`).join(" ")}`);
    process.exit(1);
  }
  return values as Record<K, string>;
}
