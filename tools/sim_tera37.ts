// 第37段: 大寺。始めの寺の城（僧兵・守り）、シナリオごとの焼け跡、焼き討ちの決まり（金・威信・治安・仏法の敵・宗旨）、
// 寄進と檀越、根来衆、AIだけで10年（1560年）回して寺がいつ焼かれるか
// 使い方: npx esbuild tools/sim_tera37.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_tera37.mjs && node <作業用>/sim_tera37.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { captureCastle } from '../src/engine/ops';
import { meibun } from '../src/engine/bakufu';
import { castleShu } from '../src/engine/shushi';
import { favorOf, isHoteki, kishin, teraAlive, teraChian } from '../src/engine/tera';
import { bandOk } from '../src/engine/doin';
import { castleDef, garrisonMax } from '../src/engine/state';
const ng: string[] = [];
const ck = (ok: boolean, m: string) => { if (!ok) ng.push(m); console.log(`${ok ? 'OK' : 'NG'} ${m}`); };
{
  const s: any = newGame('oda', 'normal', 1, '1560');
  const h = s.castles.find((c: any) => c.id === 'hieizan'), k = s.castles.find((c: any) => c.id === 'koyasan'), n = s.castles.find((c: any) => c.id === 'negoro');
  console.log(`1560: 延暦寺 城兵${h.garrison}（上限${garrisonMax(h)}・守り×${castleDef(h).toFixed(2)}）、高野山 ${k.garrison}、根来寺 ${n.garrison}`);
  ck(h.tera === 'hieizan' && k.tera === 'koyasan' && n.tera === 'negoro', '1560年は三つの寺が健在');
  // 寄進と檀越
  s.clans.oda.gold = 1e5;
  const kan = s.castles.find((c: any) => c.id === 'kannonji'); captureCastle(s, kan, 'oda');
  for (let i = 0; i < 2; i++) { kishin(s, 'oda', 'hieizan'); s.turn += 3; }
  ck(favorOf(s, 'hieizan', 'oda') === 80, `寄進2度で好み80（${favorOf(s, 'hieizan', 'oda')}）`);
  ck(teraChian(s, kan).some(([l]) => /延暦寺の檀越/.test(l)), `観音寺城（天台${Math.round(castleShu(kan).tendai)}%）に檀越の治安`);
  ck(!bandOk(s, 'oda', 'negoro'), '根来寺の好み50では根来衆は雇えない');
  for (let i = 0; i < 1; i++) { kishin(s, 'oda', 'negoro'); s.turn += 3; }
  ck(bandOk(s, 'oda', 'negoro'), `根来寺の好み${favorOf(s, 'negoro', 'oda')}で根来衆を雇える`);
  // 焼き討ち
  const g0 = s.clans.oda.gold, p0 = s.clans.oda.prestige, t0 = Math.round(castleShu(kan).tendai), c0 = kan.chian;
  captureCastle(s, h, 'oda');
  ck(!teraAlive(s, 'hieizan') && !h.tera, '延暦寺を落とすと焼け跡に');
  ck(s.clans.oda.gold - g0 === 15000, `金+${s.clans.oda.gold - g0}`);
  ck(p0 - s.clans.oda.prestige === 15 - 3, `威信−${p0 - s.clans.oda.prestige}（焼き討ち−15、城を落とした+3）`);
  ck(Math.round(castleShu(kan).tendai) === Math.round(t0 / 2), `近江の天台 ${t0}%→${Math.round(castleShu(kan).tendai)}%`);
  ck(c0 - kan.chian >= 10, `観音寺城の治安 ${c0}→${kan.chian}`);
  ck(isHoteki(s, 'oda') && meibun(s, 'takeda', 'oda').reasons.includes('仏法の敵'), '織田は仏法の敵。武田に攻める名分');
  ck(favorOf(s, 'koyasan', 'oda') === 0 && !bandOk(s, 'oda', 'negoro'), 'ほかの寺の好みも0、根来衆は雇えない');
}
for (const [sc, burned] of [['1572', ['hieizan']], ['1582', ['hieizan']], ['1600', ['hieizan', 'negoro']]] as [string, string[]][]) {
  const s: any = newGame(sc === '1600' ? 'matsudaira' : 'oda', 'normal', 1, sc);
  const st = ['hieizan', 'koyasan', 'negoro'].map((id) => `${id}:${teraAlive(s, id) ? '健在' : '焼け跡'}`).join(' ');
  ck(['hieizan', 'koyasan', 'negoro'].every((id) => teraAlive(s, id) === !burned.includes(id)), `${sc}年 ${st}`);
}
{ /* AIだけで10年 */
  const N = +(process.env.SEEDS ?? 3);
  for (let seed = 1; seed <= N; seed++) {
    const s: any = newGame('soma', 'normal', seed, '1560'); const ev: string[] = [];
    for (let m = 0; m < 120; m++) {
      if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).find((c) => s.clans[c].alive);
      const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
      for (const e of s.log) if (e.turn === t0 && /焼き討ちにした。堂塔/.test(e.text)) ev.push(`${s.year}年 ${e.text.slice(0, 22)}`);
    }
    console.log(`seed${seed}: ${ev.join(' / ') || '寺は焼かれない'}（10年後 ${['hieizan', 'koyasan', 'negoro'].map((id) => teraAlive(s, id) ? '○' : '×').join('')}）`);
  }
}
console.log(ng.length ? `NG ${ng.length}` : 'OK');
