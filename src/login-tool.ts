import dotenv from 'dotenv';
import { spawn } from 'child_process';
import type { ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

// 加载环境变量
dotenv.config();

// 全局变量用于信号处理
let chromeProcess: ChildProcess | null = null;
let isClosing = false;

/**
 * 登录工具
 * 打开浏览器供用户手动登录，保存登录状态到 Profile
 */
async function loginTool() {
  console.log('='.repeat(60));
  console.log('🔐 MagicBrowser 登录工具');
  console.log('='.repeat(60));

  // 检查配置
  const profileEnabled = process.env.ENABLE_PROFILE === 'true';
  const profileDir = process.env.PROFILE_DIR;

  if (!profileEnabled) {
    console.error('\n❌ 错误: Profile 未启用');
    console.error('\n请在 .env 文件中设置:');
    console.error('  ENABLE_PROFILE=true');
    console.error('  PROFILE_DIR=./browser-profiles/default\n');
    process.exit(1);
  }

  if (!profileDir) {
    console.error('\n❌ 错误: PROFILE_DIR 未设置');
    console.error('\n请在 .env 文件中设置:');
    console.error('  PROFILE_DIR=./browser-profiles/default\n');
    process.exit(1);
  }

  // 解析路径（支持相对路径和绝对路径）
  const resolvedProfileDir = path.isAbsolute(profileDir)
    ? profileDir
    : path.resolve(process.cwd(), profileDir);

  console.log(`\n📁 Profile 路径: ${resolvedProfileDir}`);

  // 创建 Profile 目录（必须先创建，否则 Stagehand 可能忽略）
  if (!fs.existsSync(resolvedProfileDir)) {
    fs.mkdirSync(resolvedProfileDir, { recursive: true });
    console.log(`✅ 创建目录: ${resolvedProfileDir}`);
  } else {
    console.log(`✅ 目录已存在: ${resolvedProfileDir}`);
  }

  console.log('\n🌐 正在启动浏览器...');
  console.log('\n操作步骤:');
  console.log('  1. 浏览器打开后，访问需要登录的网站');
  console.log('  2. 完成登录操作');
  console.log('  3. 登录成功后，按 Ctrl+C 退出');
  console.log('  4. Chrome 会自动保存 Cookie 和登录状态\n');

  try {
    // 使用和 dev 完全相同的启动方式
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const chromeArgs = [
      `--user-data-dir=${resolvedProfileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',  // 直接打开空白页
    ];

    console.log('启动参数:');
    console.log(`  - Chrome 路径: ${chromePath}`);
    console.log(`  - userDataDir: ${resolvedProfileDir}`);
    console.log(`  - 使用 child_process.spawn（与 dev 一致）\n`);

    chromeProcess = spawn(chromePath, chromeArgs, {
      detached: false,
      stdio: 'ignore',
    });

    console.log(`✅ 浏览器已启动，PID: ${chromeProcess.pid}`);
    console.log('💡 Profile 会自动保存到指定目录\n');

    console.log('提示：地址栏输入网址访问需要登录的网站');
    console.log('      或者访问 http://localhost:8888 测试假数据\n');
    console.log('⏳ 等待中... (登录完成后按 Ctrl+C 退出)\n');

    // 阻塞进程，直到被 SIGINT 中断
    await new Promise(() => {});
  } catch (error: any) {
    if (!isClosing) {
      console.error('\n❌ 错误:', error.message);
    }
  }
}

// 处理 Ctrl+C（优雅关闭）
process.on('SIGINT', async () => {
  if (isClosing) {
    return; // 避免重复处理
  }
  isClosing = true;

  console.log('\n\n⏳ 正在关闭浏览器并保存 Profile...');

  const profileDir = process.env.PROFILE_DIR || './browser-profiles/default';
  const resolvedProfileDir = path.isAbsolute(profileDir)
    ? profileDir
    : path.resolve(process.cwd(), profileDir);

  try {
    if (chromeProcess) {
      chromeProcess.kill('SIGTERM');
      console.log('\n✅ Chrome 进程已关闭');
    }

    console.log(`✅ Profile 已保存到: ${resolvedProfileDir}\n`);
  } catch (error: any) {
    console.error('关闭错误:', error.message);
  }

  process.exit(0);
});

// 启动
loginTool()
  .then(() => {
    // 正常结束
    if (!isClosing) {
      console.log('\n✅ 工具已退出\n');
      process.exit(0);
    }
  })
  .catch((error) => {
    if (!isClosing) {
      console.error('\n❌ 启动失败:', error.message);
      process.exit(1);
    }
  });
