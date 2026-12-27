<script setup lang="ts">
import { computed, ref } from "vue";
import MonthCalendar from "./components/MonthCalendar.vue";
import ResultReveal from "./components/ResultReveal.vue";
import SiteFooter from "./components/SiteFooter.vue";
import { dataset } from "./data/dataset";
import { formatChipDate } from "./lib/calendar";
import { judgeSelection } from "./lib/scoring";
import { selectionKey, sortSelections } from "./lib/selection";
import {
  CITY_IDS,
  type CityId,
  type DateCitySelection,
  type Gender,
  type Judgment,
} from "./lib/types";
import { isMissingObservation, lastSelectableDate } from "./lib/weather";

const cityId = ref<CityId>("tokyo");
const gender = ref<Gender>("male");
const month = ref(1);
const selected = ref<DateCitySelection[]>([]);
const weekendOnly = ref(false);
const judgment = ref<Judgment | null>(null);
const error = ref("");

const city = computed(() => dataset.cities[cityId.value]);
const available = computed(() => availableDates(cityId.value));
const cityCutoff = computed(() => dataset.meta.cityCutoffs[cityId.value]);
const selectableThrough = computed(() => lastSelectableDate(city.value.days));

function availableDates(forCity: CityId): Set<string> {
  const dates = new Set<string>();
  for (const [date, record] of Object.entries(dataset.cities[forCity].days)) {
    if (!isMissingObservation(record)) dates.add(date);
  }
  return dates;
}

function canSelect(date: string, forCity: CityId): boolean {
  return availableDates(forCity).has(date);
}

function toggleDate(date: string): void {
  if (!canSelect(date, cityId.value)) return;
  error.value = "";
  const key = selectionKey({ date, cityId: cityId.value });
  if (selected.value.some((item) => selectionKey(item) === key)) {
    selected.value = selected.value.filter((item) => selectionKey(item) !== key);
    return;
  }
  selected.value = sortSelections([...selected.value, { date, cityId: cityId.value }]);
}

function clearSelection(item: DateCitySelection): void {
  error.value = "";
  const key = selectionKey(item);
  selected.value = selected.value.filter((selection) => selectionKey(selection) !== key);
}

function clearAll(): void {
  error.value = "";
  selected.value = [];
}

function changeCity(item: DateCitySelection, nextCity: CityId): void {
  error.value = "";
  if (!canSelect(item.date, nextCity)) return;
  const withoutCurrent = selected.value.filter(
    (selection) => selectionKey(selection) !== selectionKey(item),
  );
  selected.value = sortSelections([...withoutCurrent, { date: item.date, cityId: nextCity }]);
}

function selectWeekendsInMonth(): void {
  const prefix = `2026-${String(month.value).padStart(2, "0")}-`;
  const next = [...selected.value];
  for (const date of available.value) {
    if (!date.startsWith(prefix)) continue;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) next.push({ date, cityId: cityId.value });
  }
  selected.value = sortSelections(next);
}

function judge(): void {
  error.value = "";
  if (selected.value.length === 0) {
    error.value = "日付を1日以上選んでください。";
    return;
  }
  judgment.value = judgeSelection(dataset, selected.value, gender.value);
}
</script>

<template>
  <div class="page">
    <header class="hero">
      <p class="kicker">2026年の実測データでジャッジ</p>
      <h1 class="hero-title">
        <span>ハレアメ</span>
        <span class="hero-title-judge">JUDGE</span>
      </h1>
      <p class="lead">
        日付ごとに札幌・東京・名古屋・大阪・福岡を選べます。いま選んでいる都市でカレンダーの日付を押し、選んだ日の昼の天気概況、降水量、降雪量、警報から判定します。
      </p>
    </header>

    <main class="layout">
      <section class="panel controls">
        <fieldset>
          <legend>いま選ぶ都市</legend>
          <p class="field-note">
            カレンダーで日付を押すと、この都市の日として追加します。同じ日付でも、都市を切り替えて別の都市を追加できます。
          </p>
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
          <button type="button" class="ghost-btn" @click="selectWeekendsInMonth">
            この月の週末を選ぶ
          </button>
        </div>
      </section>

      <MonthCalendar
        :year="2026"
        :month="month"
        :selected="selected"
        :current-city="cityId"
        :available="available"
        :weekend-only="weekendOnly"
        @toggle="toggleDate"
        @prev="month = Math.max(1, month - 1)"
        @next="month = Math.min(12, month + 1)"
      />
      <p class="coverage-note">
        {{ city.name }}の天気データは
        {{ cityCutoff }} まで収録しています。この都市で昼の天気概況がある日だけ選べます。
        <template v-if="selectableThrough">選べる最終日は {{ selectableThrough }} です。</template>
        カレンダーの印は、その日に選んでいる都市です。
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
        <ul v-else class="selection-list">
          <li v-for="item in selected" :key="selectionKey(item)" class="selection-item">
            <span class="selection-date">{{ formatChipDate(item.date) }}</span>
            <label class="selection-city">
              <span class="sr-only">{{ formatChipDate(item.date) }}の都市</span>
              <select
                :value="item.cityId"
                @change="changeCity(item, ($event.target as HTMLSelectElement).value as CityId)"
              >
                <option
                  v-for="id in CITY_IDS"
                  :key="id"
                  :value="id"
                  :disabled="!canSelect(item.date, id)"
                >
                  {{ dataset.cities[id].name }}
                </option>
              </select>
            </label>
            <button
              type="button"
              class="chip-remove"
              :aria-label="`${formatChipDate(item.date)} ${dataset.cities[item.cityId].name}を解除`"
              @click="clearSelection(item)"
            >
              ×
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
