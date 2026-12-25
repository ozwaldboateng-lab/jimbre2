// 第33段: 攻略の命の城は「隣の城」だけ（自家の領と境を接する他家の城）。家ごとに、前の選び方（まっすぐの距離）と今の選び方を比べる
// 使い方: npx esbuild tools/sim_tonari33.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_tonari33.mjs && node <作業用>/sim_tonari33.mjs
import { newGame } from '../src/engine/setup';
import { frontSteps, pickKouryaku, KOURYAKU, marginOf, nearOwn } from '../src/engine/kouryaku';
import { hexDist } from '../src/engine/map';
import { clanCastles, hostile } from '../src/engine/state';
let withOld = 0, n = 0, oldBad = 0, newBad = 0, none = 0;
const ex: string[] = [];
for (const sc of ['1560', '1572', '1582']) {
  const s: any = newGame('oda', 'normal', 1, sc);
  for (const clan of Object.keys(s.clans).filter((c) => s.clans[c].alive)) {
    for (const home of clanCastles(s, clan)) {
      const from = [home];
      const foes = s.castles.filter((c: any) => c.owner && hostile(s, clan, c.owner));
      const front = frontSteps(s, clan, from);
      /* 前の選び方（第十六弾の pickKouryaku そのまま）: まっすぐの距離で8里まで、余裕×狙う家×迫る味方÷道のり。兵は城兵の3倍 */
      const power = Math.max(1000, home.garrison * 3), tg = s.clans[clan].target;
      let old: any = null, bs = 0;
      for (const c of foes) { const d = hexDist(home.hex, c.hex); if (d > KOURYAKU.RANGE) continue; const m = marginOf(s, clan, c, power); if (m < KOURYAKU.REACH) continue; const sc0 = Math.min(3, m) * (c.owner === tg ? KOURYAKU.FOCUS : 1) * (nearOwn(s, clan, c) > 0 ? KOURYAKU.FOCUS : 1) / (1 + d / KOURYAKU.FAR); if (sc0 > bs) { bs = sc0; old = c; } }
      const now = pickKouryaku(s, clan, foes, power, from);
      n++;
      if (old && !front.has(old.i)) { oldBad++; if (ex.length < 8) ex.push(`${sc} ${s.clans[clan].name}家の${home.name}から: 前は${old.name}（${s.clans[old.owner].name}家。間に他家の領）→ 今は${now ? now.name : 'なし'}`); }
      if (now && !front.has(now.i)) newBad++;
      if (!now) none++;
      if (old) withOld++;
    }
  }
}
console.log(ex.join('\n'));
console.log(`城${n}か所から（前の選び方で目標が出たのは${withOld}か所）: そのうち隣でない城 ${oldBad}（${Math.round((oldBad / Math.max(1, withOld)) * 100)}%）／ 今 ${newBad} ／ 今は目標なし ${none}`);
{ /* 遊び手の見た例: 桶狭間（1560年）の島津家の内城から平戸 */
  const s: any = newGame('shimazu', 'normal', 1, '1560');
  const home = s.castles.find((c: any) => c.name === '内城'), hira = s.castles.find((c: any) => c.name === '平戸');
  const f = frontSteps(s, 'shimazu', [home]);
  console.log(`内城の隣の城: ${[...f.keys()].map((i) => s.castles[i].name).join('・')}`);
  if (f.has(hira.i)) newBad++;
}
console.log(newBad ? 'NG' : 'OK');
