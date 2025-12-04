import { Stagehand, AISdkClient } from '@browserbasehq/stagehand';
import { createOpenAI } from '@ai-sdk/openai';
import type { BrowserConfig, ExecuteRequest, ExecuteResponse } from './types';

/**
 * MagicBrowser 核心类
 * 封装 Stagehand 提供统一的浏览器自动化接口
 */
export class MagicBrowser {
  private config: BrowserConfig;
  private stagehand: Stagehand | null = null;
  private initialized = false;

  constructor(config: BrowserConfig) {
    this.config = config;
  }

  /**
   * 初始化 Stagehand
   */
  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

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

    // 模型配置（使用 llmClient 方式绕过 provider 验证）
    if (this.config.modelName && this.config.modelApiKey) {
      // 创建 OpenAI provider（用于 OpenAI 兼容的 API，如 SiliconFlow）
      const provider = createOpenAI({
        apiKey: this.config.modelApiKey,
        baseURL: this.config.modelClientOptions?.baseURL,
        compatibility: 'strict',  // 使用严格的 OpenAI 兼容模式（chat/completions）
      });

      const model = provider.chat(this.config.modelName);

      // 创建 LLM 客户端（使用 .chat() 强制使用 chat/completions API）
      const llmClient = new AISdkClient({
        model,
      });

      // Workaround: AISdkClient2 (v3.0.5) 缺少 getLanguageModel 方法，手动添加
      // 这是 Stagehand 的 bug，agent 需要此方法但 AISdkClient2 没有实现
      // 参考：dist/index.js 第 16193 行的 AISdkClient 有此方法，但导出的是 AISdkClient2
      if (!llmClient.getLanguageModel) {
        (llmClient as any).getLanguageModel = () => model;
      }

      stagehandConfig.llmClient = llmClient;
    } else if (this.config.modelName) {
      // 如果只有模型名，直接传字符串（使用默认配置）
      stagehandConfig.model = this.config.modelName;
    }

    this.stagehand = new Stagehand(stagehandConfig);
    await this.stagehand.init();
    this.initialized = true;

    if (this.config.verbose && this.config.verbose > 0) {
      console.log('[MagicBrowser] 初始化完成');
      console.log(`  - 环境: ${this.config.env}`);
      console.log(`  - 模型: ${this.config.modelName}`);
    }
  }

  /**
   * 执行任务
   */
  async execute(request: ExecuteRequest): Promise<ExecuteResponse> {
    const startTime = Date.now();
    const result: ExecuteResponse = {
      success: false,
      url: request.url,
      task: request.task,
      method: request.method,
    };

    try {
      // 确保已初始化
      if (!this.stagehand) {
        await this.init();
      }

      // 获取页面对象（v3 使用 context.pages()）
      const pages = this.stagehand.context.pages();
      const page = pages[0];

      if (!page) {
        throw new Error('Stagehand page not initialized');
      }

      // 打开网页
      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 打开网页: ${request.url}`);
      }
      await page.goto(request.url);

      // 根据方法执行任务
      const method = request.method || this.detectMethod(request.task);
      result.method = method;

      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 执行方法: ${method}`);
        console.log(`[MagicBrowser] 任务: ${request.task}`);
      }

      switch (method) {
        case 'agent':
          result.data = await this.executeAgent(request);
          break;
        case 'extract':
          result.data = await this.executeExtract(request);
          break;
        case 'act':
          result.data = await this.executeAct(request);
          break;
        case 'observe':
          result.data = await this.executeObserve(request);
          break;
        default:
          throw new Error(`Unknown method: ${method}`);
      }

      result.success = true;
      result.executionTime = Date.now() - startTime;

      if (this.config.verbose && this.config.verbose > 0) {
        console.log(`[MagicBrowser] 任务完成 (${result.executionTime}ms)`);
      }
    } catch (error: any) {
      result.error = error.message || String(error);
      result.executionTime = Date.now() - startTime;

      if (this.config.verbose && this.config.verbose > 0) {
        console.error(`[MagicBrowser] 任务失败: ${result.error}`);
        // 输出完整错误信息用于调试
        if (error.cause || error.stack) {
          console.error('[MagicBrowser] 详细错误信息:', {
            cause: error.cause,
            response: error.response?.data || error.response,
            stack: error.stack?.split('\n').slice(0, 3).join('\n')
          });
        }
      }
    }

    return result;
  }

  /**
   * 使用 agent 执行任务
   */
  private async executeAgent(request: ExecuteRequest): Promise<any> {
    if (!this.stagehand) {
      throw new Error('Stagehand not initialized');
    }

    try {
      // 获取当前页面
      const page = this.stagehand.context.pages()[0];
      if (!page) {
        throw new Error('Stagehand page not initialized');
      }

      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] 创建 agent 实例...');
      }

      const agent = this.stagehand.agent();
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
      // 记录完整错误信息
      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] Agent 执行失败:', error.message);
      }

      // 如果 agent 不支持当前模型或缺少配置，fallback 到 extract
      if (error.message?.includes('Unsupported model') ||
          error.message?.includes('not mapped') ||
          error.message?.includes('No LLM API key')) {
        console.log('[MagicBrowser] Agent 不可用，回退到 extract 方法');
        return await this.executeExtract(request);
      }
      throw error;
    }
  }

  /**
   * 使用 extract 提取数据
   */
  private async executeExtract(request: ExecuteRequest): Promise<any> {
    if (!this.stagehand) {
      throw new Error('Stagehand not initialized');
    }

    // 获取当前页面
    const page = this.stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const extractOptions: any = {
      page,  // v3 需要传递 page 参数
    };
    if (request.schema) {
      extractOptions.schema = request.schema;
    }

    const extracted = await this.stagehand.extract(request.task, extractOptions);

    return {
      extracted,
      pageUrl: page.url(),
    };
  }

  /**
   * 使用 act 执行操作
   */
  private async executeAct(request: ExecuteRequest): Promise<any> {
    if (!this.stagehand) {
      throw new Error('Stagehand not initialized');
    }

    // 获取当前页面
    const page = this.stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const actResult = await this.stagehand.act(request.task, { page });

    return {
      action: actResult,
      pageUrl: page.url(),
    };
  }

  /**
   * 使用 observe 观察元素
   */
  private async executeObserve(request: ExecuteRequest): Promise<any> {
    if (!this.stagehand) {
      throw new Error('Stagehand not initialized');
    }

    // 获取当前页面
    const page = this.stagehand.context.pages()[0];
    if (!page) {
      throw new Error('Stagehand page not initialized');
    }

    const observed = await this.stagehand.observe(request.task, { page });

    return {
      observed,
      pageUrl: page.url(),
    };
  }

  /**
   * 简单的方法检测（可以改进）
   */
  private detectMethod(task: string): 'agent' | 'extract' | 'act' | 'observe' {
    const taskLower = task.toLowerCase();

    // 包含多个步骤的任务 -> agent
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

    // 默认使用 agent（或 extract）
    return 'agent';
  }

  /**
   * 关闭浏览器
   */
  async close(): Promise<void> {
    if (this.stagehand) {
      await this.stagehand.close();
      this.initialized = false;

      if (this.config.verbose && this.config.verbose > 0) {
        console.log('[MagicBrowser] 已关闭');
      }
    }
  }
}
