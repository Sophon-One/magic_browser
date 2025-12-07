# MagicBrowser

**基于 Stagehand 3.0.5 的智能浏览器自动化 HTTP API 服务**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![Stagehand](https://img.shields.io/badge/Stagehand-3.0.5-green.svg)](https://github.com/browserbase/stagehand)

> 🚀 生产级浏览器自动化工具，支持 HTTP API、OpenAI 协议兼容、登录状态保持

---

## ✨ 核心特性

- **🌐 HTTP API** - RESTful 接口，轻松集成到 n8n、Make 等工作流
- **🤖 AI 驱动** - 支持自然语言描述任务，自动化复杂操作
- **🔐 登录保持** - 基于 CDP 的 Profile 方案，完美保存登录状态
- **🌍 国内友好** - 支持所有 OpenAI 兼容 API（SiliconFlow、DeepSeek 等）
- **⚡ 高性能** - 单浏览器实例模式，内存占用低

---

## 🎯 快速开始

### 1. 安装

```bash
# 克隆项目
git clone https://github.com/your-username/magic_browser.git
cd magic_browser

# 安装依赖
npm install

# 安装 Playwright 浏览器
npx playwright install chromium
```

### 2. 配置

```bash
# 复制配置文件
cp .env.example .env

# 编辑 .env 填入你的 API Key
```

**推荐配置（国内）：**
```env
OPENAI_API_KEY=your-siliconflow-key
OPENAI_BASE_URL=https://api.siliconflow.cn/v1
MODEL_NAME=Pro/deepseek-ai/DeepSeek-V3.2

ENABLE_PROFILE=true
PROFILE_DIR=./browser-profiles/default
```

### 3. 启动

```bash
# 开发模式
npm run dev

# 生产模式
npm run build && npm start
```

服务将在 `http://localhost:3000` 启动

---

## 📖 使用指南

### 基础 API 调用

```bash
POST http://localhost:3000/execute
Content-Type: application/json

{
  "url": "https://www.example.com",
  "task": "获取页面标题",
  "method": "extract"
}
```

**响应：**
```json
{
  "success": true,
  "data": {
    "extracted": { "title": "Example Domain" }
  },
  "executionTime": 2500
}
```

### 登录状态保持

**第一步：预登录网站**

```bash
# 启动登录工具
npm run login

# 浏览器会打开，手动登录你需要的网站
# 登录完成后按 Ctrl+C 退出
# Chrome 会自动保存登录状态到 Profile
```

**第二步：正常使用**

```bash
# 启动 API 服务
npm run dev

# 所有请求都会使用已登录状态
# 无需重复登录！
```

### 支持的方法

| 方法 | 说明 | 适用场景 |
|------|------|---------|
| `agent` | AI 自主任务 | 复杂多步骤操作 |
| `extract` | 数据提取 | 获取页面信息 |
| `act` | 执行操作 | 点击、输入等 |
| `observe` | 观察元素 | 查找特定元素 |

---

## 🔧 技术架构

### Profile 登录保持方案

采用 **CDP (Chrome DevTools Protocol) + child_process** 方案：

```
MagicBrowser
  ↓ spawn Chrome
Chrome 进程 (--user-data-dir=./browser-profiles/default)
  ↓ CDP WebSocket
Stagehand (通过 cdpUrl 连接)
  ↓
AI 自动化 (extract/act/agent)
```

**优势：**
- ✅ Profile 100% 可靠（不依赖 Stagehand 内部实现）
- ✅ 与 Stagehand 完全兼容
- ✅ 所有功能正常工作

### 模型支持

**支持所有 OpenAI 兼容 API：**
- ✅ OpenAI (gpt-4o, gpt-4o-mini)
- ✅ SiliconFlow (国内推荐)
- ✅ DeepSeek
- ✅ 其他兼容 OpenAI 协议的服务

**阿里百炼（不推荐）：**
- ⚠️ API 连接正常，但有特殊限制
- ⚠️ 使用 `response_format=json_object` 时必须在每个 prompt 包含 "json"
- ⚠️ Stagehand 内部 prompt 无法控制，导致复杂任务失败
- ✅ 仅适用于非常简单的单步任务

---

## 🛠️ 开发日志

### 重要里程碑

#### 1. OpenAI 兼容 API 集成
- **问题**：Stagehand 内置 provider 不支持自定义 baseURL
- **解决**：使用 `AISdkClient` + `createOpenAI` 绕过验证

#### 2. AI SDK 5 端点兼容
- **问题**：AI SDK 5 默认用 `/v1/responses`，但兼容 API 只支持 `/v1/chat/completions`
- **解决**：使用 `provider.chat(modelName)` 强制使用传统端点

#### 3. Stagehand AISdkClient Bug
- **问题**：Stagehand v3.0.5 的 `AISdkClient2` 缺少 `getLanguageModel()` 方法
- **解决**：手动添加 workaround（Line 85-87）

#### 4. Chrome Profile 登录保持
- **问题尝试 1**：Stagehand 的 `userDataDir` 被 chrome-launcher 覆盖
- **问题尝试 2**：chrome-launcher 的 `port=0` 在 Windows 上失败
- **问题尝试 3**：Playwright `launchPersistentContext` 与原生 Chrome Profile 不兼容
- **最终方案**：
  - 用 `child_process.spawn` 直接启动 Chrome
  - 通过 CDP URL 让 Stagehand 连接
  - login-tool 和 dev 使用完全相同的启动方式

---

## 📁 项目结构

```
magic_browser/
├── src/
│   ├── types.ts          # TypeScript 类型定义
│   ├── browser.ts        # MagicBrowser 核心类（CDP 方案）
│   ├── server.ts         # HTTP API 服务
│   ├── login-tool.ts     # 登录工具
│   └── test.ts           # 测试脚本
├── .env                  # 环境变量配置
├── .env.example          # 配置模板
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🤝 集成示例

### n8n 工作流

```
HTTP Request 节点配置：
- Method: POST
- URL: http://localhost:3000/execute
- Body:
  {
    "url": "https://example.com",
    "task": "提取页面所有链接",
    "method": "extract"
  }
```

---

## ⚠️ 常见问题

### Q: Agent 返回的 actions 是空的？
A: 确认使用了 AISdkClient workaround（`src/browser.ts` Line 85-87）

### Q: 阿里百炼能用吗？
A: 可以连接，但复杂任务会失败。强烈建议使用 SiliconFlow 或 OpenAI。

### Q: Profile 无法保存？
A: 确保：
1. `ENABLE_PROFILE=true`
2. 先运行 `npm run login` 预登录
3. 检查 `browser-profiles/default` 目录存在

### Q: Chrome 启动后立即崩溃？
A: 删除旧 Profile：`rm -rf browser-profiles/default`，然后重新登录

---

## 📝 更新日志

### v1.0.0 (2025-12-06)
- ✅ 完整的 Chrome Profile 登录保持功能
- ✅ 基于 CDP 的稳定架构
- ✅ 支持所有 OpenAI 兼容 API
- ✅ HTTP API 服务
- ✅ 单浏览器实例模式

---

## 📄 License

MIT License - 详见 [LICENSE](LICENSE) 文件

---

## 🙏 致谢

- [Stagehand](https://github.com/browserbase/stagehand) - AI 浏览器自动化框架
- [Playwright](https://playwright.dev/) - 浏览器自动化库

---

**💡 提示**：使用过程中遇到问题，请查看 `DEV_LOG.md` 了解详细的技术决策和解决方案。
