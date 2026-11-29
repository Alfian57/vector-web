import { describe, expect, test } from "bun:test";
import { paginationItems, paginationPageNumbers } from "../../lib/pagination";

describe("dashboard pagination", () => {
  test("shows all pages for short result sets and nearby pages for long ones", () => {
    expect(paginationPageNumbers(0, 4, false)).toEqual([0, 1, 2, 3]);
    expect(paginationItems(6, 20, true)).toEqual([
      { type: "page", page: 0 },
      { type: "page", page: 1 },
      { type: "ellipsis", key: "1-5" },
      { type: "page", page: 5 },
      { type: "page", page: 6 },
      { type: "page", page: 7 },
      { type: "ellipsis", key: "7-18" },
      { type: "page", page: 18 },
      { type: "page", page: 19 },
    ]);
  });

  test("supports unknown totals and empty result sets", () => {
    expect(paginationPageNumbers(2, undefined, true)).toEqual([0, 1, 2, 3]);
    expect(paginationPageNumbers(0, undefined, false)).toEqual([0]);
    expect(paginationItems(0, 0, false)).toEqual([]);
  });
});
