import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { MagicBrowser } from './browser';
import type { BrowserConfig, ExecuteRequest, ExecuteResponse, HealthResponse } from './types';

// 加载环境变量
dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// 跟踪活跃的浏览器实例，用于优雅关闭
const activeBrowsers = new Set<MagicBrowser>();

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

  return config;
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
      url: url || '',
      task: task || '',
      error: 'Missing required parameters: url and task',
    });
    return;
  }

  let browser: MagicBrowser | null = null;

  try {
    // 创建浏览器实例
    const config = createBrowserConfig();
    browser = new MagicBrowser(config);
    activeBrowsers.add(browser);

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
      url,
      task,
      error: error.message || 'Internal server error',
    });
  } finally {
    // 关闭浏览器
    if (browser) {
      activeBrowsers.delete(browser);
      await browser.close();
    }
  }
});

// 提取数据（专用端点）
app.post('/extract', async (req: Request, res: Response) => {
  const { url, task, schema } = req.body;

  if (!url || !task) {
    res.status(400).json({
      success: false,
      error: 'Missing required parameters: url and task',
    });
    return;
  }

  let browser: MagicBrowser | null = null;

  try {
    const config = createBrowserConfig();
    browser = new MagicBrowser(config);
    activeBrowsers.add(browser);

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
      error: error.message || 'Internal server error',
    });
  } finally {
    if (browser) {
      activeBrowsers.delete(browser);
      await browser.close();
    }
  }
});

// 执行操作（专用端点）
app.post('/act', async (req: Request, res: Response) => {
  const { url, task } = req.body;

  if (!url || !task) {
    res.status(400).json({
      success: false,
      error: 'Missing required parameters: url and task',
    });
    return;
  }

  let browser: MagicBrowser | null = null;

  try {
    const config = createBrowserConfig();
    browser = new MagicBrowser(config);
    activeBrowsers.add(browser);

    const result = await browser.execute({
      url,
      task,
      method: 'act',
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Internal server error',
    });
  } finally {
    if (browser) {
      activeBrowsers.delete(browser);
      await browser.close();
    }
  }
});

// 启动服务器
const server = app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🚀 MagicBrowser API 服务已启动');
  console.log('='.repeat(60));
  console.log(`  端口: ${PORT}`);
  console.log(`  环境: ${process.env.BROWSER_ENV || 'LOCAL'}`);
  console.log(`  模型: ${process.env.MODEL_NAME || 'openai/gpt-4o'}`);
  if (process.env.OPENAI_BASE_URL) {
    console.log(`  URL:  ${process.env.OPENAI_BASE_URL}`);
  }
  console.log('='.repeat(60));
  console.log('\n可用端点:');
  console.log(`  GET  http://localhost:${PORT}/health`);
  console.log(`  POST http://localhost:${PORT}/execute`);
  console.log(`  POST http://localhost:${PORT}/extract`);
  console.log(`  POST http://localhost:${PORT}/act`);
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

  // 2. 关闭所有活跃的浏览器实例
  if (activeBrowsers.size > 0) {
    console.log(`⏳ 关闭 ${activeBrowsers.size} 个浏览器实例...`);
    const closePromises = Array.from(activeBrowsers).map(async (browser) => {
      try {
        await browser.close();
      } catch (error) {
        console.error('⚠️  浏览器关闭失败:', error);
      }
    });
    await Promise.all(closePromises);
    console.log('✅ 所有浏览器已关闭');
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
