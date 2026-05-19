<script setup lang="ts">
import { computed, h, type VNode } from "vue";
import {
  parseMarkdown,
  type MdBlock,
  type MdInline,
} from "@libertai/docs-assistant-core";

const props = defineProps<{ source: string }>();
const blocks = computed(() => parseMarkdown(props.source));

function renderInline(nodes: MdInline[]): (VNode | string)[] {
  return nodes.map((n) => {
    switch (n.type) {
      case "text":
        return n.value;
      case "strong":
        return h("strong", {}, renderInline(n.children));
      case "em":
        return h("em", {}, renderInline(n.children));
      case "code":
        return h("code", { class: "lda-md-code" }, n.value);
      case "link":
        return h(
          "a",
          {
            href: n.href,
            target: n.href.startsWith("http") ? "_blank" : undefined,
            rel: n.href.startsWith("http") ? "noopener noreferrer" : undefined,
          },
          renderInline(n.children),
        );
      case "break":
        return h("br");
    }
  });
}

function renderBlock(block: MdBlock): VNode {
  switch (block.type) {
    case "paragraph":
      return h("p", { class: "lda-md-p" }, renderInline(block.children));
    case "heading": {
      const tag = `h${Math.min(block.depth + 2, 6)}`;
      return h(tag, { class: "lda-md-h" }, renderInline(block.children));
    }
    case "codeblock":
      return h(
        "pre",
        { class: "lda-md-pre", "data-lang": block.lang },
        h("code", {}, block.value),
      );
    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      return h(
        tag,
        { class: "lda-md-list" },
        block.items.map((item) => h("li", {}, renderInline(item))),
      );
    }
  }
}
</script>

<template>
  <component :is="renderBlock(b)" v-for="(b, i) in blocks" :key="i" />
</template>
