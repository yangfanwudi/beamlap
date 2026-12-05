import { existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist-single';
const from = join(dir, 'index.html');
const to = join(dir, 'beamlap.html');

if (!existsSync(from)) {
  console.error('未找到 dist-single/index.html，单文件构建可能失败');
  process.exit(1);
}

renameSync(from, to);
console.log(`单文件已生成：${to}`);
