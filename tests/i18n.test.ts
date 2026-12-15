import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { fr } from "../src/lib/i18n-fr.ts";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

const literals = new Set<string>();
for (const file of files(new URL("../src", import.meta.url).pathname)) {
  for (const match of readFileSync(file, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) literals.add(JSON.parse(`"${match[1]}"`));
}

test("every t(\"...\") string has a French translation", () => {
  const missing = [...literals].filter((text) => !(text in fr));
  assert.deepEqual(missing, []);
});

test("French translations keep the same placeholders", () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  const broken = Object.entries(fr).filter(([en, text]) => names(en) !== names(text)).map(([en]) => en);
  assert.deepEqual(broken, []);
});
