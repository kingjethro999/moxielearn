"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import sql from "highlight.js/lib/languages/sql";
import json from "highlight.js/lib/languages/json";
for (const [name, language] of Object.entries({
  python,
  javascript,
  typescript,
  sql,
  json,
}))
  hljs.registerLanguage(name, language);
export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          code({ className, children: code, ...props }) {
            const language = className?.match(/language-([\w-]+)/)?.[1];
            if (language && hljs.getLanguage(language))
              return (
                <code
                  className={className}
                  dangerouslySetInnerHTML={{
                    __html: hljs.highlight(String(code), { language }).value,
                  }}
                />
              );
            return (
              <code className={className} title={props.title}>
                {code}
              </code>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
