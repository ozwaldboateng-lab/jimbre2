// 国衆と国の仕置きの確かめ（PLAN_v3 2-6）: 柴田勝家を国持ちにし、検地で石高が上がり心服が下がる・心服が低いと残り火が積もり調略に乗りやすい・人質と本領安堵で戻る
// 使い方: npx esbuild tools/sim_kuni.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kuni.mjs && node <作業用>/sim_kuni.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as KN from '../src/engine/kuni';
import * as RHN from '../src/engine/rihan';
import { castleKoku } from '../src/engine/state';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const errs: string[] = [];
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
if (KN.hasKuni(s)) errs.push('城主で国の欄が出る');
CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
s.hero.kura = { gold: 5000, food: 0 };
const cs = KN.kuniCastles(s), ks = KN.kunishuOf(s);
console.log('国', cs.map((c: any) => `${c.name}(${c.governor ? s.generals[c.governor].name : '-'})`).join('・'), '国衆', ks.map((g) => `${g.name}:${KN.kshinOf(g)}`).join('・'));
if (!ks.length) errs.push('国衆がいない');
const g = ks[0];
// 検地
const k0 = cs.reduce((t: number, c: any) => t + castleKoku(c), 0), sh0 = KN.kshinOf(g);
const r = KN.doKuni(s, 'kenchi'); console.log(r.text);
const k1 = cs.reduce((t: number, c: any) => t + castleKoku(c), 0);
if (!r.ok || k1 <= k0) errs.push('検地で石高が上がらない'); if (KN.kshinOf(g) >= sh0) errs.push('検地で心服が下がらない');
if (KN.doKuni(s, 'kenchi').ok) errs.push('検地が月に二度できる');
s.turn += 1; if (KN.doKuni(s, 'kenchi').ok) errs.push('検地が年に二度できる');
// 心服が低いと: 残り火・調略
const enemy = Object.values(s.generals).find((x: any) => x.clan === 'imagawa' && x.int >= 60) as any;
g.kshin = 50; const p50 = RHN.rihanChance(s, enemy, g, 'ryugen', 'imagawa'); g.kshin = 10; const p10 = RHN.rihanChance(s, enemy, g, 'ryugen', 'imagawa');
console.log('調略の見込み 心服50', p50.toFixed(2), '心服10', p10.toFixed(2)); if (p10 <= p50) errs.push('心服が低くても調略に乗りやすくならない');
const c = cs.find((x: any) => x.governor === g.id); if (c) { c.ember = 0; for (let m = 0; m < 5; m++) { g.kshin = 10; KN.kuniMonth(s); } console.log('残り火', c.ember); if (c.ember < 5) errs.push('心服が低くても一揆の火種が積もらない'); }
// 人質・本領安堵・茶会
g.kshin = 20; s.turn += 1; console.log(KN.doKuni(s, 'hito', g).text, KN.doKuni(s, 'ando', g).text, KN.doKuni(s, 'cha').text);
if (KN.kshinOf(g) < 20 + 15 + 25 + 5) errs.push('人質・安堵・茶会で心服が上がらない');
if (KN.doKuni(s, 'hito', g).ok) errs.push('人質を二度取れる');
s.turn += 13; const kk0 = c ? castleKoku(c) : 0; KN.doKuni(s, 'kenchi'); if (c && castleKoku(c) !== kk0) errs.push('本領安堵した城が検地で伸びる');
// 城割り（府中は割れない）
const fu = s.castles[s.hero.fuchu]; const fg = fu.governor ? s.generals[fu.governor] : null; if (fg && KN.kunishuOf(s).includes(fg) && KN.doKuni(s, 'wari', fg).ok) errs.push('府中を割れる');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
