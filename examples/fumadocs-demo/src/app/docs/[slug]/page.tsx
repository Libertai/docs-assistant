import { source } from "@/lib/source";
import { notFound } from "next/navigation";

interface Params {
  params: Promise<{ slug: string }>;
}

export default async function DocsPage({ params }: Params) {
  const { slug } = await params;
  const page = source.getPage([slug]);
  if (!page) notFound();
  return (
    <main className="docs-main">
      <h1>{page.data.title}</h1>
      <p>{page.data.body}</p>
    </main>
  );
}

export function generateStaticParams() {
  return [{ slug: "terminal" }, { slug: "vault" }];
}
