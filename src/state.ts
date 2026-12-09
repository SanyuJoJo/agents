// ============================================================
//  agents - 全局应用状态（简单内存状态）
// ============================================================
import type {
  ProviderConfig,
  Task,
  ChatSession,
  Message,
  StageId,
} from "./types";

export type ViewId = "chat" | "board" | "doc" | "settings";

interface AppState {
  view: ViewId;
  activeStage: StageId;
  activeDoc: string; // 当前查看的文档内容
  activeDocPath: string;
  providers: ProviderConfig[];
  tasks: Task[];
  activeTask: Task | null;
  session: ChatSession;
  // 对话输入/发送相关
  sending: boolean;
  // 用户界面提示
  toast: string | null;
}

const initialState: AppState = {
  view: "chat",
  activeStage: "requirement",
  activeDoc: "",
  activeDocPath: "",
  providers: [],
  tasks: [],
  activeTask: null,
  session: {
    id: "default",
    title: "默认会话",
    messages: [],
  },
  sending: false,
  toast: null,
};

// 简单订阅器，让视图能在状态变化时重渲染
type Listener = () => void;
let state: AppState = { ...initialState };
const listeners = new Set<Listener>();

export function getState(): Readonly<AppState> {
  return state;
}

export function setState(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  emit();
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

// 便捷函数
export function addMessage(msg: Message): void {
  state = {
    ...state,
    session: {
      ...state.session,
      messages: [...state.session.messages, msg],
    },
  };
  emit();
}

export function setToast(text: string, duration = 3000): void {
  state = { ...state, toast: text };
  emit();
  setTimeout(() => {
    state = { ...state, toast: null };
    emit();
  }, duration);
}
