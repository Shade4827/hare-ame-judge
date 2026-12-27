export const CITY_IDS = ["sapporo", "tokyo", "nagoya", "osaka", "fukuoka"] as const;

export type CityId = (typeof CITY_IDS)[number];

export type Gender = "male" | "female" | "neutral";

export type WeatherKind = "sunny" | "cloudy" | "rain" | "snow";

export type VerdictKind = WeatherKind | "balanced";

export interface DayRecord {
  day: string;
  night: string;
  prec: string;
  snow: string;
  warnings: string[];
}

export interface CityData {
  name: string;
  days: Record<string, DayRecord>;
}

export interface DatasetMeta {
  year: number;
  weatherSource: string;
  warningSource: string;
  weatherCoverage: string;
  warningCoverage: string;
  dataCutoff: string;
  cityCutoffs: Record<CityId, string>;
}

export interface Dataset {
  meta: DatasetMeta;
  cities: Record<CityId, CityData>;
}

export interface WeatherToken {
  word: string;
  kind: WeatherKind;
  connector: "primary" | "ときどき" | "いちじ" | "のち" | "other";
}

export interface DateCitySelection {
  date: string;
  cityId: CityId;
}

export interface DayScore {
  date: string;
  cityId: CityId;
  cityName: string;
  record: DayRecord;
  missing: boolean;
  primary: WeatherKind | null;
  tokens: WeatherToken[];
  sunny: number;
  cloudy: number;
  rain: number;
  snow: number;
  stormBonus: number;
  reasons: string[];
}

export interface Judgment {
  cityIds: CityId[];
  cityName: string;
  gender: Gender;
  dates: string[];
  days: DayScore[];
  scoredDays: number;
  missingDays: number;
  warningDays: number;
  totals: {
    sunny: number;
    cloudy: number;
    rain: number;
    snow: number;
  };
  shares: {
    sunny: number;
    cloudy: number;
    rain: number;
    snow: number;
  };
  verdict: VerdictKind;
  title: string;
  subtitle: string;
  meterLabel: string;
  meterValue: number;
}
