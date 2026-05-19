<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import { DocsAssistantHost } from "@libertai/docs-assistant-vitepress";

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #layout-bottom>
      <DocsAssistantHost />
    </template>
  </Layout>
</template>
