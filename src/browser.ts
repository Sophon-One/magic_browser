import { Stagehand, AISdkClient } from '@browserbasehq/stagehand';
import { createOpenAI } from '@ai-sdk/openai';
import type { BrowserConfig, ExecuteRequest, ExecuteResponse } from './types';
import { ResponseCode as RC } from './types';
import { spawn } from 'child_process';
import type { ChildProcess } from 'child_process';

/**
 * MagicBrowser 核心类（新架构 v2.0 - 2025-12-07）
 *
 * 架构变更：
 * - Chrome 进程：服务器启动时创建一次，保持运行
 * - Stagehand 实例：每次任务创建独立实例，任务结束 close()
 * - Profile：始终加载在 Chrome 中，登录状态保持
 * - 并发：天然隔离，无冲突风险，无需 Promise.race
 */
export class MagicBrowser {
  private config: BrowserConfig;
  private initialized = false;

  // Chrome 进程（生命周期：跟随服务器）
  private chromeProcess: ChildProcess | null = null;
  private cdpUrl: string = '';  // Chrome CDP WebSocket URL

  // 并发控制（用于拒绝并发，可选）
  private isExecuting = false;

  // 追踪当前正在执行的任务（用于 Chrome 异常退出时立即中断）
  private currentStagehand: Stagehand | null = null;
  private currentTaskAbort: ((error: Error) => void) | null = null;

  constructor(config: BrowserConfig) {
    this.config = config;
  }

  /**
   * 初始化 Chrome 进程（只初始化一次）
   */
  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    // BROWSERBASE 环境：不需要启动本地 Chrome
    if (this.config.env === 'BROWSERBASE') {
      this.initialized = true;
      return;
    }

    // LOCAL 环境：启动 Chrome 进程
    if (this.config.env === 'LOCAL' && this.config.profile?.enabled) {
      if (!this.config.profile.profileDir) {
        throw new Error('Profile is enabled but profileDir is not configured');
      }

      // 解析为绝对路径
      const path = require('path');
      const absoluteProfileDir = path.isAbsolute(this.config.profile.profileDir)
        ? this.config.profile.profileDir
        : path.resolve(process.cwd(), this.config.profile.profileDir);

      // 创建 Profile 目录
      const fs = require('fs');
      if (!fs.existsSync(absoluteProfileDir)) {
        fs.mkdirSync(absoluteProfileDir, { recursive: true });
      }

      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`\n[MagicBrowser] 使用 CDP 方案启动 Chrome (Profile 模式):`);
        console.log(`  Profile 路径: ${absoluteProfileDir}`);
      }

      // 启动 Chrome
      const debugPort = 9223;
      const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

      const chromeArgs = [
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${absoluteProfileDir}`,
        '--remote-allow-origins=*',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-software-rasterizer',
        '--disable-extensions',
        '--disable-background-networking',
        '--safebrowsing-disable-auto-update',
        '--disable-sync',
        '--disable-breakpad',
      ];

      if (this.config.headless) {
        chromeArgs.push('--headless=new');
      }

      console.log(`  正在启动 Chrome...`);

      this.chromeProcess = spawn(chromePath, chromeArgs, {
        detached: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      // 监听进程退出
      this.chromeProcess.on('exit', async (code, signal) => {
        console.log(`[MagicBrowser] Chrome 进程已退出，退出码: ${code}, 信号: ${signal}`);

        // ✅ 立即关闭当前正在执行的 Stagehand 实例
        if (this.currentStagehand) {
          console.log('  ⚠️  检测到正在执行的任务，立即中断...');
          try {
            await this.currentStagehand.close();
            console.log('  ✅ Stagehand 实例已强制关闭');
          } catch (error) {
            // 忽略关闭错误
            console.log('  ⚠️  Stagehand 关闭时出错（忽略）');
          }
          this.currentStagehand = null;
        }

        // ✅ 立即中断当前任务（返回响应给客户端）
        if (this.currentTaskAbort) {
          console.log('  ⚠️  通知任务执行器：浏览器已关闭');
          this.currentTaskAbort(new Error('浏览器异常关闭'));
          this.currentTaskAbort = null;
        }

        this.chromeProcess = null;
        this.cdpUrl = '';
        this.initialized = false;

        if (code !== 0 && code !== null) {
          console.error(`  ❌ Chrome 进程异常退出`);
        } else {
          console.log(`  ℹ️  浏览器已关闭，下次请求将重新初始化`);
        }
      });

      // 捕获错误输出
      if (this.chromeProcess.stderr) {
        this.chromeProcess.stderr.on('data', (data) => {
          const error = data.toString();
          if (this.config.verbose && this.config.verbose > 1) {
            console.error(`  Chrome stderr: ${error}`);
          }
        });
      }

      console.log(`  ✅ Chrome 进程已启动，PID: ${this.chromeProcess.pid}`);
      console.log(`  等待 Chrome 初始化...`);
      await new Promise(resolve => setTimeout(resolve, 2000));

      // 获取 CDP URL
      this.cdpUrl = await this.getCdpUrl(debugPort);

      console.log(`  CDP URL: ${this.cdpUrl}`);
      console.log('[MagicBrowser] Chrome 初始化完成');
      console.log(`  - 环境: ${this.config.env}`);
      console.log(`  - Profile: ${absoluteProfileDir}`);
      console.log('  - Stagehand 实例将在每次任务时创建');

      this.initialized = true;
    } else if (this.config.env === 'LOCAL') {
      throw new Error('LOCAL 环境必须启用 Profile');
    }
  }

  /**
   * 创建 Stagehand 实例（每次任务创建独立实例）
   */
  private async createStagehand(): Promise<Stagehand> {
    const stagehandConfig: any = {
      env: this.config.env,
      headless: this.config.headless ?? false,
      verbose: this.config.verbose ?? 1,
      enableCaching: this.config.enableCaching ?? true,
    };

    // BROWSERBASE 配置
    if (this.config.env === 'BROWSERBASE') {
      if (this.config.apiKey) {
        stagehandConfig.apiKey = this.config.apiKey;
      }
      if (this.config.projectId) {
        stagehandConfig.projectId = this.config.projectId;
      }
    }

    // LOCAL 环境：使用已启动的 Chrome
    if (this.config.env === 'LOCAL' && this.cdpUrl) {
      stagehandConfig.localBrowserLaunchOptions = {
        cdpUrl: this.cdpUrl,
      };
    }

    // 模型配置
    if (this.config.modelName && this.config.modelApiKey) {
      const provider = createOpenAI({
        apiKey: this.config.modelApiKey,
        baseURL: this.config.modelClientOptions?.baseURL,
      });

      const model = provider.chat(this.config.modelName);
      const llmClient = new AISdkClient({ model });

      // Workaround: AISdkClient2 (v3.0.5) 缺少 getLanguageModel 方法
      if (!llmClient.getLanguageModel) {
        (llmClient as any).getLanguageModel = () => model;
      }

      stagehandConfig.llmClient = llmClient;
    } else if (this.config.modelName) {
      stagehandConfig.model = this.config.modelName;
    }

    const stagehand = new Stagehand(stagehandConfig);
    await stagehand.init();

    return stagehand;
  }

  /**
   * 执行任务（新架构 v2.1）
   * - 每次任务创建独立的 Stagehand 实例，任务结束立即 close()
   * - Chrome 异常退出时立即中断当前任务并返回响应
   */
  async execute(request: ExecuteRequest): Promise<ExecuteResponse> {
    const startTime = Date.now();

    // 1. 检查是否繁忙（拒绝并发）
    if (this.isExecuting) {
      return {
        success: false,
        code: RC.BUSY,
        message: '浏览器正忙，已有任务正在执行',
        url: request.url,
        task: request.task,
        retryAfter: 5,
      };
    }

    this.isExecuting = true;

    const result: ExecuteResponse = {
      success: false,
      code: RC.TASK_FAILED,
      message: '',
      url: request.url,
      task: request.task,
      method: request.method,
    };

    let stagehand: Stagehand | null = null;

    // 用 Promise 包装，支持外部中断
    return new Promise<ExecuteResponse>(async (resolve) => {
      // 设置中断处理器
      this.currentTaskAbort = (error: Error) => {
        result.code = RC.BROWSER_ERROR;
        result.message = '浏览器异常关闭，任务无法继续';
        result.executionTime = Date.now() - startTime;

        if (this.config.verbose && this.config.verbose > 0) {
          console.error('[MagicBrowser] 任务被中断:', error.message);
        }

        resolve(result);
      };

      try {
      // 2. 确保 Chrome 已初始化
      if (!this.initialized) {
        if (this.config.verbose && this.config.verbose > 0) {
          console.log('[MagicBrowser] Chrome 未初始化，正在初始化...');
        }
        await this.init();
      }

      // 3. 创建独立的 Stagehand 实例
      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] 创建 Stagehand 实例...');
      }

      stagehand = await this.createStagehand();

      // ✅ 保存当前 Stagehand 引用（用于 Chrome 退出时强制关闭）
      this.currentStagehand = stagehand;

      // 4. 获取页面对象
      const pages = stagehand.context.pages();
      const page = pages[0];

      if (!page) {
        throw new Error('无法获取浏览器页面');
      }

      // 5. 打开网页
      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 打开网页: ${request.url}`);
      }
      await page.goto(request.url);

      // 6. 执行任务
      const method = request.method || this.detectMethod(request.task);
      result.method = method;

      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 执行方法: ${method}`);
        console.log(`[MagicBrowser] 任务: ${request.task}`);
      }

      switch (method) {
        case 'agent':
          result.data = await this.executeAgent(request, stagehand);
          break;
        case 'extract':
          result.data = await this.executeExtract(request, stagehand);
          break;
        case 'act':
          result.data = await this.executeAct(request, stagehand);
          break;
        case 'observe':
          result.data = await this.executeObserve(request, stagehand);
          break;
        default:
          throw new Error(`Unknown method: ${method}`);
      }

      result.success = true;
      result.code = RC.SUCCESS;
      result.message = '任务执行成功';
      result.executionTime = Date.now() - startTime;

      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 任务完成 (${result.executionTime}ms)`);
      }

      resolve(result);

    } catch (error: any) {
      result.code = RC.TASK_FAILED;
      result.message = error.message || String(error);
      result.executionTime = Date.now() - startTime;

      if (this.config.verbose && this.config.verbose > 0) {
        console.error(`[MagicBrowser] 任务失败: ${result.message}`);
        if (error.cause || error.stack) {
          console.error('[MagicBrowser] 详细错误信息:', {
            cause: error.cause,
            response: error.response?.data || error.response,
            stack: error.stack?.split('\n').slice(0, 3).join('\n')
          });
        }
      }

      resolve(result);

    } finally {
      // 7. 清理资源
      this.currentStagehand = null;
      this.currentTaskAbort = null;

      // 关闭 Stagehand 实例（不关闭 Chrome）
      if (stagehand) {
        try {
          await stagehand.close();
          if (this.config.verbose && this.config.verbose > 0) {
            console.log('[MagicBrowser] Stagehand 实例已关闭');
          }
        } catch (error: any) {
          console.error('[MagicBrowser] 关闭 Stagehand 失败:', error.message);
        }
      }

      this.isExecuting = false;
    }
    });
  }

  /**
   * 使用 agent 执行任务（简化版，无 Promise.race）
   */
  private async executeAgent(request: ExecuteRequest, stagehand: Stagehand): Promise<any> {
    try {
      const page = stagehand.context.pages()[0];
      if (!page) {
        throw new Error('Stagehand page not initialized');
      }

      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] 创建 agent 实例...');
      }

      const agent = stagehand.agent();
      const agentResult = await agent.execute(request.task);

      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] Agent 执行完成，步骤数:', agentResult.actions?.length || 0);
      }

      return {
        result: agentResult.message,
        actions: agentResult.actions || [],
        completed: agentResult.completed,
        pageUrl: page.url(),
      };

    } catch (error: any) {
      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] Agent 执行失败:', error.message);
      }

      // Fallback 到 extract
      if (error.message?.includes('Unsupported model') ||
          error.message?.includes('not mapped') ||
          error.message?.includes('No LLM API key')) {
        console.log('[MagicBrowser] Agent 不可用，回退到 extract 方法');
        return await this.executeExtract(request, stagehand);
      }
      throw error;
    }
  }

  /**
   * 使用 extract 提取数据（简化版，无 Promise.race）
   */
  private async executeExtract(request: ExecuteRequest, stagehand: Stagehand): Promise<any> {
    const page = stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const extractOptions: any = {
      page,
    };
    if (request.schema) {
      extractOptions.schema = request.schema;
    }

    const extracted = await stagehand.extract(request.task, extractOptions);

    return {
      extracted,
      pageUrl: page.url(),
    };
  }

  /**
   * 使用 act 执行操作（简化版，无 Promise.race）
   */
  private async executeAct(request: ExecuteRequest, stagehand: Stagehand): Promise<any> {
    const page = stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const actResult = await stagehand.act(request.task, { page });

    return {
      action: actResult,
      pageUrl: page.url(),
    };
  }

  /**
   * 使用 observe 观察元素
   */
  private async executeObserve(request: ExecuteRequest, stagehand: Stagehand): Promise<any> {
    const page = stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const observed = await stagehand.observe(request.task, { page });

    return {
      observed,
      pageUrl: page.url(),
    };
  }

  /**
   * 获取 Chrome 的 CDP WebSocket URL
   */
  private async getCdpUrl(port: number): Promise<string> {
    const maxRetries = 30;
    const retryDelay = 500;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const url = `http://127.0.0.1:${port}/json/version`;
        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json() as any;
          if (data.webSocketDebuggerUrl) {
            return data.webSocketDebuggerUrl;
          }
        }
      } catch (error: any) {
        if (this.config.verbose && this.config.verbose > 1) {
          console.log(`  重试 ${i + 1}/${maxRetries}: ${error.message}`);
        }
      }

      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }

    throw new Error(`无法获取 CDP URL，端口 ${port} 连接超时`);
  }

  /**
   * 简单的方法检测
   */
  private detectMethod(task: string): 'agent' | 'extract' | 'act' | 'observe' {
    const taskLower = task.toLowerCase();

    // 多步骤任务 -> agent
    if (taskLower.includes('then') || taskLower.includes('and then') ||
        taskLower.includes('之后') || taskLower.includes('然后')) {
      return 'agent';
    }

    // 提取数据 -> extract
    if (taskLower.includes('extract') || taskLower.includes('get') ||
        taskLower.includes('提取') || taskLower.includes('获取')) {
      return 'extract';
    }

    // 执行操作 -> act
    if (taskLower.includes('click') || taskLower.includes('type') ||
        taskLower.includes('点击') || taskLower.includes('输入')) {
      return 'act';
    }

    return 'agent';
  }

  /**
   * 关闭浏览器（只关闭 Chrome 进程）
   */
  async close(): Promise<void> {
    if (this.chromeProcess) {
      try {
        this.chromeProcess.kill('SIGTERM');
        if (this.config.verbose && this.config.verbose > 0) {
          console.log('[MagicBrowser] Chrome 进程已关闭');
        }
      } catch (error: any) {
        console.error('[MagicBrowser] 关闭 Chrome 进程失败:', error.message);
      }
      this.chromeProcess = null;
      this.cdpUrl = '';
      this.initialized = false;
    }
  }
}
