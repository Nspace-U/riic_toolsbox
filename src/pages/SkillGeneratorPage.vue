<script setup lang="ts">
import {
  CopyOutlined,
  DownloadOutlined,
  BookOutlined,
  ReloadOutlined,
} from "@ant-design/icons-vue";
import { toSvg } from "html-to-image";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

import OperatorSkillCard from "@/components/OperatorSkillCard.vue";
import { useBaseData } from "@/composables/useBaseData";
import type { Operator, OperatorSkill } from "@/types/baseData";

const { operators, richTextStyles, terms, loading, ready, reload } =
  useBaseData();
const operatorNames = ref("");
const displayMode = ref<"combined" | "layered">("layered");
const showOperatorId = ref(false);
const showTerms = ref(true);
const showTermDefinitions = ref(true);
const showSkillTermDefinitions = ref(true);
const showReplaced = ref(true);
const generating = ref(false);
const generationError = ref("");
const generatedImageUrl = ref("");
const individualImageUrls = ref<string[]>([]);
const copying = ref(false);
const copyError = ref("");
const copySuccess = ref(false);
const skillCardSource = ref<HTMLDivElement>();

const enteredNames = computed(() =>
  operatorNames.value
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean),
);
const matchedEntries = computed(() => {
  const byName = new Map(
    operators.value.map((operator) => [operator.name, operator]),
  );
  return enteredNames.value.map((name) => ({
    name,
    operator: byName.get(name),
  }));
});
const selectedOperators = computed<Operator[]>(() =>
  matchedEntries.value.flatMap(({ operator }) => (operator ? [operator] : [])),
);
const unmatchedNames = computed(() =>
  matchedEntries.value
    .filter(({ operator }) => !operator)
    .map(({ name }) => name),
);

function visibleSkills(operator: Operator): OperatorSkill[] {
  return operator.skills.filter(
    (skill) => showReplaced.value || !skill.replacement.includes("被「"),
  );
}

function handleReload() {
  void reload();
}

function clearGeneratedImages() {
  generatedImageUrl.value = "";
  individualImageUrls.value = [];
}

async function waitForSourceImages(source: HTMLDivElement): Promise<void> {
  await Promise.all(
    [...source.querySelectorAll("img")].map((image) => {
      if (image.complete) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });
    }),
  );
}

async function renderImages(source: HTMLDivElement): Promise<{
  combined: string;
  individual: string[];
}> {
  const svgUrl = await toSvg(source, {
    cacheBust: true,
    skipFonts: true,
    style: { inset: "auto", position: "static", width: "1160px" },
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("技能图片渲染失败"));
    element.src = svgUrl;
  });
  const pixelRatio = 2;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth * pixelRatio;
  canvas.height = image.naturalHeight * pixelRatio;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("当前浏览器不支持图片画布");
  }
  context.fillStyle = "#f4f6f7";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const combined = canvas.toDataURL("image/png");
  if (combined === "data:,") {
    throw new Error("图片尺寸过大，请减少干员数量");
  }

  const sourceRect = source.getBoundingClientRect();
  const scale = canvas.width / sourceRect.width;
  const individual = [...source.children].map((child) => {
    const rect = child.getBoundingClientRect();
    const top = Math.round((rect.top - sourceRect.top) * scale);
    const height = Math.round(rect.height * scale);
    const cardCanvas = document.createElement("canvas");
    cardCanvas.width = canvas.width;
    cardCanvas.height = height;
    const cardContext = cardCanvas.getContext("2d");
    if (!cardContext) {
      throw new Error("当前浏览器不支持图片画布");
    }
    cardContext.drawImage(
      canvas,
      0,
      top,
      canvas.width,
      height,
      0,
      0,
      canvas.width,
      height,
    );
    return cardCanvas.toDataURL("image/png");
  });
  return { combined, individual };
}

let generationRequestId = 0;
let generationTimer: ReturnType<typeof setTimeout> | undefined;

async function generateImage(requestId: number): Promise<void> {
  try {
    await nextTick();
    const source = skillCardSource.value;
    if (!source) {
      return;
    }
    await waitForSourceImages(source);
    const images = await renderImages(source);
    if (requestId !== generationRequestId) {
      return;
    }
    generatedImageUrl.value = images.combined;
    individualImageUrls.value = images.individual;
  } catch (error: unknown) {
    if (requestId === generationRequestId) {
      generationError.value =
        error instanceof Error ? error.message : "技能图片生成失败";
    }
  } finally {
    if (requestId === generationRequestId) {
      generating.value = false;
    }
  }
}

function downloadImage(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-基建技能.png`;
  link.click();
}

function handleDownload() {
  if (generatedImageUrl.value) {
    downloadImage(
      generatedImageUrl.value,
      selectedOperators.value.length === 1
        ? (selectedOperators.value[0]?.name ?? "干员")
        : "干员",
    );
  }
}

function handleBatchDownload() {
  selectedOperators.value.forEach((operator, index) => {
    const url = individualImageUrls.value[index];
    if (url) {
      downloadImage(url, operator.name);
    }
  });
}

async function handleCopyImage(): Promise<void> {
  if (!generatedImageUrl.value || copying.value) {
    return;
  }
  copying.value = true;
  copyError.value = "";
  copySuccess.value = false;
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      throw new Error("当前浏览器不支持复制图片，请使用下载 PNG");
    }
    const response = await fetch(generatedImageUrl.value);
    const imageBlob = await response.blob();
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": imageBlob }),
    ]);
    copySuccess.value = true;
  } catch (error: unknown) {
    copyError.value =
      error instanceof Error ? error.message : "图片复制失败，请使用下载 PNG";
  } finally {
    copying.value = false;
  }
}

let initialized = false;
watch(
  operators,
  (value) => {
    if (!initialized && value.length) {
      operatorNames.value = value
        .slice(0, 3)
        .map((operator) => operator.name)
        .join("\n");
      initialized = true;
    }
  },
  { immediate: true },
);
watch(
  [
    operators,
    terms,
    operatorNames,
    showOperatorId,
    showTerms,
    showTermDefinitions,
    showSkillTermDefinitions,
    showReplaced,
  ],
  () => {
    const requestId = ++generationRequestId;
    clearTimeout(generationTimer);
    clearGeneratedImages();
    generationError.value = "";
    copyError.value = "";
    copySuccess.value = false;
    generating.value = selectedOperators.value.length > 0;
    if (generating.value) {
      generationTimer = setTimeout(() => void generateImage(requestId), 250);
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  generationRequestId += 1;
  clearTimeout(generationTimer);
  clearGeneratedImages();
});
</script>

<template>
  <div class="page-shell skill-generator-page">
    <div class="page-heading">
      <div class="page-heading-icon" aria-hidden="true"><BookOutlined /></div>
      <div class="page-heading-copy">
        <a-typography-title :level="2" class="page-title"
          >技能生成器</a-typography-title
        >
        <span class="page-heading-description"
          >输入干员名称并选择显示信息，生成基建技能图片</span
        >
      </div>
    </div>

    <a-spin :spinning="loading" tip="读取干员数据中...">
      <div class="skill-generator-layout">
        <a-card :bordered="false" class="skill-generator-panel">
          <template #title>生成设置</template>
          <template #extra>
            <a-button :loading="loading" type="text" @click="handleReload">
              <template #icon><ReloadOutlined /></template>重新读取
            </a-button>
          </template>
          <a-form layout="vertical">
            <div class="skill-generator-settings">
              <div>
                <a-form-item
                  extra="每行输入一名干员的完整名称"
                  label="干员名称"
                >
                  <a-textarea
                    v-model:value="operatorNames"
                    :auto-size="{ minRows: 1 }"
                    placeholder="每行输入一名干员"
                  />
                </a-form-item>
                <a-alert
                  v-if="ready && unmatchedNames.length"
                  :message="`无法识别的干员：${unmatchedNames.join('、')}`"
                  class="skill-generator-warning"
                  show-icon
                  type="warning"
                />
              </div>
              <a-form-item label="技能信息">
                <div class="skill-generator-checkboxes">
                  <a-checkbox v-model:checked="showOperatorId"
                    >显示干员 ID</a-checkbox
                  >
                  <a-checkbox v-model:checked="showTerms"
                    >显示所属术语</a-checkbox
                  >
                  <a-checkbox v-model:checked="showTermDefinitions"
                    >显示术语描述</a-checkbox
                  >
                  <a-checkbox v-model:checked="showSkillTermDefinitions"
                    >显示技能内术语描述</a-checkbox
                  >
                  <a-checkbox v-model:checked="showReplaced"
                    >显示被替换技能</a-checkbox
                  >
                </div>
              </a-form-item>
            </div>
            <a-form-item class="skill-display-mode" label="图片显示方式">
              <a-radio-group
                v-model:value="displayMode"
                button-style="solid"
                option-type="button"
              >
                <a-radio-button value="layered">分层</a-radio-button>
                <a-radio-button value="combined">整合</a-radio-button>
              </a-radio-group>
            </a-form-item>
            <div class="skill-preview-actions">
              <a-button
                :disabled="!generatedImageUrl"
                :loading="copying"
                @click="handleCopyImage"
              >
                <template #icon><CopyOutlined /></template
                >{{ copySuccess ? "已复制" : "复制图片" }}
              </a-button>
              <a-button :disabled="!generatedImageUrl" @click="handleDownload">
                <template #icon><DownloadOutlined /></template>下载 PNG
              </a-button>
              <a-button
                :disabled="!generatedImageUrl"
                type="primary"
                @click="handleBatchDownload"
              >
                <template #icon><DownloadOutlined /></template>批量下载
              </a-button>
            </div>
            <a-alert
              v-if="copyError || generationError"
              :message="copyError || generationError"
              class="skill-generator-warning"
              show-icon
              type="error"
            />
          </a-form>
        </a-card>

        <div class="skill-preview-stage">
          <div
            v-if="displayMode === 'layered' && selectedOperators.length"
            class="skill-card-list"
          >
            <div v-for="(operator, index) in selectedOperators" :key="index">
              <OperatorSkillCard
                :operator="operator"
                :show-operator-id="showOperatorId"
                :show-skill-term-definitions="showSkillTermDefinitions"
                :show-term-definitions="showTermDefinitions"
                :show-terms="showTerms"
                :rich-text-styles="richTextStyles"
                :skills="visibleSkills(operator)"
                :terms="terms"
              />
            </div>
          </div>
          <img
            v-else-if="generatedImageUrl && displayMode === 'combined'"
            alt="干员基建技能图片"
            class="skill-generated-image"
            :src="generatedImageUrl"
          />
          <div v-else class="skill-preview-empty">
            {{
              generating
                ? "正在生成技能图片"
                : ready
                  ? "输入干员名称以生成技能图片"
                  : "正在准备干员数据"
            }}
          </div>
        </div>
      </div>
    </a-spin>
    <div
      v-if="selectedOperators.length"
      ref="skillCardSource"
      aria-hidden="true"
      class="skill-generator-render-source skill-card-list"
    >
      <div v-for="(operator, index) in selectedOperators" :key="index">
        <OperatorSkillCard
          :operator="operator"
          :show-operator-id="showOperatorId"
          :show-skill-term-definitions="showSkillTermDefinitions"
          :show-term-definitions="showTermDefinitions"
          :show-terms="showTerms"
          :rich-text-styles="richTextStyles"
          :skills="visibleSkills(operator)"
          :terms="terms"
        />
      </div>
    </div>
  </div>
</template>

<style scoped src="../assets/page-layout.css"></style>
<style scoped src="../assets/generator-panels.css"></style>
<style scoped src="./styles/skill-generator.css"></style>
