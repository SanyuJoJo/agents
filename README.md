# agents — 多 Agent 协作编程任务管理应用

一个 **opencode 风格** 的跨平台桌面应用，编排多个 AI Agent 协作完成编程任务的完整流程：
需求分析 → 架构设计 → 研发 → 测试 → Bug 修复 → 迭代。
每个阶段记录文档，并支持**人工审核**后流转到下一阶段。

## 技术栈

- **Tauri 2**（跨平台桌面）
- **前端**：Vite + TypeScript
- **后端**：Rust（Agent 调度、模型调用、文档管理）
- **模型接入**：opencode Provider 体系（OpenAI 兼容）

## 目录

```
agents/
├── README.md
├── docs/                 # 各阶段设计/记录文档
│   ├── 00-架构设计.md
│   ├── 01-需求分析.md
│   └── ...（后续阶段文档）
├── src/                  # 前端（Vite + TS）
├── src-tauri/            # 后端（Rust）
└── data/                 # 运行时数据（任务文档、模型配置）
```

## 开发

前置：先激活 `D:\code\agent` 独立环境。

```powershell
Set-Location D:\code\agent
. .\tools\env.ps1
cd D:\code\agent\pro\agents

npm install         # 前端依赖
npm run tauri dev   # 开发模式
```

## 构建

```powershell
npm run tauri build
```

产物输出到 `src-tauri/target/release/bundle/`。

## 详细文档

见 `docs/00-架构设计.md`（架构与技术方案）和 `docs/01-需求分析.md`（需求分析）。
