/**
 * Reads the data tables the Warframe Wiki keeps as Lua modules
 * (Module:Weapons/data/…, Module:Mods/data). Only the subset those files use:
 * one table literal of strings, numbers, booleans, nil and nested tables, with
 * `Key = …`, `["Key"] = …` or keyless (list) entries and `--` comments. `math.huge`
 * (unlimited ammo in Module:Weapons/data/companion) reads as null, like a missing value.
 * Code in the file is never run. A table with only keyless entries becomes an
 * array; any other table becomes an object.
 */

export type LuaValue = string | number | boolean | null | LuaValue[] | { [key: string]: LuaValue };

export class LuaParseError extends Error {}

export function parseLuaTable(source: string): LuaValue {
  // The table follows `return` or the first `local name =`.
  const start = source.search(/(?:^|\n)\s*(?:return|local\s+[A-Za-z_]\w*\s*=)\s*\{/);
  if (start < 0) throw new LuaParseError("No table literal found");
  const parser = new Parser(source, source.indexOf("{", start));
  return parser.value();
}

class Parser {
  constructor(
    private readonly s: string,
    private i: number,
  ) {}

  private fail(message: string): never {
    const line = this.s.slice(0, this.i).split("\n").length;
    throw new LuaParseError(`${message} (line ${line})`);
  }

  private skip(): void {
    for (;;) {
      const c = this.s[this.i];
      if (c === undefined) return;
      if (c === " " || c === "\t" || c === "\r" || c === "\n") {
        this.i++;
      } else if (this.s.startsWith("--[[", this.i)) {
        const end = this.s.indexOf("]]", this.i + 4);
        this.i = end < 0 ? this.s.length : end + 2;
      } else if (this.s.startsWith("--", this.i)) {
        const end = this.s.indexOf("\n", this.i);
        this.i = end < 0 ? this.s.length : end + 1;
      } else {
        return;
      }
    }
  }

  value(): LuaValue {
    this.skip();
    const c = this.s[this.i];
    if (c === "{") return this.table();
    if (c === '"' || c === "'") return this.string();
    const word = /^(?:-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|true|false|nil|math\.huge)/.exec(
      this.s.slice(this.i, this.i + 40),
    );
    if (!word) this.fail(`Unexpected "${c}"`);
    this.i += word[0].length;
    if (word[0] === "true") return true;
    if (word[0] === "false") return false;
    if (word[0] === "nil" || word[0] === "math.huge") return null;
    return Number(word[0]);
  }

  private string(): string {
    const quote = this.s[this.i++];
    let out = "";
    for (;;) {
      const c = this.s[this.i++];
      if (c === undefined) this.fail("Unterminated string");
      if (c === quote) return out;
      if (c !== "\\") {
        out += c;
        continue;
      }
      const e = this.s[this.i++];
      const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t" };
      out += escapes[e!] ?? e;
    }
  }

  private table(): LuaValue {
    this.i++; // {
    const list: LuaValue[] = [];
    const record: Record<string, LuaValue> = {};
    let keyed = false;
    for (;;) {
      this.skip();
      if (this.s[this.i] === "}") {
        this.i++;
        break;
      }
      let key: string | null = null;
      if (this.s[this.i] === "[") {
        this.i++;
        this.skip();
        const k = this.value();
        this.skip();
        if (this.s[this.i] !== "]") this.fail('Expected "]"');
        this.i++;
        key = String(k);
      } else {
        const ident = /^[A-Za-z_]\w*\s*=(?!=)/.exec(this.s.slice(this.i, this.i + 80));
        if (ident) key = ident[0].replace(/\s*=$/, "");
        if (ident) this.i += ident[0].length - 1;
      }
      if (key !== null) {
        this.skip();
        if (this.s[this.i] !== "=") this.fail('Expected "="');
        this.i++;
        record[key] = this.value();
        keyed = true;
      } else {
        list.push(this.value());
      }
      this.skip();
      if (this.s[this.i] === "," || this.s[this.i] === ";") this.i++;
    }
    if (!keyed) return list;
    list.forEach((v, index) => (record[String(index + 1)] = v));
    return record;
  }
}
