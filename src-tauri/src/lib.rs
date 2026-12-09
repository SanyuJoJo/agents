// ============================================================
//  agents - Tauri 应用装配与 IPC 命令
// ============================================================
// 允许未使用代码：后续阶段将使用这些模块（P3/P4 工作流、agent 协作等）
#![allow(dead_code)]

mod agent;
mod docstore;
mod model;
mod types;
mod workflow;

use std::sync::Mutex;

use agent::AgentManager;
use tauri::State;
use types::{Message, ProviderConfig};

// ---- 共享状态 ----
struct AppState(Mutex<AgentManager>);

fn data_dir() -> std::path::PathBuf {
    // 数据目录：项目运行目录下的 data（独立于系统）
    let cwd = std::env::current_dir().unwrap_or_default();
    cwd.join("data")
}

fn providers_path() -> std::path::PathBuf {
    data_dir().join("providers.json")
}

fn load_providers() -> Vec<ProviderConfig> {
    std::fs::read_to_string(providers_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_providers_to_disk(providers: &[ProviderConfig]) -> std::io::Result<()> {
    std::fs::create_dir_all(data_dir())?;
    let json = serde_json::to_string_pretty(providers)?;
    std::fs::write(providers_path(), json)
}

// ---- IPC Commands ----

#[tauri::command]
fn list_providers(state: State<AppState>) -> Result<Vec<ProviderConfig>, String> {
    let guard = state.0.lock().unwrap();
    Ok(guard.model.providers.clone())
}

#[tauri::command]
fn save_providers(state: State<AppState>, providers: Vec<ProviderConfig>) -> Result<(), String> {
    save_providers_to_disk(&providers).map_err(|e| e.to_string())?;
    let mut guard = state.0.lock().unwrap();
    guard.model.providers = providers;
    Ok(())
}

#[tauri::command]
async fn send_message(
    state: State<'_, AppState>,
    message: String,
    stage_id: Option<String>,
) -> Result<serde_json::Value, String> {
    let stage = stage_id.unwrap_or_else(|| "requirement".to_string());
    // 克隆所需数据并释放锁，避免 MutexGuard 跨 await（非 Send）
    let providers = {
        let guard = state.0.lock().unwrap();
        guard.model.providers.clone()
    };
    let client = model::ModelClient::new(providers);
    let history: Vec<Message> = Vec::new(); // 会话历史可由前端传入，简化
    let system_prompt = format!(
        "你是 agents 应用当前阶段（{}）的 Agent。请以结构化方式完成任务并记录决策。",
        docstore::stage_label_zh(&stage)
    );
    let reply = client
        .chat(Some(&system_prompt), &history, &message)
        .await?;
    Ok(serde_json::json!({ "content": reply }))
}

#[tauri::command]
fn create_task(state: State<AppState>, title: String, description: String) -> Result<types::Task, String> {
    let mut guard = state.0.lock().unwrap();
    let t = guard.workflow.create_task(&title, &description);
    Ok(t)
}

#[tauri::command]
fn list_tasks(state: State<AppState>) -> Result<Vec<types::Task>, String> {
    let guard = state.0.lock().unwrap();
    Ok(guard.workflow.tasks.clone())
}

#[tauri::command]
fn get_task(state: State<AppState>, id: String) -> Result<types::Task, String> {
    let guard = state.0.lock().unwrap();
    guard
        .workflow
        .get_task(&id)
        .cloned()
        .ok_or_else(|| "任务不存在".to_string())
}

#[tauri::command]
fn start_stage(state: State<AppState>, task_id: String, stage_id: String) -> Result<types::StageState, String> {
    let mut guard = state.0.lock().unwrap();
    guard.workflow.start_stage(&task_id, &stage_id)
}

#[tauri::command]
fn approve_stage(
    state: State<AppState>,
    task_id: String,
    stage_id: String,
    comment: String,
) -> Result<types::StageState, String> {
    let mut guard = state.0.lock().unwrap();
    guard.workflow.approve(&task_id, &stage_id, &comment)
}

#[tauri::command]
fn reject_stage(
    state: State<AppState>,
    task_id: String,
    stage_id: String,
    comment: String,
) -> Result<types::StageState, String> {
    let mut guard = state.0.lock().unwrap();
    guard.workflow.reject(&task_id, &stage_id, &comment)
}

#[tauri::command]
fn get_stage_doc(state: State<AppState>, task_id: String, stage_id: String) -> Result<String, String> {
    let guard = state.0.lock().unwrap();
    Ok(guard.workflow.read_doc(&task_id, &stage_id))
}

#[tauri::command]
fn save_stage_doc(state: State<AppState>, task_id: String, stage_id: String, content: String) -> Result<(), String> {
    let guard = state.0.lock().unwrap();
    guard
        .workflow
        .write_doc(&task_id, &stage_id, &content)
        .map_err(|e| e.to_string())
}

// ---- 应用装配 ----
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let providers = load_providers();
    let manager = AgentManager::new(data_dir(), providers);
    let state = AppState(Mutex::new(manager));

    tauri::Builder::default()
        .manage(state)
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_providers,
            save_providers,
            send_message,
            create_task,
            list_tasks,
            get_task,
            start_stage,
            approve_stage,
            reject_stage,
            get_stage_doc,
            save_stage_doc,
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
