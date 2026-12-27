<script setup lang="ts">
import { computed } from "vue";
import { CITY_IDS } from "../lib/types";
import type { Dataset } from "../lib/types";
import { lastSelectableDate } from "../lib/weather";

const props = defineProps<{
  dataset: Dataset;
}>();

const cityNotes = computed(() =>
  CITY_IDS.map((id) => {
    const city = props.dataset.cities[id];
    const selectable = lastSelectableDate(city.days);
    const cutoff = props.dataset.meta.cityCutoffs[id];
    return `${city.name}は ${cutoff} まで収録、選べる最終日は ${selectable ?? "なし"}`;
  }),
);
</script>

<template>
  <footer class="site-footer">
    <p class="footer-title">データ出典</p>
    <p>天気: {{ dataset.meta.weatherSource }}</p>
    <p>警報: {{ dataset.meta.warningSource }}</p>
    <p>天気の収録範囲: {{ dataset.meta.weatherCoverage }}</p>
    <p>警報の収録範囲: {{ dataset.meta.warningCoverage }}</p>
    <p>データ打ち切り日: {{ dataset.meta.dataCutoff }}</p>
    <p class="footer-note">
      日付は週末に限らず、2026年のどの日でも選べます。日付ごとに都市を選べます。実際に選べる日は、その都市で昼の天気概況が残っている日だけです。
      {{
        cityNotes.join("。")
      }}。昼が「×」の欠測日も選べません。降水量・降雪量の「--」はなし、「」（空欄）は未記録です。元データの表記はそのまま表示します。
    </p>
  </footer>
</template>
