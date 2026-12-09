// ============================================================
//  agents - 模型调用客户端
//  通过 OpenAI 兼容接口调用 LLM，读取 Provider 配置
// ============================================================
use crate::types::{Message, ProviderConfig};

pub struct ModelClient {
    pub providers: Vec<ProviderConfig>,
}

/// 供调用方（agent 模块）注入对话历史，无需借用所有消息。
#[derive(Debug, Clone)]
pub struct ChatMsg {
    pub role: String,
    pub content: String,
}

impl ModelClient {
    pub fn new(providers: Vec<ProviderConfig>) -> Self {
        Self { providers }
    }

    /// 从配置环境变量解析 key。
    fn resolve_key(&self, provider: &ProviderConfig) -> Option<String> {
        if let Some(k) = &provider.key {
            if !k.is_empty() {
                return Some(k.clone());
            }
        }
        if let Some(envs) = &provider.env {
            for e in envs {
                if let Ok(v) = std::env::var(e) {
                    if !v.is_empty() {
                        return Some(v);
                    }
                }
            }
        }
        None
    }

    fn first_enabled_model(provider: &ProviderConfig) -> Option<&crate::types::ModelConfig> {
        provider
            .models
            .iter()
            .find(|m| m.enabled.unwrap_or(true))
    }

    /// 找当前选中的模型（第一个 enabled 的），返回 (provider, model)。
    pub fn selected_model(&self) -> Option<(&ProviderConfig, &crate::types::ModelConfig)> {
        for p in &self.providers {
            if let Some(m) = Self::first_enabled_model(p) {
                return Some((p, m));
            }
        }
        None
    }

    /// 调用模型（非流式），返回助手回复文本。
    pub async fn chat(
        &self,
        system_prompt: Option<&str>,
        history: &[Message],
        user_message: &str,
    ) -> Result<String, String> {
        let (provider, model) = self
            .selected_model()
            .ok_or_else(|| "未配置可用的模型/Provider".to_string())?;

        let key = self.resolve_key(provider).ok_or_else(|| {
            format!("Provider {} 未配置有效 Key", provider.id)
        })?;

        let base_url = provider
            .base_url
            .clone()
            .unwrap_or_else(|| "https://api.openai.com/v1".to_string());
        let model_id = model.model_id.clone().unwrap_or_else(|| model.id.clone());
        let url = format!("{}/chat/completions", base_url.trim_end_matches('/'));

        let client = reqwest::Client::builder()
            .build()
            .map_err(|e| format!("创建 HTTP 客户端失败: {e}"))?;

        // 构建 messages
        let mut messages: Vec<serde_json::Value> = Vec::new();
        if let Some(sp) = system_prompt {
            messages.push(serde_json::json!({ "role": "system", "content": sp }));
        }
        for m in history {
            let role = match m.role {
                crate::types::MessageRole::User => "user",
                crate::types::MessageRole::Assistant => "assistant",
                crate::types::MessageRole::System => "system",
                crate::types::MessageRole::Tool => "tool",
            };
            messages.push(serde_json::json!({ "role": role, "content": m.content }));
        }
        messages.push(serde_json::json!({ "role": "user", "content": user_message }));

        let body = serde_json::json!({
            "model": model_id,
            "messages": messages,
            "temperature": 0.7,
        });

        let resp = client
            .post(&url)
            .bearer_auth(&key)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("请求模型失败: {e}"))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(format!("模型返回 HTTP {status}: {text}"));
        }

        let json: serde_json::Value = resp.json().await.map_err(|e| format!("解析响应失败: {e}"))?;
        let content = json["choices"][0]["message"]["content"]
            .as_str()
            .ok_or_else(|| "响应中无 content".to_string())?
            .to_string();
        Ok(content)
    }
}
