// ============================================================
//  agents - Agent 管理器
//  结合工作流与模型客户端，驱动各阶段 Agent 执行
// ============================================================
use crate::docstore::stage_label_zh;
use crate::model::ModelClient;
use crate::types::Message;
use crate::workflow::Workflow;

pub struct AgentManager {
    pub workflow: Workflow,
    pub model: ModelClient,
}

impl AgentManager {
    pub fn new(data_dir: std::path::PathBuf, providers: Vec<crate::types::ProviderConfig>) -> Self {
        Self {
            workflow: Workflow::new(data_dir),
            model: ModelClient::new(providers),
        }
    }

    fn system_prompt_for(stage: &str) -> String {
        format!(
            "你是 agents 应用中的「{}」Agent。你的职责是完成当前阶段的编程任务。\
             请以结构化方式记录：阶段目标、输入、决策过程、产出物、风险。\
             输出为 Markdown。",
            stage_label_zh(stage)
        )
    }

    /// 对话（绑定某个阶段）。返回助手回复。
    pub async fn chat(
        &self,
        stage: &str,
        history: &[Message],
        user_message: &str,
    ) -> Result<String, String> {
        let prompt = Self::system_prompt_for(stage);
        self.model.chat(Some(&prompt), history, user_message).await
    }
}
