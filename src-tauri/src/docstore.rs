// ============================================================
//  agents - 文档存储服务
//  负责读写各阶段的 Markdown 文档
// ============================================================
use std::path::{Path, PathBuf};

use crate::types::STAGE_IDS;

pub struct DocStore {
    root: PathBuf,
}

impl DocStore {
    pub fn new(data_dir: PathBuf) -> Self {
        Self { root: data_dir }
    }

    fn task_dir(&self, task_id: &str) -> PathBuf {
        self.root.join("tasks").join(task_id)
    }

    fn doc_path(&self, task_id: &str, stage: &str) -> PathBuf {
        self.task_dir(task_id).join(format!("{stage}.md"))
    }

    fn init_task_dir(&self, task_id: &str) -> std::io::Result<()> {
        std::fs::create_dir_all(self.task_dir(task_id))
    }

    /// 读取某任务某阶段的文档。不存在则返回空字符串。
    pub fn read_stage_doc(&self, task_id: &str, stage: &str) -> String {
        let p = self.doc_path(task_id, stage);
        std::fs::read_to_string(p).unwrap_or_default()
    }

    /// 写入某任务某阶段的文档。
    pub fn write_stage_doc(&self, task_id: &str, stage: &str, content: &str) -> std::io::Result<()> {
        self.init_task_dir(task_id)?;
        std::fs::write(self.doc_path(task_id, stage), content)
    }

    /// 为任务创建各阶段的初始空文档，返回 task 目录路径。
    pub fn create_task_docs(&self, task_id: &str, title: &str, description: &str) -> PathBuf {
        let dir = self.task_dir(task_id);
        std::fs::create_dir_all(&dir).ok();
        for stage in STAGE_IDS {
            let content = self.initial_doc(stage, title, description);
            std::fs::write(self.doc_path(task_id, stage), content).ok();
        }
        dir
    }

    fn initial_doc(&self, stage: &str, title: &str, description: &str) -> String {
        let stage_label = stage_label_zh(stage);
        format!(
            "# {stage_label} —— {title}\n\n## 阶段目标\n\n（待 Agent 填写）\n\n## 输入资料\n\n- 任务描述：{description}\n\n## 决策与过程\n\n（待 Agent 记录）\n\n## 产出物\n\n（待 Agent 输出）\n\n## 风险\n\n（待 Agent 标注）\n"
        )
    }
}

pub fn stage_label_zh(stage: &str) -> &'static str {
    match stage {
        "requirement" => "需求分析",
        "architecture" => "架构设计",
        "development" => "研发",
        "testing" => "测试",
        "bugfix" => "Bug 修复",
        "iteration" => "迭代",
        _ => "未知阶段",
    }
}

pub fn stage_agent_zh(stage: &str) -> &'static str {
    match stage {
        "requirement" => "分析师",
        "architecture" => "架构师",
        "development" => "开发工程师",
        "testing" => "测试工程师",
        "bugfix" => "修复工程师",
        "iteration" => "迭代工程师",
        _ => "Agent",
    }
}

// 仅为未使用警告提供一次性使用（Path 需要保持导入语义）
#[allow(dead_code)]
fn _keep_path(_p: &Path) {}

#[allow(dead_code)]
fn _unused(_p: PathBuf) {}
