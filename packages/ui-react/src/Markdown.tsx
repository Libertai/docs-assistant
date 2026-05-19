import { Fragment, type ReactNode } from "react";
import {
  parseMarkdown,
  type MdBlock,
  type MdInline,
} from "@libertai/docs-assistant-core";

export interface MarkdownProps {
  source: string;
}

export function Markdown({ source }: MarkdownProps) {
  const blocks = parseMarkdown(source);
  return (
    <>
      {blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </>
  );
}

function Block({ block }: { block: MdBlock }): ReactNode {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="lda-md-p">
          <Inlines nodes={block.children} />
        </p>
      );
    case "heading": {
      const H = (`h${Math.min(block.depth + 2, 6)}` as unknown) as
        | "h3"
        | "h4"
        | "h5"
        | "h6";
      return (
        <H className="lda-md-h">
          <Inlines nodes={block.children} />
        </H>
      );
    }
    case "codeblock":
      return (
        <pre className="lda-md-pre" data-lang={block.lang}>
          <code>{block.value}</code>
        </pre>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className="lda-md-list">
          {block.items.map((item, i) => (
            <li key={i}>
              <Inlines nodes={item} />
            </li>
          ))}
        </Tag>
      );
    }
  }
}

function Inlines({ nodes }: { nodes: MdInline[] }): ReactNode {
  return (
    <>
      {nodes.map((n, i) => (
        <Fragment key={i}>
          <InlineNode node={n} />
        </Fragment>
      ))}
    </>
  );
}

function InlineNode({ node }: { node: MdInline }): ReactNode {
  switch (node.type) {
    case "text":
      return node.value;
    case "strong":
      return (
        <strong>
          <Inlines nodes={node.children} />
        </strong>
      );
    case "em":
      return (
        <em>
          <Inlines nodes={node.children} />
        </em>
      );
    case "code":
      return <code className="lda-md-code">{node.value}</code>;
    case "link":
      return (
        <a
          href={node.href}
          target={node.href.startsWith("http") ? "_blank" : undefined}
          rel={node.href.startsWith("http") ? "noopener noreferrer" : undefined}
        >
          <Inlines nodes={node.children} />
        </a>
      );
    case "break":
      return <br />;
  }
}
