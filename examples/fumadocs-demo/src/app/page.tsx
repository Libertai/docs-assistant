import Link from "next/link";

export default function Home() {
  return (
    <main className="docs-main" style={{ padding: 64 }}>
      <h1>Fumadocs demo</h1>
      <p>
        This is the home page. Open{" "}
        <Link href="/docs">/docs</Link> to see the docs section with the
        assistant.
      </p>
    </main>
  );
}
