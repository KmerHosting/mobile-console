import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { fr } from "./i18n-fr.ts";
import { destination, topupAmount, topupGateways } from "./routes.ts";
import { bufferText, inputChunks } from "./terminal.ts";

test("top-ups only offer CamerPay and NotchPay", () => {
  assert.deepEqual([...topupGateways].sort(), ["camerpay", "camerpay_momo", "notchpay"]);
  assert.equal(topupAmount("10"), "10.00");
  assert.equal(topupAmount("4.99"), null);
  assert.equal(topupAmount("5001"), null);
});

test("notification links stay inside KmerHosting", () => {
  assert.deepEqual(destination("/support?ticket=abc-1"), { route: "/support/abc-1" });
  assert.deepEqual(destination("/billing/invoices"), { route: "/billing" });
  assert.deepEqual(destination("/domains"), { web: "https://dash.kmerhosting.com/domains" });
  assert.deepEqual(destination("https://lxc.kmerhosting.com/x"), { web: "https://lxc.kmerhosting.com/x" });
  assert.deepEqual(destination("//evil.example/x"), {});
  assert.deepEqual(destination("https://kmerhosting.com.evil.example/"), {});
  assert.deepEqual(destination("http://kmerhosting.com/"), {});
  assert.deepEqual(destination("javascript:alert(1)"), {});
});

test("terminal input is cut without breaking characters", () => {
  const text = "a".repeat(2047) + "😀" + "b";
  const chunks = inputChunks(text);
  assert.equal(chunks.join(""), text);
  assert.ok(chunks.every((chunk) => !/^[\udc00-\udfff]/.test(chunk)));
});

test("copied terminal output joins wrapped lines", () => {
  const lines = [
    { text: "hello ", wrapped: false },
    { text: "world", wrapped: true },
    { text: "next", wrapped: false },
    { text: "  ", wrapped: false },
  ];
  const buffer = {
    length: lines.length,
    viewportY: 0,
    getLine: (y: number) => (lines[y] ? { length: 10, isWrapped: lines[y].wrapped, translateToString: () => lines[y].text, getCell: () => undefined } : undefined),
  };
  assert.equal(bufferText(buffer), "hello world\nnext");
});

test("messages from the Rust side have a French translation", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : name.endsWith(".rs") ? [path] : [];
    });
  const root = new URL("../../src-tauri", import.meta.url).pathname;
  const messages = new Set<string>();
  for (const file of [...files(join(root, "src")), ...files(join(root, "core", "src"))]) {
    for (const match of readFileSync(file, "utf8").matchAll(/"([A-Z][^"{}\\]{6,}[.!?])"/g)) messages.add(match[1]);
  }
  assert.ok(messages.size > 10);
  assert.deepEqual([...messages].filter((text) => !(text in fr)), []);
});
