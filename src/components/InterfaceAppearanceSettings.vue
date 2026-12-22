<script setup lang="ts">
import { ReloadOutlined } from "@ant-design/icons-vue";

import {
  MAX_RADIUS_PERCENT,
  useInterfaceRadius,
} from "@/composables/useInterfaceRadius";

const { radiusPercent, setRadiusPercent, resetRadiusPercent } =
  useInterfaceRadius();

function formatRadiusPercent(value?: number): string {
  return `${value ?? radiusPercent.value}%`;
}
</script>

<template>
  <a-card :bordered="false" class="settings-panel" title="界面外观">
    <div class="settings-radius-row">
      <span id="settings-radius-label">圆角大小</span>
      <a-slider
        :max="MAX_RADIUS_PERCENT"
        :min="0"
        :step="1"
        :tip-formatter="formatRadiusPercent"
        :value="radiusPercent"
        aria-labelled-by-for-handle="settings-radius-label"
        @update:value="setRadiusPercent"
      />
      <output>{{ radiusPercent }}%</output>
      <a-button
        aria-label="恢复默认圆角大小"
        size="small"
        title="恢复默认"
        @click="resetRadiusPercent"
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
