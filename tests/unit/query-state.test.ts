import { describe, expect, test } from "bun:test";
import { dateOnlyToJakartaIso, pageQueryValue, parsePageIndex, patchBrowserQuery } from "../../lib/query-state";

describe("dashboard URL state", () => {
  test("accepts only bounded, safe non-negative page indices", () => {
    for (const value of [null, "", "-1", "+1", "1.0", "1e2", "10001", "9007199254740992"]) {
      expect(parsePageIndex(value)).toBe(0);
    }
    expect(parsePageIndex("0")).toBe(0);
    expect(parsePageIndex("10000")).toBe(10000);
    expect(pageQueryValue(0)).toBeNull();
    expect(pageQueryValue(1)).toBe("1");
    expect(pageQueryValue(10001)).toBeNull();
  });

  test("converts valid calendar dates to the requested WIB day boundary", () => {
    expect(dateOnlyToJakartaIso("2026-11-29", "start")).toBe("2026-11-28T17:00:00.000Z");
    expect(dateOnlyToJakartaIso("2026-11-29", "end")).toBe("2026-11-29T16:59:59.999Z");
    for (const value of ["2025-02-29", "2026-13-01", "2026-1-01", "not-a-date"]) {
      expect(dateOnlyToJakartaIso(value, "start")).toBeUndefined();
    }
  });

  test("replaces query state through the native History API with a fresh state", () => {
    const calls: unknown[][] = [];
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: new URL("https://example.test/ppl/aid-allocations?dialog=create"),
        history: {
          replaceState: (...args: unknown[]) => calls.push(args),
        },
      } as unknown as Window,
    });

    try {
      expect(patchBrowserQuery({ dialog: null }, "replace")).toBe("/ppl/aid-allocations");
      expect(calls).toEqual([[null, "", "/ppl/aid-allocations"]]);
    } finally {
      if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});
