// 第32段: 主人公の子の能力。父の統率ごとに子を千人振って、平均・上位・父を超える割合を出す（直す前の式と比べる）
// 使い方: npx esbuild tools/sim_kodakara32.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kodakara32.mjs && node <作業用>/sim_kodakara32.mjs
import { newGame } from '../src/engine/setup';
import { kidStat } from '../src/engine/family';
import * as R from '../src/engine/rules';
import { rand } from '../src/engine/state';
const s: any = newGame('oda', 'normal', 1, '1560');
const old = (v: number) => Math.max(R.STAT_FLOOR, Math.min(90, Math.round(v * 0.75 + rand(s) * 20)));
for (const f of [96, 80, 64, 50, 35]) {
  const a = Array.from({ length: 1000 }, () => kidStat(s, f, 'lea')).sort((x, y) => x - y);
  const b = Array.from({ length: 1000 }, () => old(f)).sort((x, y) => x - y);
  const show = (v: number[]) => `平均${(v.reduce((x, y) => x + y, 0) / v.length).toFixed(0)} 上位1割${v[900]} 父以上${Math.round((v.filter((x) => x >= f).length / v.length) * 100)}%`;
  console.log(`父の統率${f}: 新 ${show(a)} ／ 旧 ${show(b)}`);
}
