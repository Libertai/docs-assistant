import { source } from "@/lib/source";
import { createPagesRouteHandler } from "@libertai/docs-assistant-fumadocs/server";

export const GET = createPagesRouteHandler(source);
