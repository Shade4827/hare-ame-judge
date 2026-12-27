import { CITY_IDS, type CityId, type DateCitySelection } from "./types";

export const CITY_MARKS: Record<CityId, string> = {
  sapporo: "札",
  tokyo: "東",
  nagoya: "名",
  osaka: "阪",
  fukuoka: "福",
};

export function selectionKey(selection: DateCitySelection): string {
  return `${selection.date}:${selection.cityId}`;
}

export function compareSelections(left: DateCitySelection, right: DateCitySelection): number {
  if (left.date !== right.date) return left.date.localeCompare(right.date);
  return CITY_IDS.indexOf(left.cityId) - CITY_IDS.indexOf(right.cityId);
}

export function sortSelections(selections: DateCitySelection[]): DateCitySelection[] {
  const unique = new Map<string, DateCitySelection>();
  for (const selection of selections) {
    unique.set(selectionKey(selection), selection);
  }
  return [...unique.values()].sort(compareSelections);
}

export function citiesForDate(selections: DateCitySelection[], date: string): CityId[] {
  const selected = new Set(
    selections.filter((selection) => selection.date === date).map((selection) => selection.cityId),
  );
  return CITY_IDS.filter((cityId) => selected.has(cityId));
}
