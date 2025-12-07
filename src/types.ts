/**
 * 响应状态码
 */
export enum ResponseCode {
  SUCCESS = 'SUCCESS',                  // 成功
  BUSY = 'BUSY',                       // 浏览器正忙
  ABORTED = 'ABORTED',                 // 任务被中断
  INVALID_REQUEST = 'INVALID_REQUEST', // 请求参数错误
  BROWSER_ERROR = 'BROWSER_ERROR',     // 浏览器错误
  TASK_FAILED = 'TASK_FAILED',         // 任务执行失败
  INIT_FAILED = 'INIT_FAILED',         // 初始化失败
}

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
  code: ResponseCode;      // 状态码
  message: string;         // 人类可读的消息
  url: string;
  task: string;
  method?: string;
  data?: any;
  executionTime?: number;  // 执行时间（毫秒）
  retryAfter?: number;     // 建议重试时间（秒）
}

/**
 * Profile 配置
 */
export interface ProfileConfig {
  enabled: boolean;           // 是否启用 Profile
  profileDir?: string;        // Profile 目录路径（启用时必填）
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
  profile?: ProfileConfig;    // Profile 配置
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
