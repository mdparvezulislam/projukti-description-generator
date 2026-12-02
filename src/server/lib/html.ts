import sanitizeHtml from "sanitize-html";
import { stripHtml } from "./text";

/** Inline style recipes shared by the prompt templates and the HTML normalizer. */
export const STYLE = {
  h2: "font-size: 24px; font-weight: 800; color: #0b0b0f; border-bottom: 3px solid #ea580c; padding-bottom: 8px; margin-bottom: 16px; line-height: 1.35;",
  h3: "font-size: 17px; font-weight: 800; color: #9a3412; background-color: #fff7ed; border-left: 4px solid #c2410c; padding: 8px 12px; margin-top: 24px; margin-bottom: 12px; line-height: 1.45;",
  p: "font-size: 15px; line-height: 1.8; color: #1f2937; margin-bottom: 18px;",
  ul: "font-size: 14px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
  ol: "font-size: 14px; line-height: 1.85; color: #111827; padding-left: 22px; margin-bottom: 20px;",
  li: "margin-bottom: 8px;",
  table:
    "width: 100%; border-collapse: collapse; font-size: 14px; color: #111827; margin-bottom: 20px; border: 1px solid #111111;",
  th: "text-align: left; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; background-color: #0b0b0f; color: #ffffff; padding: 10px 12px; border: 1px solid #111111;",
  td: "padding: 10px 12px; border: 1px solid #111111; color: #111827;",
} as const;

const ALLOWED_TAGS = [
  "h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "b", "em", "i", "br", "span", "div",
  "table", "thead", "tbody", "tr", "th", "td", "blockquote", "small", "hr", "a",
];

const STYLE_VALUE = /^[#a-zA-Z0-9(),.%\s+\-/'"]*$/;

const ALLOWED_STYLES: Record<string, Record<string, RegExp[]>> = {
  "*": {
    "font-size": [STYLE_VALUE],
    "font-weight": [STYLE_VALUE],
    "font-style": [STYLE_VALUE],
    color: [STYLE_VALUE],
    "background-color": [STYLE_VALUE],
    "border-left": [STYLE_VALUE],
    "border-right": [STYLE_VALUE],
    "border-top": [STYLE_VALUE],
    "border-bottom": [STYLE_VALUE],
    border: [STYLE_VALUE],
    "border-radius": [STYLE_VALUE],
    "border-collapse": [STYLE_VALUE],
    padding: [STYLE_VALUE],
    "padding-left": [STYLE_VALUE],
    "padding-right": [STYLE_VALUE],
    "padding-top": [STYLE_VALUE],
    "padding-bottom": [STYLE_VALUE],
    margin: [STYLE_VALUE],
    "margin-bottom": [STYLE_VALUE],
    "margin-top": [STYLE_VALUE],
    "margin-left": [STYLE_VALUE],
    "line-height": [STYLE_VALUE],
    "text-align": [STYLE_VALUE],
    "text-decoration": [STYLE_VALUE],
    "text-transform": [STYLE_VALUE],
    "letter-spacing": [STYLE_VALUE],
    "list-style": [STYLE_VALUE],
    "list-style-type": [STYLE_VALUE],
    display: [STYLE_VALUE],
    width: [STYLE_VALUE],
    "max-width": [STYLE_VALUE],
    "vertical-align": [STYLE_VALUE],
  },
};

export function normalizeDescriptionHtml(input: string): string {
  const sanitized = sanitizeHtml(input || "", {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      "*": ["style"],
      a: ["href", "target", "rel"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedStyles: ALLOWED_STYLES,
    disallowedTagsMode: "discard",
    transformTags: {
      h1: "h2",
      h5: "h4",
      h6: "h4",
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          href: attribs.href || "",
          target: "_blank",
          rel: "noopener noreferrer nofollow",
        },
      }),
    },
    exclusiveFilter: (frame) => frame.tag === "a" && !frame.attribs.href,
  });

  const ensureStyle = (html: string, tag: keyof typeof STYLE): string => {
    const tagRegex = new RegExp(`<${tag}(\\s[^>]*)?>`, "gi");
    return html.replace(tagRegex, (match, attrs: string | undefined) => {
      if (attrs && /\sstyle\s*=/.test(attrs)) return match;
      const extra = attrs || "";
      return `<${tag}${extra} style="${STYLE[tag]}">`;
    });
  };

  let output = sanitized;
  (["h2", "h3", "p", "ul", "ol", "li", "table", "th", "td"] as const).forEach((tag) => {
    output = ensureStyle(output, tag);
  });

  return output.replace(/\s*\n\s*/g, "\n").replace(/>\n</g, ">\n<").trim();
}

export function htmlToPlainText(html: string): string {
  return stripHtml(html);
}

export function containsInlineStyles(html: string): boolean {
  const blockTags = (html.match(/<(h2|h3|p|ul|ol|li|table)\b[^>]*>/gi) || []).length;
  const styledTags = (html.match(/<(h2|h3|p|ul|ol|li|table)\b[^>]*style=["'][^"']+["'][^>]*>/gi) || []).length;
  return blockTags > 0 && styledTags / blockTags >= 0.8;
}

export function countSections(html: string): number {
  return (html.match(/<h[23]\b/gi) || []).length;
}
