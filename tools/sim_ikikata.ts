// 第7段の確かめ: 生き方の名（数え・名が付く・二つまで・場面・開く手）
// 使い方: npx esbuild tools/sim_ikikata.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_ikikata.mjs && node <作業用>/sim_ikikata.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as IK from '../src/engine/ikikata';
import * as KSH from '../src/engine/kishitsu';
import * as KC from '../src/engine/kachu';
import * as RYK from '../src/engine/ryo';
import * as FKS from '../src/engine/fukushin';
import { deedsOf } from '../src/engine/yari';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
(s.hero.career ??= { steps: [] }).steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
const c = s.castles[s.hero.fuchu];
// 数えるだけでは、まだ名は付かない
KSH.countYaku(s, 'fushin'); KSH.countYaku(s, 'chian');
if (IK.countOf(s, 'ri') !== 2) errs.push('普請・治安の務めが能吏に数えられない');
if (IK.ikikataMonth(s).length) errs.push('届く前に名が付く');
console.log('届き', IK.ikiLine(s));
// 能吏: 内政の指図と務めで届く
const te0 = RYK.teOf(s, c);
for (let i = 0; i < 6; i++) IK.addIki(s, 'ri');
const l1 = IK.ikikataMonth(s); console.log(l1.join(''));
if (!IK.hasNa(s, 'ri')) errs.push('能吏の名が付かない');
if (!(s.hero.kk ?? []).some((e: any) => e.k === 'ikina' && e.kind === 'ri')) errs.push('名が付いた場面が積まれない');
if (RYK.teOf(s, c) !== te0 + IK.IKI.TE) errs.push('能吏で手数が+1にならない');
// 槍の名手: 首級と一騎討ち（deeds から数える）
const d = deedsOf(s); d.kubi += 5; d.duel += 1;
IK.ikikataMonth(s); if (!IK.hasNa(s, 'yari')) errs.push('槍の名手の名が付かない');
// 名は二つまで
for (let i = 0; i < 10; i++) IK.addIki(s, 'suki');
IK.ikikataMonth(s); if (IK.namesOf(s).length !== 2 || IK.hasNa(s, 'suki')) errs.push('名が二つを超える');
console.log('名', IK.ikiLine(s));
// 数寄者の手（別の家で）: 茶会で、招かなかった者の妬みも戻る
const t: any = newGame('oda', 'normal', 2, '1560');
H.startHero(t, 'niwa_nagahide');
t.hero.netami = { a: 3, b: 4 }; t.hero.rel.a = 10; t.hero.rel.b = 10;
KC.teaRestore(t, ['a']); if (t.hero.netami.b !== 4) errs.push('名がないのに招かなかった者まで戻る');
t.hero.ikiNa = ['suki']; KC.teaRestore(t, []); if (t.hero.netami.b || t.hero.rel.b !== 14) errs.push('数寄者で招かなかった者の妬みが戻らない');
if (IK.countOf(t, 'suki') !== 2) errs.push('茶会が数寄者に数えられない');
// 仁者の手: ついて来やすい
const g: any = Object.values(t.generals).find((x: any) => x.clan === 'oda' && x.id !== t.hero.id);
t.hero.rel[g.id] = 50; g.on = 50; t.hero.ikiNa = []; const p0 = FKS.followP(t, g); t.hero.ikiNa = ['jin']; const p1 = FKS.followP(t, g);
console.log('ついて来る見込み', p0, '→', p1); if (p1 <= p0) errs.push('仁者でついて来やすくならない');
// 調略家の手: 密告を見抜く
t.hero.ikiNa = []; const m0 = KSH.mikkokuMult(t); t.hero.ikiNa = ['cho']; if (KSH.mikkokuMult(t) >= m0) errs.push('調略家で密告が漏れにくくならない');
// 利家の物語では付かない
t.hero.story = 'toshiie'; t.hero.ikiNa = []; for (let i = 0; i < 10; i++) IK.addIki(t, 'jin'); if (IK.ikikataMonth(t).length) errs.push('物語の中で名が付く');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
if (errs.length) process.exit(1);
