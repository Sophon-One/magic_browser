import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { MagicBrowser } from './browser';
import type { BrowserConfig, ExecuteRequest, ExecuteResponse, HealthResponse } from './types';
import { ResponseCode } from './types';

// 加载环境变量
dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
// 获取 HOST 变量，如果没有设置则默认用 '0.0.0.0' (为了 Docker 必须用这个)
const HOST = process.env.HOST || '0.0.0.0';

// 全局浏览器实例（单实例模式）
let globalBrowser: MagicBrowser | null = null;

// 中间件
app.use(cors());
app.use(express.json());

// 创建浏览器配置
function createBrowserConfig(): BrowserConfig {
  const config: BrowserConfig = {
    env: (process.env.BROWSER_ENV as 'LOCAL' | 'BROWSERBASE') || 'LOCAL',
    modelName: process.env.MODEL_NAME || 'openai/gpt-4o',
    headless: process.env.HEADLESS === 'true',
    verbose: parseInt(process.env.VERBOSE || '1', 10),
    enableCaching: process.env.ENABLE_CACHING !== 'false',
  };

  // BROWSERBASE 配置
  if (config.env === 'BROWSERBASE') {
    config.apiKey = process.env.BROWSERBASE_API_KEY;
    config.projectId = process.env.BROWSERBASE_PROJECT_ID;
  }

  // 模型配置
  if (process.env.OPENAI_API_KEY) {
    config.modelApiKey = process.env.OPENAI_API_KEY;
  }

  if (process.env.OPENAI_BASE_URL) {
    config.modelClientOptions = {
      baseURL: process.env.OPENAI_BASE_URL,
    };
  }

  // Profile 配置
  if (process.env.ENABLE_PROFILE === 'true') {
    config.profile = {
      enabled: true,
      profileDir: process.env.PROFILE_DIR,
    };
  }

  return config;
}

// 获取或初始化全局浏览器实例
async function getBrowser(): Promise<MagicBrowser> {
  if (!globalBrowser) {
    const config = createBrowserConfig();
    globalBrowser = new MagicBrowser(config);
    await globalBrowser.init();
    console.log('✅ 全局浏览器实例已初始化');
  }
  return globalBrowser;
}

// 健康检查
app.get('/health', (req: Request, res: Response<HealthResponse>) => {
  const response: HealthResponse = {
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    config: {
      env: process.env.BROWSER_ENV || 'LOCAL',
      model: process.env.MODEL_NAME || 'openai/gpt-4o',
    },
  };
  res.json(response);
});

// 执行任务
app.post('/execute', async (req: Request<{}, {}, ExecuteRequest>, res: Response<ExecuteResponse>) => {
  const { url, task, method, schema, maxSteps } = req.body;

  // 参数验证
  if (!url || !task) {
    res.status(400).json({
      success: false,
      code: ResponseCode.INVALID_REQUEST,
      message: 'Missing required parameters: url and task',
      url: url || '',
      task: task || '',
    });
    return;
  }

  try {
    // 使用全局浏览器实例
    const browser = await getBrowser();

    // 执行任务
    const result = await browser.execute({
      url,
      task,
      method,
      schema,
      maxSteps,
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: ResponseCode.BROWSER_ERROR,
      message: error.message || 'Internal server error',
      url,
      task,
    });
  }
});

// 提取数据（专用端点）
app.post('/extract', async (req: Request, res: Response) => {
  const { url, task, schema } = req.body;

  if (!url || !task) {
    res.status(400).json({
      success: false,
      code: ResponseCode.INVALID_REQUEST,
      message: 'Missing required parameters: url and task',
      url: url || '',
      task: task || '',
    });
    return;
  }

  try {
    const browser = await getBrowser();

    const result = await browser.execute({
      url,
      task,
      method: 'extract',
      schema,
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: ResponseCode.BROWSER_ERROR,
      message: error.message || 'Internal server error',
      url,
      task,
    });
  }
});

// 执行操作（专用端点）
app.post('/act', async (req: Request, res: Response) => {
  const { url, task } = req.body;

  if (!url || !task) {
    res.status(400).json({
      success: false,
      code: ResponseCode.INVALID_REQUEST,
      message: 'Missing required parameters: url and task',
      url: url || '',
      task: task || '',
    });
    return;
  }

  try {
    const browser = await getBrowser();

    const result = await browser.execute({
      url,
      task,
      method: 'act',
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: ResponseCode.BROWSER_ERROR,
      message: error.message || 'Internal server error',
      url,
      task,
    });
  }
});

// 启动服务器
const server = app.listen(PORT,HOST, () => {
  console.log('='.repeat(60));
  console.log('🚀 MagicBrowser API 服务已启动');
  console.log('='.repeat(60));
  console.log(`  端口: ${PORT}`);
  console.log(`  环境: ${process.env.BROWSER_ENV || 'LOCAL'}`);
  console.log(`  模型: ${process.env.MODEL_NAME || 'openai/gpt-4o'}`);
  if (process.env.OPENAI_BASE_URL) {
    console.log(`  URL:  ${process.env.OPENAI_BASE_URL}`);
  }
  if (process.env.ENABLE_PROFILE === 'true') {
    console.log(`  Profile: ${process.env.PROFILE_DIR || '未设置'}`);
  }
  console.log('='.repeat(60));
  console.log('\n可用端点:');
  console.log(`  GET  http://localhost:${PORT}/health`);
  console.log(`  POST http://localhost:${PORT}/execute`);
  console.log(`  POST http://localhost:${PORT}/extract`);
  console.log(`  POST http://localhost:${PORT}/act`);
  console.log('\n提示:');
  console.log('  - 浏览器实例在首次请求时初始化');
  console.log('  - 使用单实例模式，所有请求共享同一浏览器');
  if (process.env.ENABLE_PROFILE === 'true') {
    console.log('  - Profile 已启用，登录状态将保持');
  }
  console.log('\n按 Ctrl+C 停止服务\n');
});

// 端口被占用时的错误处理
server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error('❌ 错误: 端口被占用');
    console.error(`\n端口 ${PORT} 已被其他程序占用。\n`);
    console.error('解决方法：');
    console.error('  1. 查找占用端口的进程：');
    console.error(`     netstat -ano | findstr :${PORT}`);
    console.error('  2. 杀死占用端口的进程：');
    console.error('     taskkill /PID <进程ID> /F');
    console.error('  3. 或者修改 .env 中的 PORT 为其他端口\n');
    process.exit(1);
  } else {
    console.error('❌ 服务器启动失败:', error.message);
    process.exit(1);
  }
});

// 优雅关闭
const gracefulShutdown = async () => {
  console.log('\n\n⏳ 正在关闭服务器...');

  // 1. 停止接受新的连接
  server.close(() => {
    console.log('✅ HTTP 服务器已关闭');
  });

  // 2. 关闭全局浏览器实例
  if (globalBrowser) {
    console.log('⏳ 关闭浏览器实例...');
    try {
      await globalBrowser.close();
      console.log('✅ 浏览器已关闭');
    } catch (error) {
      console.error('⚠️  浏览器关闭失败:', error);
    }
  }

  console.log('✅ 服务完全关闭');
  process.exit(0);
};

// 监听终止信号
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// 超时保护：如果 5 秒后还没完全关闭，强制退出
process.on('SIGINT', () => {
  setTimeout(() => {
    console.error('\n⚠️  关闭超时，强制退出...');
    process.exit(1);
  }, 5000).unref(); // unref 让定时器不阻塞进程退出
});
