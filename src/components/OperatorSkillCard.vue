<script setup lang="ts">
import { DownOutlined, UpOutlined } from "@ant-design/icons-vue";
import { computed } from "vue";

import OperatorAvatarDisplay from "@/components/OperatorAvatarDisplay.vue";
import RichTextDescription from "@/components/RichTextDescription.vue";
import SearchHighlight from "@/components/SearchHighlight.vue";
import type {
  Operator,
  OperatorSkill,
  RichTextStyles,
  SkillTerm,
  SkillTermReference,
} from "@/types/baseData";
import { getOperatorTerms } from "@/utils/operatorSkill";

interface TermGroup {
  label: string;
  terms: SkillTermReference[];
}

const props = withDefaults(
  defineProps<{
    operator: Operator;
    terms: Record<string, SkillTerm>;
    skills?: OperatorSkill[];
    visibleSkills?: OperatorSkill[];
    operatorTerms?: SkillTermReference[];
    richTextStyles: RichTextStyles;
    expanded?: boolean;
    showExpandButton?: boolean;
    showTerms?: boolean;
    showTermDefinitions?: boolean;
    showSkillTermDefinitions?: boolean;
    showReplacedLabel?: boolean;
    searchText?: string;
  }>(),
  {
    skills: undefined,
    visibleSkills: undefined,
    operatorTerms: undefined,
    expanded: false,
    showExpandButton: false,
    showTerms: true,
    showTermDefinitions: true,
    showSkillTermDefinitions: false,
    showReplacedLabel: false,
    searchText: "",
  },
);

const emit = defineEmits<{
  "toggle-expanded": [];
}>();

function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function imageUrl(directory: string, fileName: string): string {
  const encodedFileName = encodeURIComponent(fileName)
    .replace(/%2B/g, "+")
    .replace(/%26/g, "&");
  return assetUrl(`${directory}/${encodedFileName}`);
}

function isReplaced(skill: OperatorSkill): boolean {
  return skill.replacement.includes("被「");
}

function unlockLabel(condition: string): string {
  return !condition || condition === "精英0" ? "—" : condition;
}

function skillKey(skill: OperatorSkill): string {
  return `${skill.slot}-${skill.name}-${skill.unlockCondition}`;
}

function termDefinition(term: SkillTermReference): string {
  return props.terms[term.key]?.definition ?? "";
}

const allSkills = computed(() => props.skills ?? props.operator.skills);
const visibleSkillKeys = computed(
  () => new Set((props.visibleSkills ?? allSkills.value).map(skillKey)),
);
const termsForOperator = computed<SkillTermReference[]>(() => {
  if (props.operatorTerms) {
    return props.operatorTerms;
  }

  return getOperatorTerms(props.operator);
});

function isSkillVisible(skill: OperatorSkill): boolean {
  return props.expanded || visibleSkillKeys.value.has(skillKey(skill));
}

const displayedSkills = computed(() => allSkills.value.filter(isSkillVisible));

const termGroups = computed<TermGroup[]>(() => {
  const groups: TermGroup[] = [];
  const seenKeys = new Set<string>();
  const seenNames = new Set<string>();
  function addGroup(
    label: string,
    references: SkillTermReference[],
    includeWithoutDefinition: boolean,
  ) {
    const terms = references.filter((term) => {
      if (
        seenKeys.has(term.key) ||
        seenNames.has(term.name) ||
        (!includeWithoutDefinition && !termDefinition(term))
      ) {
        return false;
      }
      seenKeys.add(term.key);
      seenNames.add(term.name);
      return true;
    });
    if (terms.length) {
      groups.push({ label, terms });
    }
  }

  if (props.showTerms || props.showTermDefinitions) {
    addGroup(
      props.showTerms ? "所属术语" : "术语注释",
      termsForOperator.value,
      props.showTerms,
    );
  }
  if (props.showTermDefinitions && props.showSkillTermDefinitions) {
    addGroup(
      "技能术语",
      displayedSkills.value.flatMap((skill) => skill.termReferences),
      false,
    );
  }
  return groups;
});
</script>

<template>
  <a-card :bordered="false" class="operator-card">
    <OperatorAvatarDisplay
      :elite-level="0"
      :highlight-query="searchText"
      :operator="operator"
      :show-elite-level="false"
      :size="112"
      class="operator-avatar-column"
      plain
      proportional-layout
      show-branch
      show-name
    />

    <div class="operator-skills-list">
      <article
        v-for="skill in displayedSkills"
        :key="skillKey(skill)"
        :class="{ 'operator-skill-row--replaced': isReplaced(skill) }"
        class="operator-skill-row"
      >
        <span class="operator-skill-unlock">
          <SearchHighlight
            :query="searchText"
            :text="unlockLabel(skill.unlockCondition)"
          />
        </span>
        <div class="skill-icon">
          <img
            v-if="skill.iconFile"
            :alt="`${skill.name}图标`"
            :src="imageUrl('assets/raw/build_skill_icon', skill.iconFile)"
            decoding="async"
          />
          <span v-else>{{ skill.name.slice(0, 1) || "?" }}</span>
        </div>
        <h4>
          <span>
            <SearchHighlight
              :query="searchText"
              :text="skill.name || '未命名技能'"
            />
          </span>
          <a-tag
            v-if="showReplacedLabel && isReplaced(skill)"
            class="operator-skill-replaced-tag"
            >被替换</a-tag
          >
        </h4>
        <RichTextDescription
          v-if="skill.description"
          :highlight-query="searchText"
          :rich-text-styles="richTextStyles"
          :terms="terms"
          :text="skill.description"
        />
      </article>
      <a-button
        v-if="
          showExpandButton &&
          (allSkills.length > (visibleSkills?.length ?? allSkills.length) ||
            expanded)
        "
        class="operator-hidden-skills-button"
        size="small"
        type="text"
        @click="emit('toggle-expanded')"
      >
        <template #icon>
          <UpOutlined v-if="expanded" />
          <DownOutlined v-else />
        </template>
        {{ expanded ? "折叠隐藏技能" : "展开隐藏技能" }}
      </a-button>
    </div>

    <div v-if="termGroups.length" class="operator-term-definitions">
      <div
        v-for="group in termGroups"
        :key="group.label"
        class="operator-term-group"
      >
        <span class="operator-term-label">{{ group.label }}</span>
        <div class="operator-term-list">
          <div
            v-for="term in group.terms"
            :key="term.key"
            class="operator-term-definition"
          >
            <a-tooltip
              :align="{ offset: [0, 0] }"
              overlay-class-name="term-tooltip"
              placement="topLeft"
            >
              <template #title>
                <div class="term-tooltip-title">术语：{{ term.name }}</div>
                <div
                  v-if="termDefinition(term)"
                  class="term-tooltip-definition"
                >
                  <RichTextDescription
                    :rich-text-styles="richTextStyles"
                    :term-definition-depth="1"
                    :terms="terms"
                    :text="termDefinition(term)"
                  />
                </div>
              </template>
              <span class="term-text"
                ><SearchHighlight :query="searchText" :text="term.name"
              /></span>
            </a-tooltip>
            <RichTextDescription
              v-if="showTermDefinitions && termDefinition(term)"
              :rich-text-styles="richTextStyles"
              :term-definition-depth="1"
              :terms="terms"
              :text="termDefinition(term)"
            />
          </div>
        </div>
      </div>
    </div>
  </a-card>
</template>

<style scoped src="./styles/operator-skill-card.css"></style>
<style scoped src="../assets/term-content.css"></style>
