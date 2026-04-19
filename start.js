// 简单的启动脚本
const path = require('path');

// 设置工作目录
process.chdir(path.join(__dirname, 'server'));

// 动态导入并启动
async function main() {
  try {
    // 导入构建好的文件
    await import('./dist/index.js');
  } catch (e) {
    console.error('启动失败:', e);
    process.exit(1);
  }
}

main();
