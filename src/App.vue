<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MonthCalendar from "./components/MonthCalendar.vue";
import ResultReveal from "./components/ResultReveal.vue";
import SiteFooter from "./components/SiteFooter.vue";
import { dataset } from "./data/dataset";
import { formatChipDate } from "./lib/calendar";
import { judgeSelection } from "./lib/scoring";
import { CITY_IDS, type CityId, type Gender, type Judgment } from "./lib/types";
import { isMissingObservation, lastSelectableDate } from "./lib/weather";

const cityId = ref<CityId>("tokyo");
const gender = ref<Gender>("male");
const month = ref(1);
const selected = ref<string[]>([]);
const weekendOnly = ref(false);
const highlightWeekend = ref(true);
const judgment = ref<Judgment | null>(null);
const error = ref("");

const city = computed(() => dataset.cities[cityId.value]);
const available = computed(() => {
  const dates = new Set<string>();
  for (const [date, record] of Object.entries(city.value.days)) {
    if (!isMissingObservation(record)) dates.add(date);
  }
  return dates;
});
const cityCutoff = computed(() => dataset.meta.cityCutoffs[cityId.value]);
const selectableThrough = computed(() => lastSelectableDate(city.value.days));

watch(cityId, () => {
  selected.value = selected.value.filter((date) => available.value.has(date));
  judgment.value = null;
});

function toggleDate(date: string): void {
  if (!available.value.has(date)) return;
  error.value = "";
  if (selected.value.includes(date)) {
    selected.value = selected.value.filter((item) => item !== date);
  } else {
    selected.value = [...selected.value, date].sort();
  }
}

function clearDate(date: string): void {
  error.value = "";
  selected.value = selected.value.filter((item) => item !== date);
}

function clearAll(): void {
  error.value = "";
  selected.value = [];
}

function selectWeekendsInMonth(): void {
  const prefix = `2026-${String(month.value).padStart(2, "0")}-`;
  const next = new Set(selected.value);
  for (const date of available.value) {
    if (!date.startsWith(prefix)) continue;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) next.add(date);
  }
  selected.value = [...next].sort();
}

function judge(): void {
  error.value = "";
  if (selected.value.length === 0) {
    error.value = "日付を1日以上選んでください。";
    return;
  }
  judgment.value = judgeSelection(dataset, cityId.value, selected.value, gender.value);
}
</script>

<template>
  <div class="page">
    <header class="hero">
      <p class="kicker">2026年の実測データで判定</p>
      <h1>晴れ男/晴れ女・雨男/雨女 判定アプリ</h1>
      <p class="lead">
        札幌・東京・名古屋・福岡から都市を選び、2026年のカレンダーで日付を複数選んでください。選んだ日の昼の天気概況、降水量、降雪量、警報から判定します。
      </p>
    </header>

    <main class="layout">
      <section class="panel controls">
        <fieldset>
          <legend>都市</legend>
          <div class="choice-row">
            <label v-for="id in CITY_IDS" :key="id" class="choice">
              <input v-model="cityId" type="radio" :value="id" />
              {{ dataset.cities[id].name }}
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>呼び方</legend>
          <div class="choice-row">
            <label class="choice">
              <input v-model="gender" type="radio" value="male" />
              男
            </label>
            <label class="choice">
              <input v-model="gender" type="radio" value="female" />
              女
            </label>
            <label class="choice">
              <input v-model="gender" type="radio" value="neutral" />
              指定しない（晴れ人）
            </label>
          </div>
        </fieldset>

        <div class="quick-actions">
          <button
            type="button"
            class="ghost-btn"
            :aria-pressed="weekendOnly"
            @click="weekendOnly = !weekendOnly"
          >
            {{ weekendOnly ? "平日も表示" : "週末だけ表示" }}
          </button>
          <button
            type="button"
            class="ghost-btn"
            :aria-pressed="highlightWeekend"
            @click="highlightWeekend = !highlightWeekend"
          >
            {{ highlightWeekend ? "週末ハイライト中" : "週末をハイライト" }}
          </button>
          <button type="button" class="ghost-btn" @click="selectWeekendsInMonth">
            この月の週末を選ぶ
          </button>
        </div>
      </section>

      <MonthCalendar
        :year="2026"
        :month="month"
        :selected="selected"
        :available="available"
        :weekend-only="weekendOnly"
        :highlight-weekend="highlightWeekend"
        @toggle="toggleDate"
        @prev="month = Math.max(1, month - 1)"
        @next="month = Math.min(12, month + 1)"
      />
      <p class="coverage-note">
        {{ city.name }}の天気データは
        {{ cityCutoff }} まで収録しています。昼の天気概況がある日だけ選べます。
        <template v-if="selectableThrough">選べる最終日は {{ selectableThrough }} です。</template>
      </p>

      <section class="panel selection-panel">
        <div class="selection-head">
          <h2>選んだ日</h2>
          <button
            type="button"
            class="ghost-btn"
            :disabled="selected.length === 0"
            @click="clearAll"
          >
            すべて解除
          </button>
        </div>
        <p v-if="selected.length === 0" class="empty-note">まだ日付が選ばれていません。</p>
        <ul v-else class="chip-list">
          <li v-for="date in selected" :key="date">
            <button type="button" class="chip" @click="clearDate(date)">
              {{ formatChipDate(date) }}
              <span aria-hidden="true">×</span>
            </button>
          </li>
        </ul>
        <p v-if="error" class="error-note" role="alert">{{ error }}</p>
        <button type="button" class="primary-btn judge-btn" @click="judge">判定する</button>
      </section>
    </main>

    <SiteFooter :dataset="dataset" />

    <ResultReveal v-if="judgment" :judgment="judgment" @close="judgment = null" />
  </div>
</template>
