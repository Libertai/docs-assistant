<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type {
  AssistantConfig,
  SourceProvider,
} from "@libertai/docs-assistant-core";
import { useChat } from "./useChat.js";
import Markdown from "./Markdown.vue";

const props = defineProps<{
  source: SourceProvider;
  config: AssistantConfig;
}>();

const open = ref(false);
const text = ref("");
const messagesEl = ref<HTMLDivElement | null>(null);

const chat = useChat({ source: props.source, config: props.config });

const position = computed(() => props.config.position ?? "bottom-right");
const themeStyle = computed(() => {
  const t = props.config.theme;
  if (!t) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(t)) {
    if (v == null) continue;
    out[k.startsWith("--") ? k : `--${k}`] = String(v);
  }
  return out;
});
const title = computed(() => props.config.title ?? "Ask the docs");
const placeholder = computed(() => props.config.placeholder ?? "Ask a question...");

watch(
  () => chat.messages.map((m) => m.content).join(""),
  async () => {
    await nextTick();
    const el = messagesEl.value;
    if (el) el.scrollTop = el.scrollHeight;
  },
);

function onSubmit() {
  const t = text.value.trim();
  if (!t) return;
  text.value = "";
  void chat.send(t);
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    onSubmit();
  }
}
</script>

<template>
  <div
    data-testid="lda-root"
    :class="['lda-root', 'lda-' + position]"
    :style="themeStyle as any"
  >
    <button
      v-if="!open"
      type="button"
      class="lda-launcher"
      data-testid="lda-launcher"
      :aria-label="title"
      @click="open = true"
    >
      <svg
        class="lda-launcher-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"
        />
      </svg>
      <span>{{ title }}</span>
    </button>

    <div v-else class="lda-panel" role="dialog" :aria-label="title">
      <header class="lda-header">
        <div class="lda-title">{{ title }}</div>
        <div class="lda-header-actions">
          <button
            v-if="chat.messages.length > 0"
            type="button"
            class="lda-icon-button"
            title="Clear"
            aria-label="Clear conversation"
            @click="chat.clear()"
          >
            ⟲
          </button>
          <button
            type="button"
            class="lda-icon-button"
            title="Close"
            aria-label="Close"
            @click="open = false"
          >
            ✕
          </button>
        </div>
      </header>

      <div ref="messagesEl" class="lda-messages" data-testid="lda-messages">
        <div v-if="chat.messages.length === 0" class="lda-empty">
          <div>
            Hi! I can search and read these docs to answer your questions. What
            would you like to know?
          </div>
          <div
            v-if="chat.suggested.value.length > 0"
            class="lda-suggested"
            data-testid="lda-suggested"
          >
            <button
              v-for="q in chat.suggested.value"
              :key="q"
              type="button"
              class="lda-chip"
              @click="chat.send(q)"
            >
              {{ q }}
            </button>
          </div>
        </div>
        <template v-else>
          <div
            v-for="m in chat.messages"
            :key="m.id"
            :class="[
              'lda-msg',
              m.role === 'user' ? 'lda-msg-user' : 'lda-msg-assistant',
            ]"
            :data-testid="'lda-msg-' + m.role"
          >
            <div
              :class="[
                'lda-bubble',
                m.pending ? 'lda-cursor' : '',
                m.role === 'assistant' ? 'lda-bubble-md' : '',
              ]"
            >
              <template v-if="m.role === 'user'">{{ m.content }}</template>
              <Markdown
                v-else-if="m.content"
                :source="m.content"
              />
              <template v-else-if="m.pending"> </template>
            </div>
            <div
              v-if="m.role === 'assistant' && m.citations && m.citations.length"
              class="lda-citations"
              data-testid="lda-citations"
            >
              <a
                v-for="c in m.citations"
                :key="c.path"
                :href="c.path"
                :title="c.snippet"
                class="lda-citation"
              >📄 {{ c.title }}</a>
            </div>
            <div v-if="m.error" class="lda-error">Error: {{ m.error }}</div>
          </div>
        </template>
      </div>

      <form class="lda-composer" @submit.prevent="onSubmit">
        <textarea
          v-model="text"
          class="lda-input"
          :placeholder="placeholder"
          data-testid="lda-input"
          rows="1"
          @keydown="onKeydown"
        />
        <button
          v-if="chat.isStreaming.value"
          type="button"
          class="lda-send"
          data-testid="lda-cancel"
          @click="chat.cancel()"
        >Stop</button>
        <button
          v-else
          type="submit"
          class="lda-send"
          data-testid="lda-send"
          :disabled="!text.trim()"
        >Send</button>
      </form>
    </div>
  </div>
</template>
