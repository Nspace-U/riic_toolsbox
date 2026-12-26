<script setup lang="ts">
import {
  CheckSquareOutlined,
  ClearOutlined,
  CopyOutlined,
  DownOutlined,
  SearchOutlined,
  StepForwardOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import { computed, onMounted, ref, shallowRef } from "vue";

import type {
  ReviewCatalog,
  ReviewProgress,
  ReviewStatus,
  ReviewTask,
  ReviewUpdate,
} from "@/types/reviewTodo";

type StatusFilter = ReviewStatus | "all";

const endpoint = `${import.meta.env.BASE_URL}api/review-todo`;
const labels = {
  pending: "待处理",
  done: "已完成",
  skipped: "已跳过",
  all: "全部",
};
const catalog = shallowRef<ReviewCatalog>();
const progress = shallowRef<ReviewProgress>({});
const loading = ref(false);
const saving = ref("");
const error = ref("");
const list = ref<"issues" | "checks">("issues");
const statusFilter = ref<StatusFilter>("pending");
const area = ref("");
const priority = ref("");
const query = ref("");
const expandedId = ref("");

const groups = computed(() => catalog.value?.[list.value] ?? []);
const tasks = computed(() => groups.value.flatMap((group) => group.items));
const areas = computed(() => [
  ...new Set(tasks.value.map((task) => task.area)),
]);
const counts = computed(() => {
  const result = { pending: 0, done: 0, skipped: 0, all: tasks.value.length };
  for (const task of tasks.value) result[statusOf(task)]++;
  return result;
});
const processed = computed(() => counts.value.done + counts.value.skipped);
const visibleGroups = computed(() => {
  const search = query.value.trim().toLowerCase();
  const byId = tasks.value.some((task) => task.id.toLowerCase() === search);
  return groups.value
    .map((group) => ({
      name: group.name,
      items: group.items.filter((task) => {
        if (
          statusFilter.value !== "all" &&
          statusFilter.value !== statusOf(task)
        )
          return false;
        if (priority.value && priority.value !== task.priority) return false;
        if (area.value && area.value !== task.area) return false;
        if (byId) return task.id.toLowerCase() === search;
        return (
          !search ||
          [
            task.id,
            group.name,
            task.area,
            task.title,
            task.verification,
            task.description,
            task.suggestion,
            task.basis ?? "",
            task.sample ?? "",
            ...task.locations,
          ].some((value) => value.toLowerCase().includes(search))
        );
      }),
    }))
    .filter((group) => group.items.length);
});

function statusOf(task: ReviewTask): ReviewStatus {
  return progress.value[task.id] ?? "pending";
}

function resetFilters(status: StatusFilter = "pending") {
  statusFilter.value = status;
  query.value = "";
  area.value = "";
  priority.value = "";
  expandedId.value = "";
}

async function loadTasks(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data: { catalog: ReviewCatalog; progress: ReviewProgress } =
      await response.json();
    catalog.value = data.catalog;
    progress.value = data.progress;
  } catch {
    error.value =
      "无法读取清单。请使用本机的开发或预览服务，并检查 .local/review-todo.json 是否可读。";
  } finally {
    loading.value = false;
  }
}

async function updateStatus(
  task: ReviewTask,
  status: ReviewStatus,
): Promise<void> {
  if (saving.value || loading.value) return;
  saving.value = task.id;
  error.value = "";
  const update: ReviewUpdate = {
    id: task.id,
    status,
    previous: statusOf(task),
  };
  try {
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
    if (!response.ok && response.status !== 409) throw new Error();
    progress.value = await response.json();
    if (response.status === 409) {
      message.warning(`${task.id} 已在其他页面更新，已重新读取进度。`);
      return;
    }
    message.success({
      key: "review-todo-saved",
      content: `${task.id} ${status === "pending" ? "已恢复为待处理" : labels[status]}`,
    });
  } catch {
    error.value = `${task.id} 进度未保存，请检查本机项目目录的写入权限后重试。`;
    message.error(error.value);
  } finally {
    saving.value = "";
  }
}

async function copyTask(task: ReviewTask): Promise<void> {
  const text = [
    `${task.id} · ${task.title}`,
    `检查版本 ${catalog.value?.revision} · ${task.verification}`,
    task.description,
    task.sample,
    task.suggestion,
    task.basis,
    ...task.locations,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    message.success("已复制问题和代码位置");
  } catch {
    message.error("复制失败，请直接选中详情复制。");
  }
}

onMounted(loadTasks);
</script>

<template>
  <div class="page-shell review-todo-page">
    <div class="page-heading">
      <div class="page-heading-icon" aria-hidden="true">
        <CheckSquareOutlined />
      </div>
      <div class="page-heading-copy">
        <a-typography-title :level="2" class="page-title"
          >代码检查清单</a-typography-title
        >
        <span v-if="catalog" class="page-heading-description">
          检查版本 {{ catalog.revision }} · 进度保存在项目文件
          <span class="progress-path">.local/review-todo.json</span>
        </span>
      </div>
      <a-segmented
        v-if="catalog"
        v-model:value="list"
        :options="[
          { label: '检查问题', value: 'issues' },
          { label: '验证跟进', value: 'checks' },
        ]"
        class="list-switch"
        @change="resetFilters()"
      />
    </div>

    <a-alert
      v-if="error"
      :message="error"
      class="load-error"
      show-icon
      type="error"
    >
      <template #action>
        <a-button :loading="loading" size="small" @click="loadTasks"
          >重新读取</a-button
        >
      </template>
    </a-alert>
    <a-spin :spinning="loading">
      <template v-if="catalog">
        <a-card :bordered="false" class="filter-panel">
          <div class="progress-heading">
            <span
              >已处理 <strong>{{ processed }}</strong> / {{ counts.all }}</span
            >
            <span>剩余 {{ counts.pending }} 项</span>
          </div>
          <a-progress
            :percent="(processed * 100) / counts.all"
            :show-info="false"
            :success="{
              percent: (counts.done * 100) / counts.all,
              strokeColor: '#26786b',
            }"
            stroke-color="#9caeb4"
            stroke-linecap="square"
          />
          <div class="filters">
            <a-radio-group v-model:value="statusFilter" class="status-filter">
              <a-radio-button
                v-for="(label, status) in labels"
                :key="status"
                :value="status"
              >
                {{ label }} {{ counts[status] }}
              </a-radio-button>
            </a-radio-group>
            <a-input
              v-model:value="query"
              allow-clear
              aria-label="搜索问题"
              class="task-search"
              placeholder="搜索编号、问题或文件"
            >
              <template #prefix><SearchOutlined /></template>
            </a-input>
            <a-select
              v-model:value="area"
              aria-label="按模块筛选"
              class="area-filter"
            >
              <a-select-option value="">全部模块</a-select-option>
              <a-select-option
                v-for="name in areas"
                :key="name"
                :value="name"
                >{{ name }}</a-select-option
              >
            </a-select>
            <a-select
              v-model:value="priority"
              aria-label="按优先级筛选"
              class="priority-filter"
            >
              <a-select-option value="">全部优先级</a-select-option>
              <a-select-option
                v-for="level in ['高', '中', '低']"
                :key="level"
                :value="level"
                >{{ level }}优先级</a-select-option
              >
            </a-select>
            <a-button
              aria-label="重置筛选"
              title="重置筛选"
              class="reset-filters"
              @click="resetFilters()"
            >
              <template #icon><ClearOutlined /></template>
            </a-button>
          </div>
        </a-card>

        <section
          v-for="group in visibleGroups"
          :key="group.name"
          class="task-group"
        >
          <h3>
            {{ group.name }} <span>{{ group.items.length }}</span>
          </h3>
          <ul class="task-list">
            <li
              v-for="task in group.items"
              :key="task.id"
              :data-task-id="task.id"
              :data-status="statusOf(task)"
            >
              <div class="task-row">
                <a-checkbox
                  :aria-label="`${task.id} ${statusOf(task) === 'done' ? '取消完成' : '标记完成'}`"
                  :checked="statusOf(task) === 'done'"
                  :disabled="Boolean(saving) || loading"
                  :indeterminate="statusOf(task) === 'skipped'"
                  @change="
                    updateStatus(
                      task,
                      statusOf(task) === 'done' ? 'pending' : 'done',
                    )
                  "
                />
                <button
                  :aria-expanded="expandedId === task.id"
                  class="task-summary"
                  type="button"
                  @click="expandedId = expandedId === task.id ? '' : task.id"
                >
                  <span class="task-id">{{ task.id }}</span>
                  <span :data-level="task.priority" class="task-priority">{{
                    task.priority
                  }}</span>
                  <span class="task-area">{{ task.area }}</span>
                  <span class="task-title">{{ task.title }}</span>
                  <span
                    v-if="statusOf(task) !== 'pending'"
                    class="task-status"
                    >{{ labels[statusOf(task)] }}</span
                  >
                  <DownOutlined class="task-arrow" />
                </button>
                <a-button
                  :aria-label="`${task.id} ${statusOf(task) === 'pending' ? '跳过' : '恢复待处理'}`"
                  :disabled="Boolean(saving) || loading"
                  :loading="saving === task.id"
                  class="task-action"
                  type="text"
                  @click="
                    updateStatus(
                      task,
                      statusOf(task) === 'pending' ? 'skipped' : 'pending',
                    )
                  "
                >
                  <template #icon>
                    <StepForwardOutlined v-if="statusOf(task) === 'pending'" />
                    <UndoOutlined v-else />
                  </template>
                  {{ statusOf(task) === "pending" ? "跳过" : "恢复" }}
                </a-button>
              </div>
              <div v-if="expandedId === task.id" class="task-detail">
                <div class="detail-toolbar">
                  <strong>{{ task.verification }}</strong>
                  <a-button size="small" @click="copyTask(task)">
                    <template #icon><CopyOutlined /></template>
                    复制问题
                  </a-button>
                </div>
                <p>{{ task.description }}</p>
                <pre v-if="task.sample">{{ task.sample }}</pre>
                <strong>处理建议</strong>
                <p>{{ task.suggestion }}</p>
                <strong>代码位置 · {{ catalog.revision }}</strong>
                <div class="task-locations">
                  <code v-for="location in task.locations" :key="location">{{
                    location
                  }}</code>
                  <code v-if="task.basis">{{ task.basis }}</code>
                </div>
              </div>
            </li>
          </ul>
        </section>
        <a-empty
          v-if="!visibleGroups.length"
          :description="
            !counts.pending && statusFilter === 'pending'
              ? '本清单已全部处理'
              : '没有符合条件的项目'
          "
          class="empty-list"
        >
          <a-button @click="resetFilters('all')">查看全部</a-button>
        </a-empty>
      </template>
    </a-spin>
  </div>
</template>

<style scoped src="../assets/page-layout.css"></style>
<style scoped src="./styles/review-todo.css"></style>
