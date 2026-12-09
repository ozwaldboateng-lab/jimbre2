// 第11段の確かめ（やり残し）: 槍の名手の名乗り（必ず一騎討ちを申し込む・勝てば名声・退けば物笑い）、侠の者の無頼と略奪、舌戦で決まった結果の文
// 使い方: npx esbuild tools/sim_yarinokori.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_yarinokori.mjs && node <作業用>/sim_yarinokori.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as YR from '../src/engine/yari';
import * as IK from '../src/engine/ikikata';
import * as RP from '../src/engine/roninplay';
import * as ZS from '../src/engine/zessen';
import * as RS from '../src/engine/ryoshin';
const errs: string[] = [];
// ── 名乗り ──
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
if (!YR.nanoriBlock(s)) errs.push('名がないのに名乗れる');
s.hero.ikiNa = ['yari'];
if (YR.nanoriBlock(s) !== '陣中にいる時だけ') errs.push('陣の外で名乗れる');
s.hero.army = 1;
const r1 = YR.nanori(s); console.log(r1.text); if (!YR.nanoriOf(s)) errs.push('名乗りが残らない');
const foe = Object.values(s.generals).find((g: any) => g.clan && g.clan !== 'oda' && g.status === 'free') as any;
let duels = 0, n = 40;
for (let i = 0; i < n; i++) {
  s.hero.nanori = s.turn; s.hero.battle = { turn: s.turn, won: true, foe: foe.id, foeName: '敵', lead: true };
  const a = YR.aftermath(s); if (a.duel) duels++; s.hero.duel = undefined;
}
console.log(`名乗った合戦 ${n} 回のうち一騎討ち ${duels} 回`); if (duels !== n) errs.push('名乗っても一騎討ちにならない時がある');
// 勝てば名声、退けば物笑い
s.hero.nanori = s.turn; s.hero.battle = { turn: s.turn, won: true, foe: foe.id, foeName: '敵', lead: true }; YR.aftermath(s);
const f0 = s.hero.fame ?? 0; const w = YR.fightDuel(s, true); console.log(w.text); if ((s.hero.fame ?? 0) < f0 + YR.NANORI.FAME) errs.push('名乗って勝っても名声が上がらない');
foe.status = 'free'; s.hero.fame = 20; s.hero.nanori = s.turn; s.hero.battle = { turn: s.turn, won: true, foe: foe.id, foeName: '敵', lead: true }; YR.aftermath(s);
const d = YR.declineDuel(s); console.log(d.text); if (s.hero.fame !== 20 - YR.NANORI.BACK) errs.push('名乗って退いた時の名声の下がりが違う');
// 名乗らずに退けば −1 のまま
s.hero.fame = 20; s.hero.duel = { foe: foe.id, turn: s.turn }; YR.declineDuel(s); if (s.hero.fame !== 19) errs.push('名乗らずに退いた時の名声が変わった');
// ── 無頼と略奪 ──
const r: any = newGame('oda', 'normal', 2, '1560');
H.startHero(r, 'niwa_nagahide');
const rm = r.generals[r.hero.id]; rm.clan = null; rm.status = 'hero'; r.hero.retainers = []; r.hero.field = false;
if (!RP.isRonin(r)) errs.push('浪人にならない');
if (!RP.ryakuBlock(r)) errs.push('侠の名がないのに略奪できる');
r.hero.ikiNa = ['kyo']; r.hero.iki = { kyo: 9 };
const c = r.castles[r.hero.town], ch0 = c.chian = 60, g0 = r.hero.gold; r.hero.fame = 30;
const a1 = RP.ryaku(r); console.log(a1.text);
if (!a1.ok || !IK.isBurai(r)) errs.push('略奪で無頼にならない');
if (IK.hasNa(r, 'kyo')) errs.push('無頼になっても侠の名が残る');
if (r.hero.gold <= g0 || c.chian !== ch0 - RP.RYAKU.CHIAN || r.hero.fame !== 30 - RP.RYAKU.FAME) errs.push('略奪の金・治安・名声が違う');
if (RP.ryakuBlock(r) !== '今月はもう荒らした') errs.push('同じ月に二度荒らせる');
console.log('わが身の生き方', IK.ikiLine(r)); if (!IK.ikiLine(r).includes('無頼')) errs.push('生き方の欄に無頼が出ない');
IK.ikikataMonth(r); if (IK.hasNa(r, 'kyo')) errs.push('無頼が侠の者に戻った');
rm.clan = 'oda'; if (!RP.ryakuBlock(r)) errs.push('仕官しても略奪できる'); rm.clan = null;
// ── 舌戦で決まった結果の文 ──
const z: any = newGame('oda', 'normal', 2, '1560');
H.startHero(z, 'shibata_katsuie');
z.hero.zForce = false;
console.log('舌戦の後の言葉', ZS.zMikomi(z, 0.4), '／ 舌戦なし', (z.hero.zForce = undefined, ZS.zMikomi(z, 0.4)));
z.hero.zForce = false; if (ZS.zMikomi(z, 0.4) !== '舌戦で決した') errs.push('舌戦で決まった時の言葉が違う');
z.hero.zForce = undefined; if (ZS.zMikomi(z, 0.4) !== '見込み40%') errs.push('見込みの言葉が違う');
void RS;
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
