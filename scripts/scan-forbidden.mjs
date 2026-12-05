#!/usr/bin/env node
// 扫描旧作品名与禁用词；命中即 exit 1，无命中输出 clean。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FORBIDDEN = [
  'SectionLab',
  'MathPlayground',
  'ExamFlow',
  'Model Inspector',
  '卡坦',
  '数独扫雷',
  '不烧心',
  'BOJI',
  '墨库',
  'Moku',
  '永昼',
  '圈养羊饭',
  '极寒掩体',
  '坠星祭',
  'QQ Agent',
  '蓝牙小车',
  '战力推演',
  'FAV·VAULT',
  'AI 背单词',
  'AI背单词',
  '三国杀',
  '我叫MT',
  'Haste',
  '打怪升级',
  'GitHub 热门推送',
  '落音',
  'PianoFall',
  'Figma',
  'AI-Analog-Lab',
  '夏老师',
  '桌面人物',
];

const TARGETS = ['src', 'README.md', 'dist-single', 'docs/post.md', 'docs/decision.md', 'docs/decisions.md'];

function walk(path, files) {
  const st = statSync(path);
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      walk(join(path, entry), files);
    }
  } else {
    files.push(path);
  }
}

const files = [];
for (const target of TARGETS) {
  if (existsSync(target)) walk(target, files);
}

const hits = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const word of FORBIDDEN) {
    if (text.includes(word)) hits.push(`${file}: ${word}`);
  }
}

if (hits.length > 0) {
  console.log('FORBIDDEN_HIT');
  for (const h of hits) console.log(h);
  process.exit(1);
}

console.log('clean');
process.exit(0);
