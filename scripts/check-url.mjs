#!/usr/bin/env node
// 用法：node scripts/check-url.mjs <url>
// 检查状态码、content-type、字节数、耗时，并确认 HTML 含「梁鉴」；输出一行 JSON。
const url = process.argv[2];
if (!url) {
  console.error('用法：node scripts/check-url.mjs <url>');
  process.exit(2);
}

const started = Date.now();
try {
  const res = await fetch(url);
  const text = await res.text();
  const out = {
    url,
    status: res.status,
    contentType: res.headers.get('content-type') ?? '',
    bytes: Buffer.byteLength(text),
    ms: Date.now() - started,
    hasTitle: text.includes('梁鉴'),
  };
  console.log(JSON.stringify(out));
  process.exitCode = res.ok && out.hasTitle ? 0 : 1;
} catch (err) {
  console.log(JSON.stringify({ url, error: String(err), ms: Date.now() - started }));
  process.exitCode = 1;
}
