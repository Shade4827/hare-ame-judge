import { describe, expect, it } from "vite-plus/test";
import { citiesForDate, sortSelections } from "../src/lib/selection";

describe("per-date city selections", () => {
  it("sorts by date and city order and drops duplicate date-city pairs", () => {
    expect(
      sortSelections([
        { date: "2026-05-05", cityId: "fukuoka" },
        { date: "2026-01-03", cityId: "tokyo" },
        { date: "2026-01-03", cityId: "sapporo" },
        { date: "2026-05-05", cityId: "fukuoka" },
      ]),
    ).toEqual([
      { date: "2026-01-03", cityId: "sapporo" },
      { date: "2026-01-03", cityId: "tokyo" },
      { date: "2026-05-05", cityId: "fukuoka" },
    ]);
  });

  it("lists every city marked on a calendar date", () => {
    const selections = [
      { date: "2026-01-03", cityId: "sapporo" as const },
      { date: "2026-01-03", cityId: "fukuoka" as const },
      { date: "2026-05-05", cityId: "fukuoka" as const },
    ];
    expect(citiesForDate(selections, "2026-01-03")).toEqual(["sapporo", "fukuoka"]);
    expect(citiesForDate(selections, "2026-05-05")).toEqual(["fukuoka"]);
  });
});
