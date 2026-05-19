// Client / browser exports. Do NOT import vite-plugin from here — it depends
// on node:fs and will break the browser bundle.
export {
  createVitepressSource,
  type VitepressSourceOptions,
} from "./source-adapter.js";
export { installDocsAssistant, type InstallOptions } from "./install.js";
export { default as DocsAssistantHost } from "./DocsAssistantHost.vue";
