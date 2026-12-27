import { sortSelections } from "./selection";
import type {
  CityId,
  DateCitySelection,
  Dataset,
  DayRecord,
  DayScore,
  Gender,
  Judgment,
  VerdictKind,
  WeatherKind,
  WeatherToken,
} from "./types";
import { CITY_IDS } from "./types";
import { isMissingObservation, parseMeasure, tokenizeOverview } from "./weather";

const PRIMARY_POINTS: Record<string, Partial<Record<WeatherKind, number>>> = {
  快晴: { sunny: 4 },
  晴: { sunny: 3 },
  薄曇: { cloudy: 2, sunny: 0.4 },
  曇: { cloudy: 2 },
  霧: { cloudy: 2 },
  雨: { rain: 3 },
  大雨: { rain: 4 },
  雷雨: { rain: 3.5 },
  雪: { snow: 3 },
  大雪: { snow: 4 },
  みぞれ: { snow: 2, rain: 1 },
  あられ: { snow: 2.5 },
  ふぶき: { snow: 3.5 },
};

const CONNECTOR_WEIGHT: Record<WeatherToken["connector"], number> = {
  primary: 1,
  ときどき: 1.1,
  いちじ: 0.6,
  のち: 1.4,
  other: 0.8,
};

function addPoints(bucket: Record<WeatherKind, number>, kind: WeatherKind, amount: number): void {
  bucket[kind] += amount;
}

function scoreTokens(tokens: WeatherToken[]): {
  points: Record<WeatherKind, number>;
  reasons: string[];
} {
  const points: Record<WeatherKind, number> = { sunny: 0, cloudy: 0, rain: 0, snow: 0 };
  const reasons: string[] = [];

  tokens.forEach((token, index) => {
    if (index === 0) {
      const primary = PRIMARY_POINTS[token.word] ?? { [token.kind]: 2 };
      for (const [kind, amount] of Object.entries(primary) as Array<[WeatherKind, number]>) {
        addPoints(points, kind, amount);
      }
      reasons.push(`昼の主天気「${token.word}」を${labelKind(token.kind)}として加点`);
      return;
    }

    const weight = CONNECTOR_WEIGHT[token.connector];
    addPoints(points, token.kind, weight);
    const connectorLabel =
      token.connector === "ときどき"
        ? "時々"
        : token.connector === "いちじ"
          ? "一時"
          : token.connector === "のち"
            ? "後"
            : "続き";
    reasons.push(`${connectorLabel}「${token.word}」を弱い${labelKind(token.kind)}信号として加点`);
  });

  return { points, reasons };
}

function labelKind(kind: WeatherKind): string {
  if (kind === "sunny") return "晴れ";
  if (kind === "cloudy") return "曇り";
  if (kind === "rain") return "雨";
  return "雪";
}

function warningBonus(warnings: string[]): {
  rain: number;
  snow: number;
  storm: number;
  reasons: string[];
} {
  let rain = 0;
  let snow = 0;
  let storm = 0;
  const reasons: string[] = [];

  for (const warning of warnings) {
    if (warning.includes("大雪") || warning.includes("暴風雪")) {
      snow += 3.5;
      storm += 1;
      reasons.push(`警報「${warning}」で雪・吹雪ボーナス`);
      continue;
    }
    if (warning.includes("大雨") || warning.includes("土砂")) {
      rain += 3.5;
      storm += 1;
      reasons.push(`警報「${warning}」で雨・嵐ボーナス`);
      continue;
    }
    if (warning.includes("暴風")) {
      rain += 2;
      storm += 1.5;
      reasons.push(`警報「${warning}」で嵐ボーナス`);
    }
  }

  return { rain, snow, storm, reasons };
}

export function scoreDay(
  date: string,
  record: DayRecord,
  cityId: CityId = "tokyo",
  cityName = "",
): DayScore {
  if (isMissingObservation(record)) {
    return {
      date,
      cityId,
      cityName,
      record,
      missing: true,
      primary: null,
      tokens: [],
      sunny: 0,
      cloudy: 0,
      rain: 0,
      snow: 0,
      stormBonus: 0,
      reasons: ["昼の天気概況が欠測のため、この日は判定から除外"],
    };
  }

  const tokens = tokenizeOverview(record.day);
  const { points, reasons } = scoreTokens(tokens);
  if (record.day.includes("雷")) {
    points.rain += 0.8;
    reasons.push("雷の記載があるため雨信号を追加");
  }

  const precip = parseMeasure(record.prec);
  const snowfall = parseMeasure(record.snow);
  if (snowfall !== null && snowfall >= 1) {
    const bonus = Math.min(1.5, snowfall / 10);
    points.snow += bonus;
    reasons.push(`降雪量 ${record.snow} cm を雪信号に加算`);
  } else if (precip !== null && precip >= 1) {
    const bonus = Math.min(1.5, precip / 20);
    points.rain += bonus;
    reasons.push(`降水量 ${record.prec} mm を雨信号に加算`);
  }

  const warnings = warningBonus(record.warnings);
  points.rain += warnings.rain;
  points.snow += warnings.snow;
  reasons.push(...warnings.reasons);

  return {
    date,
    cityId,
    cityName,
    record,
    missing: false,
    primary: tokens[0]?.kind ?? null,
    tokens,
    sunny: round1(points.sunny),
    cloudy: round1(points.cloudy),
    rain: round1(points.rain),
    snow: round1(points.snow),
    stormBonus: warnings.storm,
    reasons,
  };
}

function summarizeCityNames(dataset: Dataset, cityIds: CityId[]): string {
  return cityIds.map((cityId) => dataset.cities[cityId].name).join("・");
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function share(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function personSuffix(gender: Gender): string {
  if (gender === "male") return "男";
  if (gender === "female") return "女";
  return "人";
}

function titled(base: string, gender: Gender): string {
  return `${base}${personSuffix(gender)}`;
}

function decideVerdict(totals: Judgment["totals"], warningDays: number): VerdictKind {
  const decisive = totals.sunny + totals.rain + totals.snow;
  const snowShare = decisive > 0 ? totals.snow / decisive : 0;
  const rainShare = decisive > 0 ? totals.rain / decisive : 0;
  const sunnyShare = decisive > 0 ? totals.sunny / decisive : 0;

  if (snowShare >= 0.38 && totals.snow >= totals.rain && totals.snow >= totals.sunny * 0.85) {
    return "snow";
  }
  if (rainShare >= 0.42 && totals.rain > totals.sunny) {
    return "rain";
  }
  if (sunnyShare >= 0.48 && totals.sunny > totals.rain && totals.sunny >= totals.snow) {
    return "sunny";
  }
  if (warningDays > 0 && totals.rain + totals.snow > totals.sunny) {
    return totals.snow > totals.rain ? "snow" : "rain";
  }
  return "balanced";
}

function rankTitle(
  verdict: VerdictKind,
  gender: Gender,
  shares: Judgment["shares"],
  warningDays: number,
): { title: string; subtitle: string } {
  if (warningDays > 0 && (verdict === "rain" || verdict === "snow")) {
    return {
      title: "嵐を呼ぶ者",
      subtitle:
        verdict === "snow"
          ? "選んだ日に警報が出ており、雪と荒れ模様が重なりました。"
          : "選んだ日に警報が出ており、雨と荒れ模様が重なりました。",
    };
  }

  if (verdict === "sunny") {
    if (shares.sunny >= 72) {
      return {
        title: titled("伝説の晴れ", gender),
        subtitle: "昼の天気概況が晴れ側に大きく傾いています。",
      };
    }
    if (shares.sunny >= 58) {
      return {
        title: titled("筋金入りの晴れ", gender),
        subtitle: "晴れの日が続き、雨や雪の信号は控えめです。",
      };
    }
    return {
      title: titled("晴れ", gender),
      subtitle: "全体として晴れの信号が優勢です。",
    };
  }

  if (verdict === "rain") {
    if (shares.rain >= 72) {
      return {
        title: titled("伝説の雨", gender),
        subtitle: "昼の天気概況と降水の信号が雨側に大きく傾いています。",
      };
    }
    if (shares.rain >= 58) {
      return {
        title: titled("筋金入りの雨", gender),
        subtitle: "雨の日が多く、晴れの信号を上回っています。",
      };
    }
    return {
      title: titled("雨", gender),
      subtitle: "全体として雨の信号が優勢です。",
    };
  }

  if (verdict === "snow") {
    if (shares.snow >= 72) {
      return {
        title: titled("伝説の雪", gender),
        subtitle: "昼の天気概況と降雪の信号が雪側に大きく傾いています。",
      };
    }
    if (shares.snow >= 58) {
      return {
        title: titled("筋金入りの雪", gender),
        subtitle: "雪の日が多く、ほかの天気を上回っています。",
      };
    }
    return {
      title: titled("雪", gender),
      subtitle: "全体として雪の信号が優勢です。",
    };
  }

  return {
    title: gender === "neutral" ? "曇り空のふつう人" : `曇り空のふつう${personSuffix(gender)}`,
    subtitle: "晴れ・雨・雪のどれにも大きく偏らず、曇りや混在の日が目立ちます。",
  };
}

export function judgeSelection(
  dataset: Dataset,
  selections: DateCitySelection[],
  gender: Gender,
): Judgment {
  const uniqueSelections = sortSelections(selections);
  const days = uniqueSelections.map((selection) => {
    const city = dataset.cities[selection.cityId];
    const record = city.days[selection.date];
    if (!record) {
      return scoreDay(
        selection.date,
        { day: "×", night: "", prec: "", snow: "", warnings: [] },
        selection.cityId,
        city.name,
      );
    }
    return scoreDay(selection.date, record, selection.cityId, city.name);
  });
  const cityIds = CITY_IDS.filter((cityId) =>
    uniqueSelections.some((selection) => selection.cityId === cityId),
  );
  const uniqueDates = [...new Set(uniqueSelections.map((selection) => selection.date))];

  const scored = days.filter((day) => !day.missing);
  const totals = scored.reduce(
    (acc, day) => {
      acc.sunny += day.sunny;
      acc.cloudy += day.cloudy;
      acc.rain += day.rain;
      acc.snow += day.snow;
      return acc;
    },
    { sunny: 0, cloudy: 0, rain: 0, snow: 0 },
  );
  totals.sunny = round1(totals.sunny);
  totals.cloudy = round1(totals.cloudy);
  totals.rain = round1(totals.rain);
  totals.snow = round1(totals.snow);

  const totalPoints = totals.sunny + totals.cloudy + totals.rain + totals.snow;
  const shares = {
    sunny: share(totals.sunny, totalPoints),
    cloudy: share(totals.cloudy, totalPoints),
    rain: share(totals.rain, totalPoints),
    snow: share(totals.snow, totalPoints),
  };
  const warningDays = scored.filter((day) => day.record.warnings.length > 0).length;
  const verdict = scored.length === 0 ? "balanced" : decideVerdict(totals, warningDays);
  const rank = rankTitle(verdict, gender, shares, warningDays);
  const meterValue =
    verdict === "sunny"
      ? shares.sunny
      : verdict === "rain"
        ? shares.rain
        : verdict === "snow"
          ? shares.snow
          : shares.cloudy;
  const meterLabel =
    verdict === "sunny"
      ? "晴れ度"
      : verdict === "rain"
        ? "雨度"
        : verdict === "snow"
          ? "雪度"
          : "曇り度";

  return {
    cityIds,
    cityName: summarizeCityNames(dataset, cityIds),
    gender,
    dates: uniqueDates,
    days,
    scoredDays: scored.length,
    missingDays: days.length - scored.length,
    warningDays,
    totals,
    shares,
    verdict,
    title: scored.length === 0 ? "判定できる日がありません" : rank.title,
    subtitle:
      scored.length === 0 ? "選んだ日はすべて欠測、またはデータがありません。" : rank.subtitle,
    meterLabel,
    meterValue,
  };
}

export function buildShareText(judgment: Judgment): string {
  const genderLabel =
    judgment.gender === "male" ? "男" : judgment.gender === "female" ? "女" : "指定なし";
  const lines = [
    "【ハレアメ JUDGE】",
    `都市: ${judgment.cityName}`,
    `呼び方: ${genderLabel}`,
    `選んだ日: ${judgment.days.map((day) => `${day.date}（${day.cityName}）`).join("、")}`,
    `判定: ${judgment.title}`,
    `${judgment.meterLabel}: ${judgment.meterValue}%`,
    `晴れ ${judgment.shares.sunny}% / 曇り ${judgment.shares.cloudy}% / 雨 ${judgment.shares.rain}% / 雪 ${judgment.shares.snow}%`,
    judgment.warningDays > 0 ? `警報のあった日: ${judgment.warningDays}日` : "警報のあった日: なし",
  ];
  return lines.join("\n");
}
