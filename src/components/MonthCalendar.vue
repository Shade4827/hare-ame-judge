<script setup lang="ts">
import { computed } from "vue";
import { buildMonthGrid } from "../lib/calendar";
import { CITY_MARKS, citiesForDate } from "../lib/selection";
import type { CityId, DateCitySelection } from "../lib/types";

const props = defineProps<{
  year: number;
  month: number;
  selected: DateCitySelection[];
  currentCity: CityId;
  available: Set<string>;
  weekendOnly: boolean;
}>();

const emit = defineEmits<{
  toggle: [date: string];
  prev: [];
  next: [];
}>();

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const cells = computed(() => buildMonthGrid(props.year, props.month));
const currentSelected = computed(
  () =>
    new Set(
      props.selected
        .filter((selection) => selection.cityId === props.currentCity)
        .map((selection) => selection.date),
    ),
);

function isDisabled(date: string, weekend: boolean): boolean {
  if (!props.available.has(date)) return true;
  if (props.weekendOnly && !weekend && !currentSelected.value.has(date)) return true;
  return false;
}

function marksFor(date: string): CityId[] {
  return citiesForDate(props.selected, date);
}

function dayLabel(date: string, day: number): string {
  const cities = marksFor(date);
  if (cities.length === 0) return `${day}日`;
  return `${day}日、選択中の都市 ${cities.map((cityId) => CITY_MARKS[cityId]).join("・")}`;
}
</script>

<template>
  <section class="calendar-card" aria-label="日付カレンダー">
    <header class="calendar-head">
      <button type="button" class="ghost-btn" :disabled="month <= 1" @click="emit('prev')">
        前の月
      </button>
      <h2>{{ year }}年 {{ month }}月</h2>
      <button type="button" class="ghost-btn" :disabled="month >= 12" @click="emit('next')">
        次の月
      </button>
    </header>

    <div class="weekday-row">
      <span
        v-for="label in weekdays"
        :key="label"
        :class="{ weekend: label === '日' || label === '土' }"
      >
        {{ label }}
      </span>
    </div>

    <div class="calendar-grid">
      <template v-for="(cell, index) in cells" :key="cell.date ?? `empty-${index}`">
        <span v-if="!cell.date" class="day-cell empty"></span>
        <button
          v-else
          type="button"
          class="day-cell"
          :class="{
            selected: currentSelected.has(cell.date),
            marked: marksFor(cell.date).length > 0,
            weekend: cell.weekend,
            highlight: cell.weekend,
            muted: weekendOnly && !cell.weekend,
          }"
          :disabled="isDisabled(cell.date, cell.weekend)"
          :aria-pressed="currentSelected.has(cell.date)"
          :aria-label="dayLabel(cell.date, cell.day ?? 0)"
          @click="emit('toggle', cell.date)"
        >
          <span>{{ cell.day }}</span>
          <span v-if="marksFor(cell.date).length > 0" class="city-marks" aria-hidden="true">
            <span
              v-for="markCity in marksFor(cell.date)"
              :key="markCity"
              class="city-mark"
              :class="markCity"
            >
              {{ CITY_MARKS[markCity] }}
            </span>
          </span>
        </button>
      </template>
    </div>
  </section>
</template>
