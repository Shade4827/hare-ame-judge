import { describe, expect, it } from "vite-plus/test";
import { dataset } from "../src/data/dataset";
import { buildShareText, judgeSelection, scoreDay } from "../src/lib/scoring";
import { isMissingObservation, parseMeasure, tokenizeOverview } from "../src/lib/weather";

describe("weather overview parsing", () => {
  it("classifies leading sunny, cloudy, rain, and snow words", () => {
    expect(tokenizeOverview("快晴")[0]?.kind).toBe("sunny");
    expect(tokenizeOverview("晴後時々曇")[0]?.kind).toBe("sunny");
    expect(tokenizeOverview("薄曇")[0]?.kind).toBe("cloudy");
    expect(tokenizeOverview("曇一時雨").map((token) => token.kind)).toEqual(["cloudy", "rain"]);
    expect(tokenizeOverview("大雨時々曇")[0]?.kind).toBe("rain");
    expect(tokenizeOverview("みぞれ一時雪後曇").map((token) => token.word)).toEqual([
      "みぞれ",
      "雪",
      "曇",
    ]);
  });

  it("treats × and empty day as missing observations", () => {
    expect(isMissingObservation(dataset.cities.sapporo.days["2026-09-06"])).toBe(true);
    expect(isMissingObservation(dataset.cities.sapporo.days["2026-12-25"])).toBe(false);
    expect(isMissingObservation(dataset.cities.tokyo.days["2026-01-01"])).toBe(false);
    expect(isMissingObservation(dataset.cities.nagoya.days["2026-12-01"])).toBe(true);
    expect(isMissingObservation(dataset.cities.fukuoka.days["2026-12-25"])).toBe(true);
  });

  it("reads numeric measurements without rewriting the original strings", () => {
    expect(dataset.cities.sapporo.days["2026-10-21"]?.prec).toBe("0.5 ]");
    expect(parseMeasure("0.5 ]")).toBe(0.5);
    expect(parseMeasure("--")).toBeNull();
    expect(parseMeasure("")).toBeNull();
  });
});

describe("day scoring", () => {
  it("gives a clear sunny day a sunny primary score", () => {
    const record = dataset.cities.tokyo.days["2026-12-22"];
    expect(record?.day).toBe("快晴");
    const scored = scoreDay("2026-12-22", record!);
    expect(scored.missing).toBe(false);
    expect(scored.primary).toBe("sunny");
    expect(scored.sunny).toBeGreaterThan(scored.rain);
  });

  it("counts partial rain as a weaker rainy signal", () => {
    const record = dataset.cities.tokyo.days["2026-10-20"];
    expect(record?.day).toBe("曇一時雨");
    const scored = scoreDay("2026-10-20", record!);
    expect(scored.primary).toBe("cloudy");
    expect(scored.rain).toBeGreaterThan(0);
    expect(scored.cloudy).toBeGreaterThan(scored.rain);
  });

  it("adds a strong snow bonus when a warning is active", () => {
    const record = dataset.cities.sapporo.days["2026-01-08"];
    expect(record?.day).toBe("大雪時々曇");
    expect(record?.warnings).toContain("大雪警報");
    const scored = scoreDay("2026-01-08", record!);
    expect(scored.primary).toBe("snow");
    expect(scored.snow).toBeGreaterThan(6);
    expect(scored.reasons.some((reason) => reason.includes("大雪警報"))).toBe(true);
  });

  it("excludes missing daytime observations from the score", () => {
    const scored = scoreDay("2026-09-06", dataset.cities.sapporo.days["2026-09-06"]!);
    expect(scored.missing).toBe(true);
    expect(scored.sunny + scored.rain + scored.snow + scored.cloudy).toBe(0);
  });
});

describe("selection judgment", () => {
  it("judges a sunny Tokyo stretch as a sunny person", () => {
    const sunnyDates = Object.entries(dataset.cities.tokyo.days)
      .filter(([, record]) => record.day === "快晴" || record.day.startsWith("晴"))
      .slice(0, 6)
      .map(([date]) => date);
    const result = judgeSelection(dataset, "tokyo", sunnyDates, "female");
    expect(result.verdict).toBe("sunny");
    expect(result.title).toContain("晴れ女");
    expect(result.meterValue).toBeGreaterThan(50);
  });

  it("judges warning-heavy Sapporo snow days as a storm caller", () => {
    const result = judgeSelection(dataset, "sapporo", ["2026-01-08", "2026-01-02"], "male");
    expect(result.warningDays).toBeGreaterThan(0);
    expect(["snow", "rain"]).toContain(result.verdict);
    expect(result.title).toBe("嵐を呼ぶ者");
  });

  it("uses the neutral 晴れ人 wording", () => {
    const result = judgeSelection(dataset, "tokyo", ["2026-12-22"], "neutral");
    expect(result.title).toContain("晴れ人");
  });

  it("builds share text from the judgment", () => {
    const result = judgeSelection(dataset, "tokyo", ["2026-12-22"], "male");
    const text = buildShareText(result);
    expect(text).toContain("東京");
    expect(text).toContain(result.title);
    expect(text).toContain("2026-12-22");
  });

  it("judges selectable Fukuoka and Nagoya days", () => {
    const fukuoka = judgeSelection(dataset, "fukuoka", ["2026-12-24", "2026-12-26"], "male");
    expect(fukuoka.cityName).toBe("福岡");
    expect(fukuoka.scoredDays).toBe(2);
    expect(fukuoka.title.length).toBeGreaterThan(0);

    const nagoya = judgeSelection(dataset, "nagoya", ["2026-01-05", "2026-12-26"], "female");
    expect(nagoya.cityName).toBe("名古屋");
    expect(nagoya.scoredDays).toBe(2);
    expect(nagoya.title.length).toBeGreaterThan(0);
  });
});
