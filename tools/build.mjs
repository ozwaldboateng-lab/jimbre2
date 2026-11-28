// ビルド: src/main.ts を1ファイルのHTMLにまとめる
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const res = await build({ entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' });
// 埋め込みの絵（10KBを超えるもの。アーティファクトの一つの版のファイルは511までなので、小さい顔などはページに残す）は、ページの隣の img/ に書き出して道で指す（アーティファクトの大きさの上限16MBのため）。名は中身のハッシュ
rmSync('dist/img', { recursive: true, force: true }); mkdirSync('dist/img', { recursive: true });
let nImg = 0, bImg = 0;
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/data:image\/(webp|png|jpeg|gif);base64,([A-Za-z0-9+/=]{13300,})/g, (_, ext, b64) => {
  const buf = Buffer.from(b64, 'base64'), name = `img/${createHash('sha1').update(buf).digest('hex').slice(0, 20)}.${ext === 'jpeg' ? 'jpg' : ext}`;
  writeFileSync('dist/' + name, buf); nImg++; bImg += buf.length; return name;
});
const css = readFileSync('src/ui/style.css', 'utf8');
const shell = readFileSync('src/ui/shell.html', 'utf8');
const fonts = 'https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@400;600;700&family=Yuji+Syuku&family=Zen+Kaku+Gothic+New:wght@400;500&display=swap';
const fragment = `<title>陣触 二 ― 戦国群雄記</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fonts}">
<style>${css}</style>
${shell}
<script>${js}</script>
`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/jinbure2.html', fragment);
writeFileSync('dist/index.html', `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>${fragment}</body></html>`);
console.log('built', (fragment.length / 1024).toFixed(0) + 'KB', `| img/ ${nImg}枚 ${(bImg / 1048576).toFixed(1)}MB`);
