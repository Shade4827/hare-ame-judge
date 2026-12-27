<script setup lang="ts">
import type { DatasetMeta } from "../lib/types";

defineProps<{
  meta: DatasetMeta;
}>();
</script>

<template>
  <footer class="site-footer">
    <p class="footer-title">データ出典</p>
    <p>天気: {{ meta.weatherSource }}</p>
    <p>警報: {{ meta.warningSource }}</p>
    <p>天気の収録範囲: {{ meta.weatherCoverage }}</p>
    <p>警報の収録範囲: {{ meta.warningCoverage }}</p>
    <p class="footer-note">
      上の収録範囲はデータセットの記載どおりです。実際に選べる日は、その都市で昼の天気概況が残っている日だけです。東京も札幌も、選べる天気は
      2026-12-24 までです。札幌の 2026-12-25 と 2026-12-26
      は警報だけがあり、昼の天気概況が空欄のため選べません。昼が「×」の欠測日も選べません。降水量・降雪量の「--」はなし、「」（空欄）は未記録です。元データの表記はそのまま表示します。
    </p>
  </footer>
</template>
