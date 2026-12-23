import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";

const SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), "details", "summary", "picture", "source"],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] || []), "align", "className"],
    img: [...(defaultSchema.attributes?.img || []), "width", "height", "align", "loading"],
    a: [...(defaultSchema.attributes?.a || []), "target", "rel"],
  },
};

function resolveRelativePath(baseDir: string, relative: string): string {
  const stack = baseDir ? baseDir.split("/").filter(Boolean) : [];
  for (const seg of relative.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") stack.pop();
    else stack.push(seg);
  }
  return stack.join("/");
}

export function MarkdownRenderer({
  content,
  repoName,
  refName = "main",
  baseDir = "",
}: {
  content: string;
  repoName?: string;
  refName?: string;
  baseDir?: string;
}) {
  function rewriteUrl(url: string, isImage: boolean): string {
    if (!url || !repoName) return url;
    if (/^(https?:|mailto:|data:|#)/i.test(url)) return url;

    const cleaned = url.replace(/^\//, "");
    const resolved = url.startsWith("/") ? cleaned : resolveRelativePath(baseDir, cleaned);
    const encoded = resolved.split("/").map(encodeURIComponent).join("/");

    if (isImage) {
      return `/api/repos/${encodeURIComponent(repoName)}/raw/${encodeURIComponent(refName)}/${encoded}`;
    }
    return `/${encodeURIComponent(repoName)}/blob/${encodeURIComponent(refName)}/${encoded}`;
  }

  const allowRawHtml = content.length <= 35_000;

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={allowRawHtml ? [rehypeRaw, [rehypeSanitize, SANITIZE_SCHEMA]] : [[rehypeSanitize, SANITIZE_SCHEMA]]}
        components={{
          img({ src, alt, ...rest }) {
            const finalSrc = typeof src === "string" ? rewriteUrl(src, true) : undefined;
            return <img src={finalSrc} alt={alt || ""} loading="lazy" {...rest} />;
          },
          a({ href, children, ...rest }) {
            const finalHref = typeof href === "string" ? rewriteUrl(href, false) : undefined;
            const external = finalHref && /^https?:\/\//i.test(finalHref);
            return (
              <a
                href={finalHref}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer noopener" : undefined}
                {...rest}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
