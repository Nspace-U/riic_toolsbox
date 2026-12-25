<script setup lang="ts">
import { ReloadOutlined } from "@ant-design/icons-vue";
import { ref } from "vue";

import {
  MAX_RADIUS_PERCENT,
  useInterfaceRadius,
} from "@/composables/useInterfaceRadius";

const { radiusPercent, setRadiusPercent, resetRadiusPercent } =
  useInterfaceRadius();
const previewPercent = ref(radiusPercent.value);

function formatRadiusPercent(value?: number): string {
  return `${value ?? previewPercent.value}%`;
}

function applyRadius() {
  if (previewPercent.value !== radiusPercent.value) {
    setRadiusPercent(previewPercent.value);
  }
}

function resetRadius() {
  resetRadiusPercent();
  previewPercent.value = radiusPercent.value;
}
</script>

<template>
  <a-card
    :bordered="false"
    class="settings-panel"
    :style="{ '--ui-radius-scale': previewPercent / 100 }"
    title="界面外观"
  >
    <div class="settings-radius-row">
      <span id="settings-radius-label">圆角大小</span>
      <a-slider
        v-model:value="previewPercent"
        :max="MAX_RADIUS_PERCENT"
        :min="0"
        :step="1"
        :tip-formatter="formatRadiusPercent"
        aria-labelled-by-for-handle="settings-radius-label"
        @after-change="applyRadius"
      />
      <output>{{ previewPercent }}%</output>
      <a-button
        aria-label="恢复默认圆角大小"
        size="small"
        title="恢复默认"
        @click="resetRadius"
      >
        <template #icon><ReloadOutlined /></template>
      </a-button>
    </div>
    <p class="settings-panel-hint">
      默认 0% 为直角，100% 为原有圆角。参与图片导出的内容保持原样。
    </p>
  </a-card>
</template>

<style scoped>
.settings-radius-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 5ch auto;
  align-items: center;
  gap: 12px;
}

.settings-radius-row output {
  color: #176b68;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  text-align: end;
}
</style>
