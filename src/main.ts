// ============================================================
//  agents - 前端入口
//  负责：应用外壳渲染、视图切换、各视图交互绑定
// ============================================================
import { call } from "./ipc";
import { COMMANDS, type StageId, type ProviderConfig } from "./types";
import { getState, setState, addMessage, subscribe, setToast, type ViewId } from "./state";
import { viewHooks } from "./views";
import { STAGES, renderMarkdown } from "./md";

// ---- 主壳渲染 ----
function renderShell(): void {
  const app = document.getElementById("app")!;
  app.innerHTML = `
    <div class="app-shell">
      <div class="sidebar">
        <div class="brand"><span class="logo"></span> Agents</div>
        <button class="nav-item" data-view="chat"><span class="icon">💬</span> 对话</button>
        <button class="nav-item" data-view="board"><span class="icon">📋</span> 任务看板</button>
        <button class="nav-item" data-view="doc"><span class="icon">📄</span> 阶段文档</button>
        <div class="nav-sep"></div>
        <button class="nav-item" data-view="settings"><span class="icon">⚙️</span> 模型设置</button>
        <div class="spacer"></div>
        <div class="muted" style="padding:8px 10px;font-size:11px" id="conn-status">未连接后端</div>
      </div>
      <div class="topbar">
        <span class="title" id="top-title">对话</span>
        <span class="badge" id="model-badge">未选模型</span>
      </div>
      <div class="main" id="main"></div>
    </div>
    <div id="toast"></div>
  `;

  // 导航
  document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.view as ViewId;
      setState({ view: v });
    });
  });

  // 顶栏
  const topTitle = document.getElementById("top-title")!;
  const modelBadge = document.getElementById("model-badge")!;
  const connStatus = document.getElementById("conn-status")!;
  connStatus.textContent = "__TAURI_INTERNALS__" in window ? "后端已连接" : "未连接后端（浏览器模式）";
  modelBadge.textContent = currentModelLabel();

  window._setTopTitle = (t: string) => { topTitle.textContent = t; };
}

function currentModelLabel(): string {
  const s = getState();
  const p = s.providers.find((p) => p.models.some((m) => m.enabled));
  if (p) {
    const m = p.models.find((m) => m.enabled);
    return `${p.name} / ${m?.name ?? m?.id}`;
  }
  return "未选模型";
}

// ---- 视图切换 ----
function switchView(view: ViewId): void {
  document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  const titleMap: Record<ViewId, string> = {
    chat: "对话",
    board: "任务看板",
    doc: "阶段文档",
    settings: "模型设置",
  };
  const topTitle = document.getElementById("top-title");
  if (topTitle) topTitle.textContent = titleMap[view];

  const main = document.getElementById("main")!;
  const hook = viewHooks[view];
  hook.onMount();
  main.innerHTML = hook.render();
  bindView(view);
}

function bindView(view: ViewId): void {
  if (view === "chat") bindChat();
  else if (view === "board") bindBoard();
  else if (view === "doc") bindDoc();
  else if (view === "settings") bindSettings();
}

// ---- 对话逻辑 ----
function bindChat(): void {
  const messagesEl = document.getElementById("chat-messages")!;
  const textarea = document.getElementById("chat-textarea") as HTMLTextAreaElement;
  const sendBtn = document.getElementById("chat-send") as HTMLButtonElement;

  function renderMessages(): void {
    const s = getState();
    messagesEl.innerHTML = s.session.messages
      .map(
        (m) => `
        <div class="msg ${m.role}">
          <div class="bubble">${renderMarkdown(m.content)}</div>
          <div class="meta">${m.role} · ${m.at}</div>
        </div>`,
      )
      .join("");
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function send(): void {
    const text = textarea.value.trim();
    if (!text || getState().sending) return;
    addMessage({ id: Date.now().toString(), role: "user", content: text, at: new Date().toLocaleTimeString() });
    textarea.value = "";
    textarea.focus();
    setState({ sending: true });
    const stageId: StageId = getState().activeStage;

    call(COMMANDS.sendMessage, { message: text, stage_id: stageId }).then((res) => {
      if (res.ok) {
        addMessage({
          id: Date.now().toString(),
          role: "assistant",
          content: (res.data as { content: string }).content,
          at: new Date().toLocaleTimeString(),
          stageId,
        });
      } else {
        setToast("后端调用失败: " + res.error);
        addMessage({ id: Date.now().toString(), role: "system", content: "⚠️ " + res.error, at: new Date().toLocaleTimeString() });
      }
      setState({ sending: false });
      renderMessages();
    });
  }

  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });
  sendBtn.addEventListener("click", send);

  // 供消息到达时局部刷新
  registerChatRefresh(renderMessages);
  renderMessages();
}

// ---- 看板逻辑 ----
function bindBoard(): void {
  const refresh = async (): Promise<void> => {
    const cols = document.querySelectorAll<HTMLDivElement>(".board-col");
    const res = await call(COMMANDS.listTasks, {});
    const tasks = res.ok ? (res.data as import("./types").Task[]) : [];
    cols.forEach((col) => {
      const sid = col.dataset.stage as StageId;
      const body = col.querySelector(".board-col-body")!;
      // 该阶段上存在状态的任务
      const inThisStage = tasks.filter((t) => t.stages[sid]);
      const html =
        inThisStage.length === 0
          ? `<div class="empty">暂无任务</div>`
          : inThisStage
              .map((t) => {
                const st = t.stages[sid];
                return `<div class="stage-card" data-task="${t.id}">
                  <div class="sc-title">${t.title}</div>
                  <div class="sc-status ${st?.status ?? ""}">${st ? stageStatusLabel(st.status) : "待创建"}</div>
                </div>`;
              })
              .join("");
      body.innerHTML = html;
    });
  };
  refresh();
}

function stageStatusLabel(s: string): string {
  const map: Record<string, string> = {
    pending: "待执行",
    running: "执行中",
    review: "待审核",
    approved: "已通过",
    rejected: "已打回",
  };
  return map[s] ?? s;
}

// ---- 文档逻辑 ----
function bindDoc(): void {
  const select = document.getElementById("doc-stage-select") as HTMLSelectElement;
  select.innerHTML = STAGES.map((s) => `<option value="${s.id}">${s.label}</option>`).join("");
  select.value = getState().activeStage;
  const contentEl = document.getElementById("doc-content")!;
  const refreshBtn = document.getElementById("doc-refresh") as HTMLButtonElement;

  const refresh = async (): Promise<void> => {
    const sid = select.value as StageId;
    const taskId = getState().activeTask?.id;
    const res = await call(COMMANDS.getStageDoc, { task_id: taskId, stage_id: sid });
    if (res.ok) {
      contentEl.innerHTML = renderMarkdown(res.data as string);
    } else {
      contentEl.innerHTML = `<div class="empty">暂无文档（需先创建任务）：${res.error}</div>`;
    }
  };
  select.addEventListener("change", refresh);
  refreshBtn.addEventListener("click", refresh);
  refresh();
}

// ---- 设置逻辑 ----
function bindSettings(): void {
  const providersEl = document.getElementById("settings-providers")!;
  const addBtn = document.getElementById("p-add") as HTMLButtonElement;

  function renderProviders(list: ProviderConfig[]): void {
    providersEl.innerHTML = list
      .map(
        (p) => `
        <div class="card">
          <div class="row" style="justify-content:space-between">
            <h3>${p.name} <span class="muted mono">${p.id}</span></h3>
            <button class="btn danger" data-del="${p.id}">删除</button>
          </div>
          <div class="muted mono" style="margin-bottom:8px">${p.baseURL ?? "无 BaseURL"} · ${p.models.map((m) => m.id).join(", ") || "无模型"}</div>
        </div>`,
      )
      .join("") || `<div class="empty">尚未配置 Provider。请在下方添加。</div>`;

    providersEl.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.del!;
        const list = getState().providers.filter((p) => p.id !== id);
        await saveProviders(list);
      });
    });
  }

  async function saveProviders(list: ProviderConfig[]): Promise<void> {
    const res = await call(COMMANDS.saveProviders, { providers: list });
    if (res.ok) {
      setState({ providers: list });
      renderProviders(list);
      setToast("Provider 已保存");
    } else {
      setToast("保存失败: " + res.error);
    }
  }

  addBtn.addEventListener("click", async () => {
    const id = (document.getElementById("p-id") as HTMLInputElement).value.trim();
    const name = (document.getElementById("p-name") as HTMLInputElement).value.trim();
    const url = (document.getElementById("p-url") as HTMLInputElement).value.trim();
    const envStr = (document.getElementById("p-env") as HTMLInputElement).value.trim();
    const modelsStr = (document.getElementById("p-models") as HTMLTextAreaElement).value.trim();
    if (!id) { setToast("Provider ID 必填"); return; }
    const models = modelsStr
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [mid, mname] = l.split("|");
        return { id: mid.trim(), name: mname?.trim() ?? mid.trim() };
      });
    const provider: ProviderConfig = {
      id,
      name: name || id,
      baseURL: url || undefined,
      env: envStr ? envStr.split(",").map((e) => e.trim()).filter(Boolean) : undefined,
      models,
    };
    await saveProviders([...getState().providers, provider]);
    (document.getElementById("p-id") as HTMLInputElement).value = "";
    (document.getElementById("p-name") as HTMLInputElement).value = "";
    (document.getElementById("p-url") as HTMLInputElement).value = "";
    (document.getElementById("p-env") as HTMLInputElement).value = "";
    (document.getElementById("p-models") as HTMLTextAreaElement).value = "";
  });

  // 初始加载
  call(COMMANDS.listProviders, {}).then((res) => {
    const list = res.ok ? (res.data as ProviderConfig[]) : [];
    setState({ providers: list });
    renderProviders(list);
  });
}

// ---- 启动 ----
let lastView: ViewId | null = null;
function init(): void {
  renderShell();
  subscribe(() => {
    const s = getState();
    // 仅在视图切换时重渲染，避免输入/状态丢失
    if (s.view !== lastView) {
      lastView = s.view;
      switchView(s.view);
    } else if (s.view === "chat") {
      refreshChatMessages();
    }
  });
  lastView = getState().view;
  switchView(lastView);
}

declare global {
  interface Window {
    _setTopTitle: (t: string) => void;
  }
}

// 供 bindChat 在消息变化时局部刷新消息区
let _refreshChatFn: (() => void) | null = null;
export function registerChatRefresh(fn: () => void): void {
  _refreshChatFn = fn;
}
function refreshChatMessages(): void {
  _refreshChatFn?.();
}

init();
