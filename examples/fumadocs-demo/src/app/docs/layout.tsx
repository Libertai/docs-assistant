import Link from "next/link";
import type { ReactNode } from "react";
import { pages } from "@/lib/source";
import { Assistant } from "./assistant-client";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="docs-shell">
      <aside className="docs-sidebar">
        <h1>Docs</h1>
        <ul>
          {pages.map((p) => (
            <li key={p.url}>
              <Link href={p.url}>{p.data.title}</Link>
            </li>
          ))}
        </ul>
      </aside>
      {children}
      <Assistant />
    </div>
  );
}
