// ============================================================
//  agents - Tauri IPC 封装
//  统一调用后端 Rust command，返回统一结构
// ============================================================
import { invoke } from "@tauri-apps/api/core";
import type { InvokeResult } from "./types";

/**
 * 调用后端命令。若在纯浏览器环境（非 Tauri）运行，
 * 返回一个模拟的失败结果，避免抛错导致界面崩溃。
 */
export async function call<T>(
  cmd: string,
  payload?: Record<string, unknown>,
): Promise<InvokeResult<T>> {
  // 检测是否在 Tauri 环境
  const inTauri = "__TAURI_INTERNALS__" in window;
  if (!inTauri) {
    return {
      ok: false,
      error: "not-in-tauri: 请在 Tauri 应用内运行（或后端未连接）",
    };
  }
  try {
    const data = await invoke<T>(cmd, payload ?? {});
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
