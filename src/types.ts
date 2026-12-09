// ============================================================
//  agents - 前后端共享类型定义
// ============================================================

// ---- 任务阶段 ----
export type StageId =
  | "requirement"
  | "architecture"
  | "development"
  | "testing"
  | "bugfix"
  | "iteration";

export interface StageDef {
  id: StageId;
  label: string; // 显示名
  agent: string; // 负责的 agent 角色
  order: number;
}

// ---- 阶段状态 ----
export type StageStatus =
  | "pending" // 待执行
  | "running" // 执行中
  | "review" // 待审核
  | "approved" // 已通过
  | "rejected"; // 已打回

export interface StageState {
  stageId: StageId;
  status: StageStatus;
  docPath?: string; // 该阶段文档路径
  updatedAt: string;
  review?: ReviewRecord; // 最新审核记录
}

// ---- 审核记录 ----
export type ReviewAction = "approved" | "rejected";
export interface ReviewRecord {
  action: ReviewAction;
  comment: string;
  at: string;
}

// ---- 任务 ----
export interface Task {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  currentStage: StageId;
  stages: Record<StageId, StageState>;
}

// ---- 消息 ----
export type MessageRole = "user" | "assistant" | "system" | "tool";
export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  at: string;
  stageId?: StageId;
}

// ---- 模型/Provider 配置 ----
export interface ProviderConfig {
  id: string; // provider 前缀，如 openai / anthropic / custom
  name: string;
  baseURL?: string; // OpenAI 兼容 endpoint
  env?: string[]; // key 环境变量名（按顺序尝试）
  key?: string; // 明文 key（可选，不推荐）
  package?: string; // opencode provider 运行包
  models: ModelConfig[];
}

export interface ModelConfig {
  id: string; // 模型 ID，如 gpt-4o / claude-3-5-sonnet
  name: string; // 显示名
  modelID?: string; // 发送给 provider 的模型 ID（覆盖 id）
  enabled?: boolean;
}

// ---- 对话会话 ----
export interface ChatSession {
  id: string;
  title: string;
  stageId?: StageId;
  messages: Message[];
}

// ---- IPC 请求/响应 ----
export interface InvokeResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

// 后端命令名
export const COMMANDS = {
  // 模型
  listProviders: "list_providers",
  saveProviders: "save_providers",
  // 对话
  sendMessage: "send_message",
  // 任务
  createTask: "create_task",
  listTasks: "list_tasks",
  getTask: "get_task",
  startStage: "start_stage",
  approveStage: "approve_stage",
  rejectStage: "reject_stage",
  // 文档
  getStageDoc: "get_stage_doc",
  saveStageDoc: "save_stage_doc",
} as const;

export type CommandName = (typeof COMMANDS)[keyof typeof COMMANDS];
