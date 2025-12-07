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

## 2025-12-06 - Chrome Profile 登录保持功能

### 完成的功能
- ✅ Chrome Profile 登录状态保持（基于 CDP + child_process 方案）
- ✅ 登录工具 `npm run login`（手动预登录网站）
- ✅ Profile 配置选项（ENABLE_PROFILE, PROFILE_DIR）
- ✅ 单浏览器实例模式（避免 Profile 锁定）

### 遇到的问题及解决方案

#### 问题 8: Stagehand userDataDir 参数完全无效

**现象**:
- 配置了 `userDataDir: './browser-profiles/default'`
- 访问 `chrome://version` 发现实际路径为：`C:\Users\~\AppData\Local\Temp\lighthouse.91678480\Default`

**原因**:
- Stagehand 使用 `chrome-launcher` 启动 Chrome
- chrome-launcher 会创建临时 `lighthouse.*` 目录
- **完全忽略传入的 `userDataDir` 参数**

**尝试方案 1**: 直接使用 chrome-launcher
```typescript
const chrome = await chromeLauncher.launch({
  userDataDir: absoluteProfileDir,
  chromeFlags: ['--remote-debugging-port=0'],  // 随机端口
});
```
- **失败原因**: Windows 环境下 `--remote-debugging-port=0` 不稳定，Chrome 崩溃（Exit code 2147483651）

**尝试方案 2**: chrome-launcher 固定端口
```typescript
chromeFlags: ['--remote-debugging-port=9223']
```
- **失败原因**: chrome-launcher 内部有端口冲突检测，可能自动换端口（出现了 13849 等神秘端口）

**最终解决方案**: 完全绕过 chrome-launcher，使用 Node.js 原生 `child_process.spawn`
```typescript
import { spawn } from 'child_process';

const chromeArgs = [
  `--remote-debugging-port=9223`,
  `--user-data-dir=${absoluteProfileDir}`,
  '--remote-allow-origins=*',
  '--no-first-run',
  '--no-default-browser-check',
];

this.chromeProcess = spawn(chromePath, chromeArgs, {
  detached: false,
  stdio: ['ignore', 'pipe', 'pipe'],
});

// 获取 CDP URL 后让 Stagehand 连接
const cdpUrl = await this.getCdpUrl(9223);
const stagehand = new Stagehand({
  env: 'LOCAL',
  localBrowserLaunchOptions: { cdpUrl },
});
```
- 参考：`src/browser.ts` 第 69-135 行

#### 问题 9: login-tool 与 dev 启动方式不一致导致 Chrome 崩溃

**现象**:
- 直接运行 `npm run dev` 启动正常
- 运行 `npm run login` 登录后，再次运行 `npm run dev` Chrome 立即崩溃
- 错误码：2147483651

**原因**:
最初 `login-tool.ts` 使用 Playwright：
```typescript
// ❌ 错误方式
import { chromium } from 'playwright';
const context = await chromium.launchPersistentContext(profileDir, {
  headless: false,
});
```

而 `browser.ts` 使用 `child_process.spawn`。

**致命问题**: **Playwright 创建的 Profile 格式与原生 Chrome 不兼容**
- Playwright 写入的 Profile 结构与原生 Chrome 不同
- 导致原生 Chrome 启动时检测到格式错误，立即崩溃

**解决方案**: login-tool 改用与 dev **完全相同**的启动方式

- 参考：`src/login-tool.ts` 第 66-82 行

**验证结果**:
- ✅ Profile 完美保存
- ✅ 登录状态 100% 可靠
- ✅ 所有 Stagehand 功能正常

#### 问题 10: --no-sandbox 警告

**现象**: 浏览器顶部显示 "您使用的是不受支持的命令行标记：--no-sandbox"

**解决方案**: 从 `chromeArgs` 移除 `--no-sandbox` 参数
- 参考：`src/browser.ts` 第 73-87 行

### 最终架构

```
MagicBrowser
  ↓ child_process.spawn
Chrome 进程 (--user-data-dir=./browser-profiles/default)
  ↓ CDP WebSocket (ws://127.0.0.1:9223/...)
Stagehand (通过 cdpUrl 连接)
  ↓
AI 自动化 (extract/act/agent)
```

**优势**:
- ✅ Profile 100% 可靠（不依赖 chrome-launcher 等第三方库）
- ✅ 与 Stagehand 完全兼容
- ✅ 所有功能正常工作
- ✅ login-tool 和 dev 使用相同启动方式，避免格式冲突

### 经验教训

1. **优先使用原生方案** - chrome-launcher 等第三方库可能有隐藏限制和不可控行为
2. **启动方式必须统一** - Playwright vs 原生 Chrome Profile 格式不兼容
3. **用户反馈很重要** - "启动方式有差别" 直接定位了根本原因
4. **充分验证** - chrome://version 暴露了 lighthouse 临时目录问题

---

## 2025-12-07 - 架构重大升级：每次任务创建独立 Stagehand 实例

### 完成的功能
- ✅ 彻底解决并发冲突问题
- ✅ 每次任务创建独立 Stagehand 实例
- ✅ 保留 Profile 登录状态（Chrome 进程持续运行）
- ✅ 移除 Promise.race 和 abort 复杂逻辑
- ✅ 架构简化，代码更清晰

### 遇到的问题及解决方案

#### 问题 11: 并发任务冲突（LLM 日志交替出现）

**现象**：
- 任务A被用户中断（浏览器关闭）
- Promise.race 提前返回 ABORTED
- 但 Stagehand 的 LLM 调用还在异步执行
- 任务B到达，`isExecuting` 标志已重置
- 两个任务的 LLM 日志混在一起，操作同一个浏览器页面

**根本原因**：
- 全局共享同一个 Stagehand 实例
- Promise.race 只是"假中断"，没有真正停止 Stagehand
- Stagehand 没有提供原生的 abort/cancel/stop 方法

**验证过程**：
1. 搜索 Stagehand 文档和 GitHub：无中断 API
2. 读取 `index.d.ts` (2166行类型定义)：无 abort 相关方法
3. 确认 Stagehand 不支持细粒度的任务中断

**最终解决方案**：每次任务创建独立 Stagehand 实例

**验证测试**：
创建 `test-stagehand-lifecycle.ts` 验证了关键假设：
- ✅ `stagehand.close()` 不会关闭 Chrome 进程
- ✅ 同一个 CDP URL 可以被多个 Stagehand 实例使用
- ✅ 第二个实例能够正常初始化和工作

**新架构设计**：

```typescript
export class MagicBrowser {
  // Chrome 进程（生命周期：跟随服务器）
  private chromeProcess: ChildProcess | null = null;
  private cdpUrl: string = '';

  // Stagehand 实例：每次任务创建
  // 不再是 private stagehand: Stagehand

  async execute(request: ExecuteRequest) {
    // 1. 创建独立的 Stagehand 实例
    const stagehand = await this.createStagehand();

    try {
      // 2. 执行任务
      const result = await stagehand.act(task);
      return result;
    } finally {
      // 3. 任务结束立即关闭（不关闭 Chrome）
      await stagehand.close();
    }
  }
}
```

**生命周期对比**：

```
旧架构（v1.0）:
服务器启动
  ↓
Chrome 进程启动
  ↓
创建全局 Stagehand 实例  ← 问题：所有任务共享
  ↓
任务A、B、C... 共用同一个实例  ← 并发冲突！

新架构（v2.0）:
服务器启动
  ↓
Chrome 进程启动（保持运行）
  ↓
任务A到达
  ↓
创建 Stagehand 实例A → 执行 → close()
  ↓
任务B到达（与A完全隔离）
  ↓
创建 Stagehand 实例B → 执行 → close()
```

**优势总结**：

1. **✅ 彻底避免并发冲突**
   - 每个任务有自己的 Stagehand 实例
   - 实例之间完全隔离
   - 不需要 `isExecuting` 标志（保留用于可选的并发限制）

2. **✅ 保留登录状态**
   - Chrome 进程始终运行
   - Profile 始终加载在内存中
   - CDP URL 保持有效

3. **✅ 自然的中断机制**
   - 用户关闭浏览器 → Chrome 进程退出 → CDP 断开
   - 当前任务自然失败（CDP 错误）
   - 下次请求会重新初始化 Chrome
   - 不需要 Promise.race 复杂逻辑

4. **✅ 架构简化**
   - 移除 `private stagehand` 全局实例
   - 移除 `abortRequested` 标志
   - 移除所有 Promise.race 代码
   - 移除 abort 检查点逻辑
   - 代码从 650 行降低到 500 行

5. **✅ 资源管理清晰**
   - 每个任务的资源在 `finally` 中释放
   - 不会有资源泄漏
   - 错误处理更简单

**性能影响**：
- 每次任务多了"创建 Stagehand 实例"的开销（约 1-2 秒）
- 但避免了并发冲突导致的任务失败
- 整体更可靠

**代码变更**：
- `src/browser.ts`：完全重写，从 650 行简化到 ~500 行
- 移除：全局 stagehand、abortRequested、所有 Promise.race
- 新增：`createStagehand()` 方法
- 更新：所有 execute 方法签名（接收 stagehand 参数）

### 经验教训

1. **并发问题很隐蔽** - 用户观察到"日志交替"才发现根本原因
2. **测试很重要** - `test-stagehand-lifecycle.ts` 验证了关键假设
3. **简单就是美** - 新架构虽然每次多创建实例，但逻辑更清晰
4. **Stagehand 设计理念** - 设计为"一次性使用"，不是长期持有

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
