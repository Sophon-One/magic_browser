# 开发日志 (Development Log)

**⚠️ 注意**：此文件用于记录开发过程中的问题、解决方案和重要决策，文件名固定不变。

---

## 2025-12-05 - 初始版本完成

### 完成的功能
- ✅ 完成 SiliconFlow DeepSeek V3 集成
- ✅ HTTP API 服务（/execute, /extract, /act 端点）
- ✅ 完整的 Agent 功能支持（包含详细的 actions 追踪）
- ✅ 完整的 TypeScript 类型支持
- ✅ 优雅关闭机制（追踪活跃浏览器实例）
- ✅ UTF-8 编码支持（npm pre-hooks）

### 遇到的问题及解决方案

#### 问题 1: Stagehand Provider 验证失败
**错误**: `deepseek-ai is not currently supported for aiSDK`

**原因**: Stagehand 内置的 provider 列表中没有 `deepseek-ai/` 前缀

**解决方案**:
- 使用 `llmClient` 配置而不是 `model` 字符串
- 通过 `AISdkClient` + `createOpenAI` 绕过 provider 验证
- 参考：`src/browser.ts` 第 43-66 行

#### 问题 2: AI SDK 5 的 `/responses` 端点不兼容
**错误**: `404 Not Found - url: '.../v1/responses'`

**原因**: AI SDK 5 默认使用新的 `/v1/responses` 端点，但 OpenAI 兼容的 API（SiliconFlow、阿里百炼）只支持 `/v1/chat/completions`

**解决方案**:
- 使用 `provider.chat(modelName)` 而不是 `provider(modelName)`
- 强制 AI SDK 使用传统的 chat completions 端点
- 参考：`src/browser.ts` 第 52 行

#### 问题 3: SiliconFlow 域名问题
**错误**: `Api key is invalid` (使用 api.siliconflow.com)

**原因**: API key 只在中国版域名（`.cn`）有效

**解决方案**:
- 必须使用 `https://api.siliconflow.cn/v1`
- 参考：`.env` 文件配置

#### 问题 4: Stagehand v3.0.5 的 AISdkClient Bug
**错误**: `No LLM API key or LLM Client configured`

**原因**:
- Stagehand 源码中有两个 `AISdkClient` 类
- 包导出的是 `AISdkClient2`，缺少 `getLanguageModel()` 方法
- Agent 内部需要调用此方法但方法不存在

**解决方案** (临时 Workaround):
```typescript
if (!llmClient.getLanguageModel) {
  (llmClient as any).getLanguageModel = () => model;
}
```
- 参考：`src/browser.ts` 第 59-64 行
- 这是 Stagehand v3.0.5 的 bug，未来版本可能会修复

#### 问题 5: Agent 返回字段名不匹配
**错误**: 代码中使用 `agentResult.steps` 和 `agentResult.result`，但实际字段名是 `actions` 和 `message`

**解决方案**:
- 更新字段映射：`steps` → `actions`，`result` → `message`
- 参考：`src/browser.ts` 第 193-198 行

#### 问题 6: 端口被占用 (EADDRINUSE)
**解决方案**:
- 创建 `kill-port.ps1` 脚本
- 添加详细的错误提示信息
- 改善优雅关闭流程

#### 问题 7: 中文字符乱码
**原因**: PowerShell 默认编码不是 UTF-8

**解决方案**:
- 在 `package.json` 中添加 pre-hooks：`"predev": "chcp 65001"`
- 参考：`package.json` 第 7、10、12 行

### 技术选型

#### ✅ 推荐：SiliconFlow DeepSeek V3
- 完全兼容 OpenAI API
- 支持所有功能（extract、act、observe、agent）
- 性价比高：1M tokens = ¥1（比 GPT-4 便宜 10 倍+）
- 国产最强模型（78.97 分，领先 Claude 4.37 分）

#### ❌ 不推荐：阿里百炼
- API 连接正常，但不兼容 Stagehand 的复杂任务
- 使用 `response_format=json_object` 时必须在 prompt 中包含 "json" 关键词
- Stagehand 内部 prompt 无法控制，导致 schema 验证频繁失败
- 只能用于非常简单的单步任务

### 性能和成本

#### Token 消耗
- Agent 模式天生消耗大量 token（需要多次 LLM 推理）
- Stagehand 的缓存主要是 DOM 结构缓存，不是 LLM 响应缓存
- 重复执行相同任务，token 消耗不会显著降低

#### 优化建议
1. 能用 extract/act 的不用 agent
2. 简化任务描述，拆分复杂任务
3. 限制 agent 步骤数（maxSteps）
4. 使用 DeepSeek V3（最便宜的顶级模型）

### 项目结构决策

**职责边界**:
- 本项目：负责浏览器自动化，返回原始结构化数据
- n8n 工作流：负责后续的数据处理、格式化、业务逻辑

**不添加的功能**:
- 二次调用 LLM 整理结果（应在 n8n 中处理）
- 复杂的数据转换逻辑（保持项目职责单一）

### 框架对比（Stagehand vs browser-use）

**Stagehand**:
- 优点：TypeScript、生产级稳定性、现有项目已搭建完成
- 缺点：Token 消耗较高、v3.0.5 有已知 bug

**browser-use**:
- 优点：Python、3-5x 更快、更好的 token 优化
- 缺点：需要完全重写项目、用户不熟悉 Python

**决策**: 保持使用 Stagehand
- 迁移成本高（完全重写）
- Token 优化主要靠任务设计，不靠框架
- 当前项目稳定可用

---

## 待办事项

- [ ] 监控实际生产环境的 token 消耗
- [ ] 评估是否需要限制单个请求的最大步骤数
- [ ] 考虑添加 token 统计到 API 响应中

---

## 注意事项

### 给未来的 AI 助手
1. **不要修改文件名**：这是固定的开发日志，文件名为 `DEV_LOG.md`
2. **添加而不是替换**：新的开发记录应该追加到文件末尾
3. **保持格式一致**：使用日期分隔，清晰的标题结构
4. **记录重要决策**：不只是技术细节，还要记录"为什么"这样做

### 给开发者
- 所有 workaround 都有详细注释在源码中
- 查看 `TROUBLESHOOTING.md` 了解常见问题
- 查看 `README.md` 了解使用方法
- 查看 `verify-version.md` 了解版本差异分析
