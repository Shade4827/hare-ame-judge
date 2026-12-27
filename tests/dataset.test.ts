import { describe, expect, it } from "vite-plus/test";
import { dataset } from "../src/data/dataset";
import { CITY_IDS } from "../src/lib/types";
import { isMissingObservation, lastSelectableDate } from "../src/lib/weather";

function datesThrough(cutoff: string): string[] {
  const dates: string[] = [];
  const current = new Date("2026-01-01T00:00:00Z");
  const end = new Date(`${cutoff}T00:00:00Z`);
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

describe("regenerated 2026 dataset", () => {
  it("covers every city from January 1 through the published cutoff", () => {
    expect(dataset.meta.dataCutoff).toBe("2026-12-26");
    expect(Object.keys(dataset.cities).sort()).toEqual([...CITY_IDS].sort());

    for (const cityId of CITY_IDS) {
      const cutoff = dataset.meta.cityCutoffs[cityId];
      const days = dataset.cities[cityId].days;
      expect(cutoff <= dataset.meta.dataCutoff).toBe(true);
      expect(Object.keys(days).sort()).toEqual(datesThrough(cutoff));
      expect(days[cutoff]).toBeDefined();
      expect(lastSelectableDate(days)).toBeTruthy();
    }
  });

  it("keeps weekday observations selectable and missing daytime rows unselectable", () => {
    expect(isMissingObservation(dataset.cities.tokyo.days["2026-01-05"])).toBe(false);
    expect(isMissingObservation(dataset.cities.nagoya.days["2026-01-05"])).toBe(false);
    expect(isMissingObservation(dataset.cities.osaka.days["2026-01-05"])).toBe(false);
    expect(isMissingObservation(dataset.cities.fukuoka.days["2026-01-05"])).toBe(false);
    expect(isMissingObservation(dataset.cities.sapporo.days["2026-10-21"])).toBe(true);
    expect(isMissingObservation(dataset.cities.fukuoka.days["2026-12-15"])).toBe(true);
    expect(isMissingObservation(dataset.cities.nagoya.days["2026-11-25"])).toBe(true);
  });

  it("stores the published late-December observations without rewriting marks", () => {
    expect(dataset.cities.sapporo.days["2026-12-26"]).toMatchObject({
      day: "大雪後一時曇",
      prec: "26.5",
      snow: "27",
    });
    expect(dataset.cities.tokyo.days["2026-12-25"]?.day).toBe("雨");
    expect(dataset.cities.fukuoka.days["2026-12-25"]?.prec).toBe("16.5 ]");
    expect(dataset.cities.nagoya.days["2026-12-26"]?.day).toBe("曇後晴時々みぞれ一時雨");
    expect(dataset.cities.osaka.days["2026-12-26"]).toMatchObject({
      day: "晴後曇時々雨、みぞれを伴う",
      prec: "0.0",
      snow: "--",
    });
  });

  it("includes Osaka for every day through the cutoff", () => {
    expect(dataset.cities.osaka.name).toBe("大阪");
    expect(dataset.meta.cityCutoffs.osaka).toBe("2026-12-26");
    expect(Object.keys(dataset.cities.osaka.days)).toHaveLength(360);
    expect(
      Object.values(dataset.cities.osaka.days).filter((record) => !isMissingObservation(record)),
    ).toHaveLength(360);
  });
});
