// ============================================================
//  agents - 工作流引擎与审核状态机
//  管理任务、阶段流转、人工审核
// ============================================================
use std::collections::HashMap;

use chrono::Local;

use crate::types::{ReviewRecord, StageState, StageStatus, Task};
use crate::docstore::{stage_label_zh, DocStore};

pub struct Workflow {
    store: DocStore,
    pub tasks: Vec<Task>,
}

impl Workflow {
    pub fn new(data_dir: std::path::PathBuf) -> Self {
        Self {
            store: DocStore::new(data_dir),
            tasks: Vec::new(),
        }
    }

    pub fn docstore(&self) -> &DocStore {
        &self.store
    }

    fn now() -> String {
        Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
    }

    /// 新建任务，初始化各阶段状态与空文档。
    pub fn create_task(&mut self, title: &str, description: &str) -> Task {
        let id = format!("t{}", Local::now().format("%Y%m%d%H%M%S"));
        let mut stages: HashMap<String, StageState> = HashMap::new();
        for sid in crate::types::STAGE_IDS {
            stages.insert(
                sid.to_string(),
                StageState {
                    stage_id: sid.to_string(),
                    status: StageStatus::Pending,
                    doc_path: Some(format!("tasks/{id}/{sid}.md")),
                    updated_at: Self::now(),
                    review: None,
                },
            );
        }
        self.store.create_task_docs(&id, title, description);
        let task = Task {
            id: id.clone(),
            title: title.to_string(),
            description: description.to_string(),
            created_at: Self::now(),
            current_stage: crate::types::STAGE_IDS[0].to_string(),
            stages,
        };
        self.tasks.push(task.clone());
        task
    }

    pub fn get_task(&self, id: &str) -> Option<&Task> {
        self.tasks.iter().find(|t| t.id == id)
    }

    pub fn set_status(&mut self, task_id: &str, stage: &str, status: StageStatus) -> Option<()> {
        let task = self.tasks.iter_mut().find(|t| t.id == task_id)?;
        let st = task.stages.get_mut(stage)?;
        st.status = status;
        st.updated_at = Self::now();
        Some(())
    }

    /// 阶段开始执行（由 Agent 触发）。
    pub fn start_stage(&mut self, task_id: &str, stage: &str) -> Result<StageState, String> {
        let task = self
            .tasks
            .iter_mut()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "任务不存在".to_string())?;
        let st = task
            .stages
            .get_mut(stage)
            .ok_or_else(|| "阶段不存在".to_string())?;
        st.status = StageStatus::Running;
        st.updated_at = Self::now();
        task.current_stage = stage.to_string();
        Ok(st.clone())
    }

    /// Agent 完成阶段，进入待审核。
    pub fn submit_for_review(&mut self, task_id: &str, stage: &str) -> Result<(), String> {
        self.set_status(task_id, stage, StageStatus::Review)
            .ok_or_else(|| "任务/阶段不存在".to_string())
    }

    /// 人工审核：通过。
    pub fn approve(&mut self, task_id: &str, stage: &str, comment: &str) -> Result<StageState, String> {
        self.review_common(task_id, stage, "approved", comment)
    }

    /// 人工审核：打回。
    pub fn reject(&mut self, task_id: &str, stage: &str, comment: &str) -> Result<StageState, String> {
        self.review_common(task_id, stage, "rejected", comment)
    }

    fn review_common(
        &mut self,
        task_id: &str,
        stage: &str,
        action: &str,
        comment: &str,
    ) -> Result<StageState, String> {
        let task = self
            .tasks
            .iter_mut()
            .find(|t| t.id == task_id)
            .ok_or_else(|| "任务不存在".to_string())?;

        // 1) 记录审核结果（作用域内借用 task.stages，作用域结束即释放）
        {
            let st = task
                .stages
                .get_mut(stage)
                .ok_or_else(|| "阶段不存在".to_string())?;
            st.review = Some(ReviewRecord {
                action: action.to_string(),
                comment: comment.to_string(),
                at: Self::now(),
            });
            st.updated_at = Self::now();
            match action {
                "approved" => {
                    st.status = StageStatus::Approved;
                }
                "rejected" => {
                    st.status = StageStatus::Rejected;
                }
                _ => {}
            }
        }

        // 2) 审核通过后自动流转下一阶段（新的借用作用域）
        if action == "approved" {
            if let Some(next) = next_stage(stage) {
                task.current_stage = next.to_string();
                if let Some(ns) = task.stages.get_mut(next) {
                    ns.status = StageStatus::Pending;
                }
            }
        }

        // 3) 返回最新状态
        let status = match action {
            "approved" => StageStatus::Approved,
            "rejected" => StageStatus::Rejected,
            _ => StageStatus::Review,
        };
        Ok(StageState {
            stage_id: stage.to_string(),
            status,
            doc_path: Some(format!("tasks/{task_id}/{stage}.md")),
            updated_at: Self::now(),
            review: Some(ReviewRecord {
                action: action.to_string(),
                comment: comment.to_string(),
                at: Self::now(),
            }),
        })
    }

    /// 加载任务文档内容。
    pub fn read_doc(&self, task_id: &str, stage: &str) -> String {
        self.store.read_stage_doc(task_id, stage)
    }

    pub fn write_doc(&self, task_id: &str, stage: &str, content: &str) -> std::io::Result<()> {
        self.store.write_stage_doc(task_id, stage, content)
    }
}

fn next_stage(stage: &str) -> Option<&'static str> {
    let ids = crate::types::STAGE_IDS;
    let pos = ids.iter().position(|&s| s == stage)?;
    ids.get(pos + 1).copied()
}

// 供日志使用
#[allow(dead_code)]
pub fn stage_zh(stage: &str) -> &'static str {
    stage_label_zh(stage)
}
