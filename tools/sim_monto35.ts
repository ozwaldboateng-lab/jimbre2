// 第35段: 門徒の力。大名をすべてAIにして5年（1560年）。一揆の数・大きさ、法主の檄、居座り、仏敵、本願寺の生き残りを数える
// 使い方: npx esbuild tools/sim_monto35.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_monto35.mjs && node <作業用>/sim_monto35.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { clanCastles, clanKoku } from '../src/engine/state';
const N = +(process.env.SEEDS ?? 6), Y = +(process.env.YEARS ?? 5);
let alive = 0, castles = 0;
const T = { ikki: 0, men: 0, geki: 0, mochi: 0, butteki: 0, take: 0 };
for (let seed = 1; seed <= N; seed++) {
  const s: any = newGame('soma', 'normal', seed, '1560');
  let died = '';
  for (let m = 0; m < Y * 12; m++) {
    if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).find((c) => s.clans[c].alive && c !== 'honganji');
    const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
    for (const e of s.log) if (e.turn === t0) {
      const mm = /門徒が蜂起した（一向一揆 ([\d,]+)人）/.exec(e.text); if (mm) { T.ikki++; T.men += +mm[1].replace(/,/g, ''); }
      if (/檄を飛ばした/.test(e.text)) T.geki++;
      if (/持ちたる城となった/.test(e.text)) T.mochi++;
      if (/仏敵と呼んだ/.test(e.text)) T.butteki++;
      if (/本願寺家が.+を攻略/.test(e.text)) T.take++;
    }
    if (!died && !s.clans.honganji.alive) died = `${s.year}年${s.month}月`;
  }
  const n = s.clans.honganji.alive ? clanCastles(s, 'honganji').length : 0;
  if (n) { alive++; castles += n; }
  const rk = Object.keys(s.clans).filter((c) => s.clans[c].alive).sort((a, b) => clanKoku(s, b) - clanKoku(s, a));
  console.log(`seed${seed}: 本願寺 ${died ? died + 'に滅ぶ' : `城${n}・石高${Math.round(clanKoku(s, 'honganji'))}万石（${rk.indexOf('honganji') + 1}位／${rk.length}家。1位は${s.clans[rk[0]].name}${Math.round(clanKoku(s, rk[0]))}万石）`}`);
}
console.log(`${N}通り×${Y}年: 本願寺が生き残る ${alive}/${N}（城 平均${alive ? (castles / alive).toFixed(1) : 0}）／一揆 ${T.ikki}回（平均${T.ikki ? Math.round(T.men / T.ikki).toLocaleString() : 0}人）／一揆が落とした城 ${T.take}／居座り ${T.mochi}／檄 ${T.geki}／仏敵 ${T.butteki}`);
