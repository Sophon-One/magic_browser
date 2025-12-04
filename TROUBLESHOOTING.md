# 常见问题排查

## 🔴 端口被占用 (EADDRINUSE)

### 错误信息
```
Error: listen EADDRINUSE: address already in use :::3000
```

### 解决方法

#### 方法 1：使用自动化脚本（推荐）
```powershell
.\kill-port.ps1
```

#### 方法 2：手动查找并杀死进程
```powershell
# 1. 查找占用 3000 端口的进程
netstat -ano | findstr :3000

# 2. 记录 PID（最后一列的数字）
# 例如：TCP  0.0.0.0:3000  0.0.0.0:0  LISTENING  12345
#                                                   ↑ PID

# 3. 杀死进程
taskkill /PID 12345 /F
```

#### 方法 3：PowerShell 一行命令
```powershell
Get-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess | Stop-Process -Force
```

#### 方法 4：更换端口
编辑 `.env` 文件：
```env
PORT=3001  # 改为其他端口
```

---

## 🔄 修改 .env 后不生效

### 原因
环境变量在服务启动时加载，修改后需要重启。

### 解决方法
1. 按 `Ctrl+C` 停止服务
2. 再次运行 `npm run dev`

### 流程说明
```
启动服务 → 读取 .env → 保存到内存 → 服务运行
                                      ↓
修改 .env → 不影响内存 ← 需要重启才能重新读取
```

---

## 🚀 优雅启动/停止服务

### 启动服务
```powershell
npm run dev
```

### 停止服务（推荐方式）
**按 `Ctrl+C`** - 触发优雅关闭，会看到：
```
⏳ 正在关闭服务器...
✅ 服务器已关闭
```

### 强制停止（不推荐）
如果 `Ctrl+C` 不起作用：
1. 关闭终端窗口
2. 使用 `kill-port.ps1` 脚本
3. 任务管理器中结束 node.exe 进程

---

## ⚠️ 启动失败但无错误信息

### 可能原因
- 端口已被占用（静默失败）
- 环境变量配置错误
- 依赖包缺失

### 检查步骤
```powershell
# 1. 检查端口是否被占用
netstat -ano | findstr :3000

# 2. 检查环境变量
cat .env

# 3. 重新安装依赖
npm install

# 4. 查看详细日志
npm run dev
```

---

## 🔧 服务启动慢

### 可能原因
- 首次启动需要加载 Playwright 浏览器
- 模型初始化较慢

### 正常启动时间
- 首次启动：5-10 秒
- 后续启动：2-5 秒

### 如果超过 30 秒
1. 检查网络连接（是否能访问 API）
2. 查看是否有错误日志
3. 尝试重启服务

---

## 🌐 API 请求超时

### 可能原因
1. 任务太复杂（Agent 执行时间长）
2. 网络问题（无法访问目标网站）
3. LLM API 响应慢

### 解决方法

#### 设置超时时间（客户端）
```powershell
# PowerShell
Invoke-RestMethod -TimeoutSec 120 ...

# curl
curl --max-time 120 ...
```

#### 简化任务
```json
# ❌ 太复杂
{
  "task": "搜索商品，对比价格，找到最便宜的并加入购物车"
}

# ✅ 拆分任务
{
  "task": "搜索商品并提取前5个结果的价格"
}
```

---

## 📝 测试相关问题

### 运行测试报错
```powershell
# 如果测试失败，确保服务已启动
npm run dev  # 终端 1
npm test     # 终端 2（新开）
```

### PowerShell 执行策略限制
```powershell
# 如果无法运行 .ps1 脚本
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned

# 或者临时绕过
powershell -ExecutionPolicy Bypass -File .\test-api.ps1
```

---

## 🔤 中文乱码

### 现象
日志中的中文显示为乱码：
```
[INFO] reasoning: 鐜板湪鎴戦渶瑕佺偣鍑绘悳绱㈡寜閽€?
```

### 原因
PowerShell 默认编码不是 UTF-8，与 Node.js 输出不匹配。

### 解决方法

#### 方法 1：使用启动脚本（推荐）
```powershell
.\start.ps1  # 自动配置 UTF-8 并启动
```

#### 方法 2：手动设置编码
```powershell
# 在启动服务前运行
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001

# 然后启动
npm run dev
```

#### 方法 3：永久修改 PowerShell
```powershell
# 编辑 PowerShell 配置
notepad $PROFILE

# 添加以下内容并保存：
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null
```

#### 方法 4：降低日志级别
如果只是 Stagehand 内部日志乱码，可以在 `.env` 中设置：
```env
VERBOSE=0  # 只显示关键信息
```

---

## 🐛 其他问题

### 浏览器未安装
```
Error: Executable doesn't exist at ...
```
**解决**：
```powershell
npx playwright install chromium
```

### 依赖版本冲突
```powershell
# 清除并重新安装
rm -r node_modules
rm package-lock.json
npm install
```

### 模型 API 错误
检查 `.env` 配置：
```env
OPENAI_API_KEY=sk-...        # API key 是否正确
OPENAI_BASE_URL=https://...  # 域名是否正确（.cn vs .com）
MODEL_NAME=deepseek-ai/...   # 模型名称是否正确
```

---

## 📞 需要帮助？

1. 查看详细日志：设置 `VERBOSE=2` in `.env`
2. 查看项目文档：`README.md`
3. 查看代码注释：所有 workaround 都有详细说明
