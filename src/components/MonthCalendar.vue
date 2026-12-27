<script setup lang="ts">
import { computed } from "vue";
import { buildMonthGrid } from "../lib/calendar";

const props = defineProps<{
  year: number;
  month: number;
  selected: string[];
  available: Set<string>;
  weekendOnly: boolean;
  highlightWeekend: boolean;
}>();

const emit = defineEmits<{
  toggle: [date: string];
  prev: [];
  next: [];
}>();

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const cells = computed(() => buildMonthGrid(props.year, props.month));
const selectedSet = computed(() => new Set(props.selected));

function isDisabled(date: string, weekend: boolean): boolean {
  if (!props.available.has(date)) return true;
  if (props.weekendOnly && !weekend && !selectedSet.value.has(date)) return true;
  return false;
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
            selected: selectedSet.has(cell.date),
            weekend: cell.weekend,
            highlight: highlightWeekend && cell.weekend,
            muted: weekendOnly && !cell.weekend,
          }"
          :disabled="isDisabled(cell.date, cell.weekend)"
          :aria-pressed="selectedSet.has(cell.date)"
          @click="emit('toggle', cell.date)"
        >
          {{ cell.day }}
        </button>
      </template>
    </div>
  </section>
</template>
