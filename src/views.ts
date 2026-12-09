// ============================================================
//  agents - 视图渲染
//  每个视图返回一个 HTMLElement，由 main.ts 挂载到主区域
// ============================================================
import { STAGES } from "./md";

export type ViewId = "chat" | "board" | "doc" | "settings";

/** 各视图的初始化/刷新钩子，由 main.ts 在切换时调用 */
export const viewHooks: Record<
  ViewId,
  { onMount: () => void; render: () => string }
> = {
  chat: {
    onMount: () => {},
    render: () => renderChat(),
  },
  board: {
    onMount: () => {},
    render: () => renderBoard(),
  },
  doc: {
    onMount: () => {},
    render: () => renderDoc(),
  },
  settings: {
    onMount: () => {},
    render: () => renderSettings(),
  },
};

export function renderChat(): string {
  // 对话视图占位，实际由 main.ts 内的聊天逻辑驱动
  return `<div class="chat-view">
    <div class="chat-messages" id="chat-messages"></div>
    <div class="chat-input">
      <textarea id="chat-textarea" placeholder="输入消息，与当前 Agent 对话… (Enter 发送, Shift+Enter 换行)" ></textarea>
      <button class="btn primary" id="chat-send">发送</button>
    </div>
  </div>`;
}

export function renderBoard(): string {
  const cols = STAGES.map((s) => `<div class="board-col" data-stage="${s.id}">
    <div class="board-col-header">${s.label}<span class="badge">${s.agent}</span></div>
    <div class="board-col-body"></div>
  </div>`).join("");
  return `<div class="board">${cols}</div>`;
}

export function renderDoc(): string {
  return `<div class="doc-view" id="doc-view">
    <div class="row" style="margin-bottom:16px">
      <select id="doc-stage-select"></select>
      <button class="btn" id="doc-refresh">刷新</button>
    </div>
    <div id="doc-content" class="scroll"></div>
  </div>`;
}

export function renderSettings(): string {
  return `<div class="settings-view">
    <h2 style="margin-bottom:16px">模型与 Provider 设置</h2>
    <div id="settings-providers"></div>
    <div class="card">
      <h3>添加 Provider</h3>
      <div class="field">
        <label>Provider ID（如 openai / custom）</label>
        <input type="text" id="p-id" placeholder="my-provider" />
      </div>
      <div class="field">
        <label>显示名称</label>
        <input type="text" id="p-name" placeholder="My Provider" />
      </div>
      <div class="field">
        <label>Base URL（OpenAI 兼容端点，可选）</label>
        <input type="text" id="p-url" placeholder="https://llm.example.com/v1" />
      </div>
      <div class="field">
        <label>Key 环境变量名（可多个，逗号分隔）</label>
        <input type="text" id="p-env" placeholder="MY_API_KEY" />
      </div>
      <div class="field">
        <label>模型（每行一个：模型ID|显示名）</label>
        <textarea id="p-models" placeholder="gpt-4o|GPT-4o"></textarea>
      </div>
      <button class="btn primary" id="p-add">添加</button>
    </div>
  </div>`;
}
