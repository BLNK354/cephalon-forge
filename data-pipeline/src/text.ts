/** Turns a display name into a stable kebab-case id: "Saryn Prime" → "saryn-prime". */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Last segment of a DE uniqueName path, as an id suffix. */
export function uniqueNameTail(uniqueName: string): string {
  return slugify(uniqueName.split("/").filter(Boolean).pop() ?? uniqueName);
}

/**
 * Removes the source's inline markup: colour tags like <DT_FIRE_COLOR> and
 * icon tags like <ENERGY>. Line breaks (<br> or a literal "\n") become newlines.
 */
export function stripGameMarkup(text: string): string {
  return text
    .replace(/<br\s*\/?>|\\n/gi, "\n")
    .replace(/<[A-Z0-9_]+>/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
