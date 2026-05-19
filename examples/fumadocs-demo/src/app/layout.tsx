import type { ReactNode } from "react";
import "@libertai/docs-assistant-react/style.css";
import "./globals.css";

export const metadata = {
  title: "Fumadocs demo — LibertAI assistant",
  description: "Demo docs site for the LibertAI docs assistant plugin",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
