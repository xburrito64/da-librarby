// The six TV pages are put together from several scripts that share one space: a name used twice stops a page, or quietly replaces a function.
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script
import { THEMES, tvPage } from "../../tv/app/build.mjs";

const page: (theme: string) => string = tvPage;
const scripts = (theme: string) => [...page(theme).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n;\n");

describe.each(Object.keys(THEMES))("the TV page of %s", (theme) => {
  const all = scripts(theme);

  it("can be read by a browser", () => {
    // (In a block of its own, so that a name twice is an error here too.)
    expect(() => new Function(`{${all}\n}`)).not.toThrow();
  });

  it("has every function once", () => {
    const names = [...all.matchAll(/(?:^|[;}\n])(?:async )?function (\w+)\(/g)].map((m) => m[1]);
    const mine = ["take", "stillOf", "moving", "onStill"];
    expect(mine.filter((n) => names.filter((x) => x === n).length !== 1)).toEqual([]);
  });

  it("doesn't put names from the library into its HTML as they are", () => {
    expect(all).not.toContain('value="${draft.name}"');
    for (const raw of ["name:s.name,kind", "name:c.name,key", "what:p.what,at"]) expect(all).not.toContain(raw);
  });
});
