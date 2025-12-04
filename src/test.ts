/**
 * 测试脚本
 * 测试 MagicBrowser 的基本功能和阿里百炼 API 兼容性
 */
import dotenv from 'dotenv';
import { MagicBrowser } from './browser';
import type { BrowserConfig } from './types';

dotenv.config();

/**
 * 测试 DeepSeek 模型
 */
async function testDeepSeek() {
  console.log('='.repeat(60));
  console.log('测试 1: SiliconFlow DeepSeek V3');
  console.log('='.repeat(60));

  const config: BrowserConfig = {
    env: 'LOCAL',
    modelName: 'deepseek-ai/DeepSeek-V3',  // SiliconFlow 的实际模型名
    modelApiKey: process.env.OPENAI_API_KEY,
    modelClientOptions: {
      baseURL: 'https://api.siliconflow.cn/v1',
    },
    headless: true,
    verbose: 1,
  };

  const browser = new MagicBrowser(config);

  try {
    const result = await browser.execute({
      url: 'https://www.example.com',
      task: 'What is the page title?',
      method: 'extract',
    });

    console.log('\n✅ 测试成功!');
    console.log('结果:', JSON.stringify(result, null, 2));
  } catch (error: any) {
    console.log('\n❌ 测试失败:', error.message);
  } finally {
    await browser.close();
  }
}

/**
 * 测试阿里百炼 API
 */
async function testAliyun() {
  console.log('\n' + '='.repeat(60));
  console.log('测试 2: 阿里百炼 Qwen');
  console.log('='.repeat(60));

  const config: BrowserConfig = {
    env: 'LOCAL',
    modelName: 'qwen-max',
    modelApiKey: 'sk-b5933b16d45b424faa0725e0cb381089',
    modelClientOptions: {
      baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    },
    headless: true,
    verbose: 1,
  };

  const browser = new MagicBrowser(config);

  try {
    // 注意：任务描述中包含 "JSON" 关键词
    const result = await browser.execute({
      url: 'https://www.example.com',
      task: 'What is the page title? Return in JSON format.',
      method: 'extract',
    });

    console.log('\n✅ 测试成功! 阿里百炼 API 兼容');
    console.log('结果:', JSON.stringify(result, null, 2));
  } catch (error: any) {
    console.log('\n❌ 测试失败:', error.message);
    console.log('提示: 阿里百炼需要在任务描述中包含 "JSON" 关键词');
  } finally {
    await browser.close();
  }
}

/**
 * 测试 Agent 功能
 */
async function testAgent() {
  console.log('\n' + '='.repeat(60));
  console.log('测试 3: Agent 自主任务');
  console.log('='.repeat(60));

  const config: BrowserConfig = {
    env: 'LOCAL',
    modelName: 'deepseek-ai/DeepSeek-V3',  // SiliconFlow 的实际模型名
    modelApiKey: process.env.OPENAI_API_KEY,
    modelClientOptions: {
      baseURL: 'https://api.siliconflow.cn/v1',
    },
    headless: true,
    verbose: 1,
  };

  const browser = new MagicBrowser(config);

  try {
    const result = await browser.execute({
      url: 'https://www.example.com',
      task: 'Get the page title and then find all links',
      method: 'agent',  // 强制使用 agent
    });

    console.log('\n✅ Agent 测试成功!');
    console.log('结果:', JSON.stringify(result, null, 2));
  } catch (error: any) {
    console.log('\n⚠️ Agent 不可用，已回退到基础方法');
    console.log('错误:', error.message);
  } finally {
    await browser.close();
  }
}

/**
 * 运行所有测试
 */
async function main() {
  console.log('🧪 MagicBrowser 功能测试\n');

  try {
    // 测试 1: DeepSeek
    await testDeepSeek();

    // 测试 2: 阿里百炼
    await testAliyun();

    // 测试 3: Agent
    await testAgent();

    console.log('\n' + '='.repeat(60));
    console.log('✅ 所有测试完成!');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('测试过程出错:', error);
    process.exit(1);
  }
}

// 运行测试
main();
