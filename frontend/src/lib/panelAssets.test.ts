// @vitest-environment node
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WWW = new URL("../../../custom_components/skydark_calendar/www/", import.meta.url);
const html = readFileSync(new URL("index.html", WWW), "utf8");

describe("committed panel bundle", () => {
  it("references a content-hashed entry script", () => {
    const match = /<script[^>]+src="(\/skydark\/assets\/main-[A-Za-z0-9_-]+\.js)"/.exec(html);
    expect(match, "index.html must reference a hashed main entry").not.toBeNull();
    expect(html).not.toContain('src="/skydark/assets/main.js"');
    const rel = match![1].replace("/skydark/", "");
    expect(existsSync(fileURLToPath(new URL(rel, WWW)))).toBe(true);
  });

  it("every /skydark/assets reference in index.html exists", () => {
    const refs = [...html.matchAll(/(?:src|href)="\/skydark\/(assets\/[^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(
        existsSync(fileURLToPath(new URL(ref, WWW))),
        `${ref} should exist in www`,
      ).toBe(true);
    }
  });
});
