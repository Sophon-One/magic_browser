# MagicBrowser

基于 Stagehand 的智能浏览器自动化工具，提供 HTTP API 服务，可轻松集成到 n8n 等工作流中。

> **📝 重要文档**
> - **开发日志**: `DEV_LOG.md` - 记录所有开发过程中的问题、解决方案和技术决策（**文件名固定，请勿修改**）
> - **故障排查**: `TROUBLESHOOTING.md` - 常见问题的排查和解决方法
> - **API 测试**: `test-api.http` - REST Client 测试文件

## 特性

- ✅ 支持自然语言任务描述
- ✅ 支持多种 LLM 模型（DeepSeek、GPT、Claude 等）
- ✅ HTTP API 接口，易于集成
- ✅ 支持 agent 自主任务和基础方法（extract/act/observe）
- ✅ 完整的 Agent 功能支持（包含详细的 actions 追踪）
- ✅ 完整的 TypeScript 类型支持

## 快速开始

### 1. 安装依赖

```bash
# 使用国内镜像（已配置）
npm install

# 安装 Playwright 浏览器
npx playwright install chromium
```

### 2. 配置环境变量

编辑 `.env` 文件：

```env
# 浏览器环境
BROWSER_ENV=LOCAL
HEADLESS=false

# 模型配置（SiliconFlow DeepSeek V3）
OPENAI_API_KEY=your-api-key
OPENAI_BASE_URL=https://api.siliconflow.cn/v1
MODEL_NAME=deepseek-ai/DeepSeek-V3

# API 服务
PORT=3000
VERBOSE=1
```

### 3. 启动服务

```bash
# 开发模式（自动配置 UTF-8，解决中文乱码）
npm run dev

# 生产模式
npm run build
npm start

# 测试
npm test
```

**说明**：
- ✅ npm 命令已自动配置 UTF-8 编码，无需额外设置
- ✅ 支持开发模式（`dev`）和生产模式（`start`）
- ✅ 服务将在 `http://localhost:3000` 启动

**如果仍有乱码**：PowerShell 脚本本身的中文可能乱码，但服务日志会正常显示

## API 使用

### 健康检查

```bash
GET http://localhost:3000/health
```

### 执行任务（通用端点）

```bash
POST http://localhost:3000/execute
Content-Type: application/json

{
  "url": "https://www.example.com",
  "task": "获取页面标题",
  "method": "extract"  // 可选: agent, extract, act, observe
}
```

### Agent 响应格式（包含详细步骤）

```json
{
  "success": true,
  "url": "https://www.example.com",
  "task": "Get the page title and then find all links",
  "method": "agent",
  "data": {
    "result": "Retrieved the page title and extracted all links on the page.",
    "actions": [
      {
        "type": "ariaTree",
        "taskCompleted": false,
        "pageUrl": "https://www.example.com/",
        "timestamp": 1764860565657
      },
      {
        "type": "extract",
        "instruction": "extract the page title",
        "success": true,
        "result": {
          "title": "Example Domain"
        }
      }
    ],
    "completed": true,
    "pageUrl": "https://www.example.com/"
  },
  "executionTime": 48182
}
```

## n8n 集成

在 n8n 工作流中使用 HTTP Request 节点：

```
HTTP Request 节点配置：
- Method: POST
- URL: http://localhost:3000/execute
- Body:
  {
    "url": "https://example.com",
    "task": "你的任务描述",
    "method": "agent"
  }
```

## 支持的模型

### ✅ SiliconFlow DeepSeek V3（强烈推荐）

**完全兼容 OpenAI API，支持所有功能（extract、act、observe、agent）**

```env
OPENAI_API_KEY=your-siliconflow-key
OPENAI_BASE_URL=https://api.siliconflow.cn/v1
MODEL_NAME=deepseek-ai/DeepSeek-V3
```

**重要提示**：
- ✅ 必须使用 `.cn` 域名（`https://api.siliconflow.cn/v1`）
- ❌ 不要使用 `.com` 域名（会返回 401 错误）
- ✅ 支持完整的 Agent 功能

### ❌ 阿里百炼（不推荐）

**API 连接正常，但不兼容 Stagehand 的复杂任务**

阿里百炼 API 的限制：
- 使用 `response_format=json_object` 时，**必须在每个 prompt 中包含 "json" 关键词**
- Stagehand 内部会多次调用 LLM，这些调用的 prompt **无法控制**
- 导致在 schema 验证时频繁报错：`No object generated: response did not match schema`
- **只能用于非常简单的单步任务**

如果坚持使用（仅限测试）：
```env
OPENAI_API_KEY=your-aliyun-key
OPENAI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
MODEL_NAME=qwen-max
```

### ✅ OpenAI

```env
OPENAI_API_KEY=your-openai-key
OPENAI_BASE_URL=https://api.openai.com/v1
MODEL_NAME=gpt-4o
```

## 项目结构

```
magic_browser/
├── src/
│   ├── types.ts             # TypeScript 类型定义
│   ├── browser.ts           # MagicBrowser 核心类
│   ├── server.ts            # HTTP API 服务
│   └── test.ts              # 单元测试脚本
├── .env                     # 环境变量配置
├── .gitignore               # Git 忽略文件
├── .npmrc                   # npm 国内镜像配置
├── package.json             # 项目配置
├── tsconfig.json            # TypeScript 配置
├── README.md                # 项目文档
├── DEV_LOG.md               # 开发日志（固定文件名）
├── TROUBLESHOOTING.md       # 故障排查指南
├── test-api.http            # API 测试文件
└── kill-port.ps1            # 端口清理工具
```

## 开发过程中遇到的问题及解决方案

### 问题 1: Stagehand Provider 验证失败

**问题描述**：
```
Error: deepseek-ai is not currently supported for aiSDK
```

**原因**：
- Stagehand 内置的 provider 列表中没有 `deepseek-ai/` 前缀
- 虽然 Stagehand 支持 `deepseek` provider，但不支持自定义 baseURL（如 SiliconFlow）

**解决方案**：
- 使用 `llmClient` 配置而不是 `model` 字符串
- 通过 `AISdkClient` + `createOpenAI` 绕过 provider 验证
- 参考：`src/browser.ts` 第 43-66 行

### 问题 2: AI SDK 5 的 `/responses` 端点不兼容

**问题描述**：
```
404 Not Found - url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/responses'
```

**原因**：
- AI SDK 5 默认使用新的 `/v1/responses` 端点
- 但 OpenAI 兼容的 API（SiliconFlow、阿里百炼）只支持 `/v1/chat/completions`

**解决方案**：
- 使用 `provider.chat(modelName)` 而不是 `provider(modelName)`
- 强制 AI SDK 使用传统的 chat completions 端点
- 参考：`src/browser.ts` 第 52 行

### 问题 3: SiliconFlow 域名问题

**问题描述**：
```
Api key is invalid (使用 api.siliconflow.com)
✅ 200 OK (使用 api.siliconflow.cn)
```

**原因**：
- API key 只在中国版域名（`.cn`）有效
- 国际版域名（`.com`）返回 401 错误

**解决方案**：
- 必须使用 `https://api.siliconflow.cn/v1`
- 参考：`.env` 文件配置

### 问题 4: Stagehand v3.0.5 的 AISdkClient Bug

**问题描述**：
```
Error executing agent task: No LLM API key or LLM Client configured
```

**原因**：
- Stagehand 源码中有两个 `AISdkClient` 类：
  - `AISdkClient`（第 16183 行）：有 `getLanguageModel()` 方法
  - `AISdkClient2`（第 39244 行）：**没有** `getLanguageModel()` 方法
- 包导出的是 `AISdkClient2`：`AISdkClient: () => AISdkClient2`
- Agent 内部需要调用 `llmClient.getLanguageModel()` 但方法不存在

**解决方案**（临时 Workaround）：
```typescript
// 手动添加缺失的方法
if (!llmClient.getLanguageModel) {
  (llmClient as any).getLanguageModel = () => model;
}
```
- 参考：`src/browser.ts` 第 59-64 行
- 这是 Stagehand v3.0.5 的 bug，未来版本可能会修复

### 问题 5: Agent 返回字段名不匹配

**问题描述**：
- 代码中使用 `agentResult.steps` 和 `agentResult.result`
- 但实际字段名是 `actions` 和 `message`

**原因**：
- Stagehand v3 的 `AgentResult` 类型定义：
  ```typescript
  interface AgentResult {
    success: boolean;
    message: string;      // 不是 result
    actions: AgentAction[]; // 不是 steps
    completed: boolean;
  }
  ```

**解决方案**：
- 更新字段映射：`steps` → `actions`，`result` → `message`
- 参考：`src/browser.ts` 第 193-198 行

## 测试

运行测试脚本：

```bash
npm test
```

测试包括：
1. **SiliconFlow DeepSeek V3** - Extract 测试 ✅
2. **阿里百炼 Qwen** - 兼容性测试（预期失败）
3. **Agent 功能** - 多步骤自主任务测试 ✅

预期结果：
- 测试 1：成功提取页面标题
- 测试 2：API 连接成功但 schema 验证失败（阿里百炼限制）
- 测试 3：Agent 成功执行多个步骤并返回详细 actions

## 常见问题

### Q: Agent 返回的 actions 是空的？

A: 检查以下几点：
1. 确认使用了 workaround（`getLanguageModel` 方法）
2. 查看日志中是否有 "Agent calling tool" 信息
3. 确认字段名使用 `actions` 而不是 `steps`

### Q: 为什么不直接使用 Stagehand 的 deepseek provider？

A: Stagehand 的内置 deepseek provider 不支持自定义 baseURL，无法用于 SiliconFlow 等第三方服务。

### Q: 阿里百炼能用吗？

A: 可以建立连接，但由于其特殊的 JSON 格式要求，在 Stagehand 的复杂任务中会频繁失败。**强烈建议使用 SiliconFlow。**

### Q: 如何调试？

A: 设置环境变量 `VERBOSE=2` 查看详细日志。

### Q: 支持哪些浏览器环境？

A:
- `LOCAL`: 本地浏览器（需要安装 Chromium）
- `BROWSERBASE`: 云端浏览器服务

## 更新日志

### 2025-12-04
- ✅ 完成 SiliconFlow DeepSeek V3 集成
- ✅ 修复 AI SDK 5 端点兼容性问题
- ✅ 修复 Stagehand v3.0.5 AISdkClient bug（添加 workaround）
- ✅ 完整的 Agent 功能支持
- ✅ 详细的问题文档和解决方案

## License

MIT
