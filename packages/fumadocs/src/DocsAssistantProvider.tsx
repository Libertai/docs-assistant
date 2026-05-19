"use client";

import { useMemo } from "react";
import type { AssistantConfig } from "@libertai/docs-assistant-core";
import { DocsAssistant } from "@libertai/docs-assistant-react";
import {
  createFumadocsSource,
  type FumadocsClientSourceOptions,
} from "./source-adapter.js";

export interface DocsAssistantProviderProps {
  config: AssistantConfig;
  source?: FumadocsClientSourceOptions;
  /**
   * Hook into Next.js's `usePathname` to inject current-page context.
   * Pass `usePathname` from "next/navigation".
   */
  usePathname?: () => string;
}

export function DocsAssistantProvider({
  config,
  source: sourceOpts,
  usePathname,
}: DocsAssistantProviderProps) {
  const currentPath = usePathname ? usePathname() : null;
  const source = useMemo(
    () =>
      createFumadocsSource({
        ...sourceOpts,
        getCurrentPath: () => currentPath,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentPath, sourceOpts?.manifestURL, sourceOpts?.searchURL],
  );
  return <DocsAssistant source={source} config={config} />;
}
