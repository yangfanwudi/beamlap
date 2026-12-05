#!/usr/bin/env node
// 用求解器输出生成 docs/selftest.md（不手写数字）。
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { solve } = await server.ssrLoadModule('/src/solver.ts');
  const { PRESETS } = await server.ssrLoadModule('/src/data/presets.ts');
  const { judgeAnswer, tensionSide } = await server.ssrLoadModule('/src/predict/judge.ts');
  const { pickQuestion } = await server.ssrLoadModule('/src/predict/quiz.ts');

  const rows = [];
  for (const preset of PRESETS) {
    const result = solve(preset.beam);
    if (!preset.quizzable) {
      rows.push(
        `| \`${preset.id}\` | — | 只演示，不出题 | — | — |`,
      );
      continue;
    }
    const q1 = pickQuestion(preset.beam, result, 'Q1');
    const v1 = judgeAnswer('Q1', { kind: 'Q1', x: result.maxAbsM.x }, result);
    rows.push(
      `| \`${preset.id}\` | Q1 | x = ${result.maxAbsM.x.toFixed(2)} m | ${v1.correct ? 'true' : 'false'} | ${v1.correct ? '一致' : '不一致'} |`,
    );
    const q2 = pickQuestion(preset.beam, result, 'Q2');
    const side = tensionSide(result.maxAbsM.signed);
    const v2 = judgeAnswer('Q2', { kind: 'Q2', side }, result);
    rows.push(
      `| \`${preset.id}\` | Q2 | ${side === 'top' ? '上侧' : '下侧'}（M = ${result.maxAbsM.signed.toFixed(2)} kN·m） | ${v2.correct ? 'true' : 'false'} | ${v2.correct ? '一致' : '不一致'} |`,
    );
    if (!q1 || !q2) rows.push(`| \`${preset.id}\` | 备注 | 出题为 null（并列最优或 |M| 过小） | — | — |`);
  }

  const md = `# 自测表（由求解器生成）

> 生成命令：\`node scripts/gen-selftest.mjs\`。数字全部来自求解器输出，不手写。

| preset | 题 | 正确答案 | 判定函数返回 | 是否一致 |
|---|---|---|---|---|
${rows.join('\n')}
`;
  writeFileSync('docs/selftest.md', md, 'utf8');
  console.log('已生成 docs/selftest.md');
} finally {
  await server.close();
}
