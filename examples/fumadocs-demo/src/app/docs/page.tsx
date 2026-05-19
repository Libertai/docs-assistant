import { source } from "@/lib/source";
import { notFound } from "next/navigation";

export default function DocsIndex() {
  const page = source.getPage(undefined);
  if (!page) notFound();
  return (
    <main className="docs-main">
      <h1>{page.data.title}</h1>
      <p>{page.data.body}</p>
    </main>
  );
}
