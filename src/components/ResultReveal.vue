<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Judgment } from "../lib/types";
import { formatLongDate } from "../lib/calendar";
import { formatMeasure, kindLabel } from "../lib/weather";
import { buildShareText } from "../lib/scoring";

const props = defineProps<{
  judgment: Judgment;
}>();

const emit = defineEmits<{
  close: [];
}>();

const reducedMotion = ref(false);
const phase = ref<"countdown" | "reveal" | "result">("countdown");
const count = ref(3);
const copied = ref(false);
let timers: number[] = [];

const effect = computed(() => {
  if (props.judgment.verdict === "sunny") return "sun";
  if (props.judgment.verdict === "snow") return "snow";
  if (props.judgment.verdict === "rain") return "rain";
  return "cloud";
});

const particles = computed(() =>
  Array.from({ length: 36 }, (_, index) => ({
    id: index,
    left: `${(index * 17 + 8) % 100}%`,
    delay: `${(index % 12) * -0.18}s`,
    size: `${6 + (index % 5) * 2}px`,
  })),
);

function clearTimers(): void {
  for (const timer of timers) window.clearTimeout(timer);
  timers = [];
}

function finishReveal(): void {
  phase.value = "result";
}

function skip(): void {
  clearTimers();
  finishReveal();
}

function startSequence(): void {
  clearTimers();
  copied.value = false;
  if (reducedMotion.value) {
    phase.value = "result";
    return;
  }
  phase.value = "countdown";
  count.value = 3;
  timers.push(
    window.setTimeout(() => {
      count.value = 2;
    }, 700),
  );
  timers.push(
    window.setTimeout(() => {
      count.value = 1;
    }, 1400),
  );
  timers.push(
    window.setTimeout(() => {
      phase.value = "reveal";
    }, 2100),
  );
  timers.push(
    window.setTimeout(() => {
      finishReveal();
    }, 3600),
  );
}

async function copyShare(): Promise<void> {
  const text = buildShareText(props.judgment);
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    copied.value = true;
  }
}

onMounted(() => {
  reducedMotion.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.body.style.overflow = "hidden";
  startSequence();
});

watch(
  () => props.judgment,
  () => startSequence(),
);

onBeforeUnmount(() => {
  clearTimers();
  document.body.style.overflow = "";
});
</script>

<template>
  <div
    class="reveal-overlay"
    :class="[`effect-${effect}`, `phase-${phase}`]"
    role="dialog"
    aria-modal="true"
  >
    <div class="reveal-backdrop"></div>
    <div class="spotlight" aria-hidden="true"></div>

    <div v-if="phase !== 'countdown'" class="fx-layer" aria-hidden="true">
      <span v-if="effect === 'sun'" class="sun-burst"></span>
      <span
        v-for="particle in particles"
        :key="particle.id"
        class="particle"
        :style="{
          left: particle.left,
          animationDelay: particle.delay,
          width: effect === 'rain' ? '2px' : particle.size,
          height: effect === 'rain' ? '18px' : particle.size,
        }"
      ></span>
      <span v-if="effect === 'rain'" class="lightning"></span>
    </div>

    <button type="button" class="skip-btn" @click="phase === 'result' ? emit('close') : skip()">
      {{ phase === "result" ? "閉じる" : "演出をスキップ" }}
    </button>

    <div v-if="phase === 'countdown'" class="countdown-stage">
      <p class="drumroll">判定中…</p>
      <p class="countdown-number">{{ count }}</p>
    </div>

    <div v-else class="reveal-stage" :class="{ settled: phase === 'result' }">
      <p class="eyebrow">{{ judgment.cityName }} / {{ judgment.scoredDays }}日分の実測</p>
      <h2 class="result-title">{{ judgment.title }}</h2>
      <p class="result-subtitle">{{ judgment.subtitle }}</p>

      <div class="meter-block">
        <div class="meter-label">
          <span>{{ judgment.meterLabel }}</span>
          <strong>{{ judgment.meterValue }}%</strong>
        </div>
        <div class="meter-track">
          <div class="meter-fill" :style="{ width: `${judgment.meterValue}%` }"></div>
        </div>
        <ul class="share-pills">
          <li>晴れ {{ judgment.shares.sunny }}%</li>
          <li>曇り {{ judgment.shares.cloudy }}%</li>
          <li>雨 {{ judgment.shares.rain }}%</li>
          <li>雪 {{ judgment.shares.snow }}%</li>
        </ul>
      </div>

      <div v-if="phase === 'result'" class="result-detail">
        <div class="result-actions">
          <button type="button" class="primary-btn" @click="copyShare">
            {{ copied ? "コピーしました" : "結果をコピー" }}
          </button>
          <button type="button" class="ghost-btn" @click="emit('close')">もう一度選ぶ</button>
        </div>

        <h3>日ごとの内訳</h3>
        <div class="breakdown-table-wrap">
          <table class="breakdown-table">
            <thead>
              <tr>
                <th>日付</th>
                <th>都市</th>
                <th>昼</th>
                <th>夜</th>
                <th>降水量</th>
                <th>降雪量</th>
                <th>警報</th>
                <th>分類</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="day in judgment.days" :key="`${day.date}-${day.cityId}`">
                <td data-label="日付">{{ formatLongDate(day.date) }}</td>
                <td data-label="都市">{{ day.cityName }}</td>
                <td data-label="昼">{{ day.record.day || "—" }}</td>
                <td data-label="夜">{{ day.record.night || "—" }}</td>
                <td data-label="降水量">{{ formatMeasure(day.record.prec, "mm") }}</td>
                <td data-label="降雪量">{{ formatMeasure(day.record.snow, "cm") }}</td>
                <td data-label="警報">
                  {{ day.record.warnings.length ? day.record.warnings.join("、") : "なし" }}
                </td>
                <td data-label="分類">
                  {{ day.missing ? "欠測" : kindLabel(day.primary ?? "cloudy") }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <details class="score-explain">
          <summary>採点の考え方</summary>
          <p>
            各日は昼の天気概況の先頭語で晴れ・曇り・雨・雪に分け、時々・一時・後の天気は弱い信号として加点します。降水量・降雪量と警報は追加点です。欠測日は合計から外します。
          </p>
          <ul>
            <li v-for="day in judgment.days" :key="`${day.date}-${day.cityId}-reason`">
              <strong>{{ formatLongDate(day.date) }} {{ day.cityName }}:</strong>
              {{ day.reasons.join(" / ") }}
            </li>
          </ul>
        </details>
      </div>
    </div>
  </div>
</template>
