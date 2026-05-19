<script setup lang="ts">
import { inject } from "vue";
import type {
  AssistantConfig,
  SourceProvider,
} from "@libertai/docs-assistant-core";
import { DocsAssistant } from "@libertai/docs-assistant-vue";

const source = inject<SourceProvider>("__lda_source")!;
const config = inject<AssistantConfig>("__lda_config")!;
</script>

<template>
  <DocsAssistant v-if="source && config" :source="source" :config="config" />
</template>
