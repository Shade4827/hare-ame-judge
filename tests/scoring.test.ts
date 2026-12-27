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
    const result = judgeSelection(
      dataset,
      sunnyDates.map((date) => ({ date, cityId: "tokyo" as const })),
      "female",
    );
    expect(result.verdict).toBe("sunny");
    expect(result.title).toContain("晴れ女");
    expect(result.meterValue).toBeGreaterThan(50);
  });

  it("judges warning-heavy Sapporo snow days as a storm caller", () => {
    const result = judgeSelection(
      dataset,
      [
        { date: "2026-01-08", cityId: "sapporo" },
        { date: "2026-01-02", cityId: "sapporo" },
      ],
      "male",
    );
    expect(result.warningDays).toBeGreaterThan(0);
    expect(["snow", "rain"]).toContain(result.verdict);
    expect(result.title).toBe("嵐を呼ぶ者");
  });

  it("uses the neutral 晴れ人 wording", () => {
    const result = judgeSelection(dataset, [{ date: "2026-12-22", cityId: "tokyo" }], "neutral");
    expect(result.title).toContain("晴れ人");
  });

  it("builds share text from the judgment", () => {
    const result = judgeSelection(dataset, [{ date: "2026-12-22", cityId: "tokyo" }], "male");
    const text = buildShareText(result);
    expect(text).toContain("ハレアメ JUDGE");
    expect(text).toContain("東京");
    expect(text).toContain(result.title);
    expect(text).toContain("2026-12-22（東京）");
  });

  it("judges selectable Fukuoka and Nagoya days", () => {
    const fukuoka = judgeSelection(
      dataset,
      [
        { date: "2026-12-24", cityId: "fukuoka" },
        { date: "2026-12-26", cityId: "fukuoka" },
      ],
      "male",
    );
    expect(fukuoka.cityName).toBe("福岡");
    expect(fukuoka.scoredDays).toBe(2);
    expect(fukuoka.days.map((day) => day.cityName)).toEqual(["福岡", "福岡"]);
    expect(fukuoka.title.length).toBeGreaterThan(0);

    const nagoya = judgeSelection(
      dataset,
      [
        { date: "2026-01-05", cityId: "nagoya" },
        { date: "2026-12-26", cityId: "nagoya" },
      ],
      "female",
    );
    expect(nagoya.cityName).toBe("名古屋");
    expect(nagoya.scoredDays).toBe(2);
    expect(nagoya.title.length).toBeGreaterThan(0);

    const osaka = judgeSelection(
      dataset,
      [
        { date: "2026-01-03", cityId: "osaka" },
        { date: "2026-12-26", cityId: "osaka" },
      ],
      "male",
    );
    expect(osaka.cityName).toBe("大阪");
    expect(osaka.scoredDays).toBe(2);
    expect(osaka.days[0]?.record.day).toBe("晴後時々曇一時雨");
    expect(osaka.days[1]?.record.day).toBe("晴後曇時々雨、みぞれを伴う");
  });

  it("scores each selected date with that date's own city", () => {
    const result = judgeSelection(
      dataset,
      [
        { date: "2026-01-03", cityId: "sapporo" },
        { date: "2026-05-05", cityId: "osaka" },
      ],
      "male",
    );

    expect(result.cityName).toBe("札幌・大阪");
    expect(result.scoredDays).toBe(2);
    expect(result.days[0]).toMatchObject({
      date: "2026-01-03",
      cityId: "sapporo",
      cityName: "札幌",
    });
    expect(result.days[0]?.record.day).toBe(dataset.cities.sapporo.days["2026-01-03"]?.day);
    expect(result.days[0]?.record.day).not.toBe(dataset.cities.tokyo.days["2026-01-03"]?.day);
    expect(result.days[1]).toMatchObject({
      date: "2026-05-05",
      cityId: "osaka",
      cityName: "大阪",
    });
    expect(result.days[1]?.record.day).toBe(dataset.cities.osaka.days["2026-05-05"]?.day);

    const text = buildShareText(result);
    expect(text).toContain("札幌・大阪");
    expect(text).toContain("2026-01-03（札幌）");
    expect(text).toContain("2026-05-05（大阪）");
  });

  it("keeps the same calendar date separate when two cities are selected", () => {
    const result = judgeSelection(
      dataset,
      [
        { date: "2026-01-03", cityId: "tokyo" },
        { date: "2026-01-03", cityId: "sapporo" },
      ],
      "female",
    );

    expect(result.days).toHaveLength(2);
    expect(result.days.map((day) => day.cityName)).toEqual(["札幌", "東京"]);
    expect(result.days[0]?.record.day).toBe("曇時々雪");
    expect(result.days[1]?.record.day).toBe("快晴");
  });
});
