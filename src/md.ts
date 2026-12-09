// ============================================================
//  agents - 阶段定义与 Markdown 渲染
// ============================================================
import type { StageDef, StageId } from "./types";

export const STAGES: StageDef[] = [
  { id: "requirement", label: "需求分析", agent: "分析师", order: 1 },
  { id: "architecture", label: "架构设计", agent: "架构师", order: 2 },
  { id: "development", label: "研发", agent: "开发工程师", order: 3 },
  { id: "testing", label: "测试", agent: "测试工程师", order: 4 },
  { id: "bugfix", label: "Bug 修复", agent: "修复工程师", order: 5 },
  { id: "iteration", label: "迭代", agent: "迭代工程师", order: 6 },
];

export function stageLabel(id: StageId): string {
  return STAGES.find((s) => s.id === id)?.label ?? id;
}

export function stageAgent(id: StageId): string {
  return STAGES.find((s) => s.id === id)?.agent ?? "";
}

/**
 * 极简 Markdown → HTML 渲染器。
 * 支持：#/##/### 标题、粗体、斜体、行内代码、代码块、列表、表格、引用、段落。
 * 不做完整规范，满足阶段文档展示即可。
 */
export function renderMarkdown(md: string): string {
  if (!md) return "";
  const lines = md.split("\n");
  const html: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inList = false;
  let inQuote = false;
  let inTable = false;
  let tableRows: string[] = [];

  function closeList(): void {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  }
  function closeQuote(): void {
    if (inQuote) {
      html.push("</blockquote>");
      inQuote = false;
    }
  }
  function closeTable(): void {
    if (inTable) {
      html.push(
        "<table><thead><tr>" +
          tableRows[0]
            .split("|")
            .filter((c) => c.trim())
            .map((c) => `<th>${inline(trimCell(c))}</th>`)
            .join("") +
          "</tr></thead><tbody>" +
          tableRows
            .slice(2)
            .map(
              (r) =>
                "<tr>" +
                r
                  .split("|")
                  .filter((c) => c.trim())
                  .map((c) => `<td>${inline(trimCell(c))}</td>`)
                  .join("") +
                "</tr>",
            )
            .join("") +
          "</tbody></table>",
      );
      inTable = false;
      tableRows = [];
    }
  }

  function inline(s: string): string {
    return escapeHtml(s)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function trimCell(c: string): string {
    return c.trim().replace(/^\|/, "").replace(/\|$/, "");
  }

  for (const line of lines) {
    // 代码块
    if (/^\s*```/.test(line)) {
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        inCode = false;
        codeBuf = [];
      } else {
        closeList();
        closeQuote();
        closeTable();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    // 空行
    if (/^\s*$/.test(line)) {
      closeList();
      closeQuote();
      html.push(""); // 段落间距占位
      continue;
    }
    // 表格
    if (/^\|.*\|$/.test(line)) {
      if (!inTable) {
        closeList();
        closeQuote();
        inTable = true;
      }
      tableRows.push(line);
      continue;
    }
    closeTable();
    // 标题
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      closeList();
      closeQuote();
      const level = h[1].length;
      html.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }
    // 列表
    const li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (li) {
      if (!inList) {
        closeQuote();
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${inline(li[1])}</li>`);
      continue;
    }
    // 引用
    const q = /^>\s?(.*)$/.exec(line);
    if (q) {
      closeList();
      if (!inQuote) {
        html.push("<blockquote>");
        inQuote = true;
      }
      html.push(inline(q[1]));
      continue;
    }
    // 普通段落
    closeList();
    closeQuote();
    html.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  closeQuote();
  closeTable();
  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
  }
  return html.join("\n");
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
