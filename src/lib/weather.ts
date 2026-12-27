import type { DayRecord, WeatherKind, WeatherToken } from "./types";

const WEATHER_WORDS: Array<{ word: string; kind: WeatherKind }> = [
  { word: "大雨", kind: "rain" },
  { word: "大雪", kind: "snow" },
  { word: "雷雨", kind: "rain" },
  { word: "快晴", kind: "sunny" },
  { word: "薄曇", kind: "cloudy" },
  { word: "みぞれ", kind: "snow" },
  { word: "あられ", kind: "snow" },
  { word: "ふぶき", kind: "snow" },
  { word: "晴", kind: "sunny" },
  { word: "曇", kind: "cloudy" },
  { word: "雨", kind: "rain" },
  { word: "雪", kind: "snow" },
  { word: "霧", kind: "cloudy" },
];

export function isMissingObservation(record: DayRecord | undefined): boolean {
  if (!record) return true;
  const day = record.day.trim();
  return day === "" || day === "×";
}

export function lastSelectableDate(days: Record<string, DayRecord>): string | null {
  const dates = Object.keys(days)
    .filter((date) => !isMissingObservation(days[date]))
    .sort();
  return dates.at(-1) ?? null;
}

export function parseMeasure(raw: string): number | null {
  const match = raw.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

export function formatMeasure(raw: string, unit: string): string {
  if (raw === "") return "記録なし";
  if (raw === "--") return "なし";
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return `${raw}${unit}`;
  return raw;
}

export function tokenizeOverview(text: string): WeatherToken[] {
  const tokens: WeatherToken[] = [];
  let index = 0;
  let pending: WeatherToken["connector"] = "primary";

  while (index < text.length) {
    if (text.startsWith("時々", index)) {
      pending = "ときどき";
      index += 2;
      continue;
    }
    if (text.startsWith("一時", index)) {
      pending = "いちじ";
      index += 2;
      continue;
    }
    if (text.startsWith("後", index)) {
      pending = "のち";
      index += 1;
      continue;
    }

    const found = WEATHER_WORDS.find((entry) => text.startsWith(entry.word, index));
    if (found) {
      tokens.push({
        word: found.word,
        kind: found.kind,
        connector: tokens.length === 0 ? "primary" : pending,
      });
      pending = "other";
      index += found.word.length;
      continue;
    }

    index += 1;
  }

  return tokens;
}

export function kindLabel(kind: WeatherKind | "balanced"): string {
  switch (kind) {
    case "sunny":
      return "晴れ";
    case "cloudy":
      return "曇り";
    case "rain":
      return "雨";
    case "snow":
      return "雪";
    case "balanced":
      return "ふつう";
  }
}
