/**
 * 任务执行请求
 */
export interface ExecuteRequest {
  url: string;           // 目标网址
  task: string;          // 任务描述
  method?: 'agent' | 'extract' | 'act' | 'observe';  // 执行方法（可选）
  schema?: any;          // Pydantic-like schema（用于 extract）
  maxSteps?: number;     // agent 最大步数
}

/**
 * 任务执行响应
 */
export interface ExecuteResponse {
  success: boolean;
  url: string;
  task: string;
  method?: string;
  data?: any;
  error?: string;
  executionTime?: number;  // 执行时间（毫秒）
}

/**
 * 浏览器配置
 */
export interface BrowserConfig {
  env: 'LOCAL' | 'BROWSERBASE';
  apiKey?: string;
  projectId?: string;
  modelName: string;
  modelApiKey?: string;
  modelClientOptions?: {
    baseURL?: string;
    [key: string]: any;
  };
  headless?: boolean;
  verbose?: number;
  enableCaching?: boolean;
}

/**
 * 健康检查响应
 */
export interface HealthResponse {
  status: 'ok' | 'error';
  version: string;
  timestamp: string;
  config?: {
    env: string;
    model: string;
  };
}
