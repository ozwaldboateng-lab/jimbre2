// 家中を一つの名簿に（PLAN_v3 第4段）の確かめ: 名簿（由来・立場・腹心）・預けをなくす・心服で渋る・妬みと茶会・謀反でついて来る者
// 使い方: npx esbuild tools/sim_kachu.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kachu.mjs && node <作業用>/sim_kachu.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as KS from '../src/engine/kashin';
import * as KC from '../src/engine/kachu';
import * as FK from '../src/engine/fukushin';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
const me = s.generals[s.hero.id], L = s.clans.oda.leader;
// 家臣を二人抱え、主家の者を二人、与力に付ける
const pool = Object.values(s.generals).filter((g: any) => g.clan === 'oda' && g.id !== me.id && g.id !== L && ['free', 'governor', 'bugyo'].includes(g.status) && !g.liege && !g.kin) as any[];
const [k1, k2, t1, t2, d1] = pool;
KS.take(s, k1); KS.take(s, k2); s.hero.rel[k1.id] = 75; s.hero.rel[k2.id] = 40;
t1.yoriki = me.id; t2.yoriki = me.id; s.hero.rel[t1.id] = 0; s.hero.rel[t2.id] = 30; t1.on = 20; t2.on = 60;
const rows = KC.kachuOf(s);
for (const r of rows) console.log(' ', r.g.name, r.yobi, KC.ORIGIN_NAME[r.origin], r.tachiba, `親しさ${r.rel}`, `心服${r.shin}`, r.fukushin ? '腹心' : '', KC.netamiName(r.g));
const of = (g: any) => rows.find((r) => r.g.id === g.id);
if (of(k1)?.origin !== 'kakae' || of(t1)?.origin !== 'tsuke') errs.push('由来が付かない');
if (!of(k1)?.fukushin || of(k2)?.fukushin) errs.push('腹心が親しさ70からになっていない');
if (!(of(t1)!.shin < of(t2)!.shin)) errs.push('付けられた者の心服が親しさと恩で決まらない');
// 心服の低い与力は小役を渋る（多く回して、30を割る者は3割ほど・心服60からは渋らない）
let n1 = 0, n2 = 0; const N = 2000;
t2.on = 100; s.hero.rel[t2.id] = 100;
for (let i = 0; i < N; i++) { if (KC.shibuRoll(s, t1) !== null) n1++; if (KC.shibuRoll(s, t2) !== null) n2++; }
console.log('渋る割合 心服', of(t1)!.shin, (n1 / N).toFixed(2), '心服', KC.kachuOf(s).find((r) => r.g.id === t2.id)!.shin, (n2 / N).toFixed(2), '抱えた者', KC.shibuRoll(s, k2));
if (n1 / N < 0.2 || n2 > 0 || KC.shibuRoll(s, k2) !== null) errs.push('渋る割合が心服に合わない');
// 妬み: 家臣の一人に褒美 → 同じ由来（抱えた）の者だけ下がる。茶会で戻る
const before = { k2: s.hero.rel[k2.id], t1: s.hero.rel[t1.id] };
const who = KC.netami(s, k1, true);
console.log('妬み', who, '家臣', before.k2, '→', s.hero.rel[k2.id], '与力', before.t1, '→', s.hero.rel[t1.id]);
if (s.hero.rel[t1.id] !== before.t1) errs.push('違う由来の者まで妬んだ');
if (KC.netamiF(k2) > 0 && s.hero.rel[k2.id] >= before.k2) errs.push('同じ由来の者が妬まない');
KC.netami(s, k1, true, 'gov9'); if (KC.netami(s, k1, true, 'gov9').length) errs.push('同じ月に同じ座で二度妬んだ');
const back = KC.teaRestore(s, [k2.id]);
console.log('茶会で戻る', back, '家臣', s.hero.rel[k2.id]);
if (KC.netamiF(k2) > 0 && s.hero.rel[k2.id] !== before.k2) errs.push('茶会で妬みが戻らない');
// 主君の側: 同じ身分の者の恩が下がる
const peers = Object.values(s.generals).filter((g: any) => g.clan === 'oda' && g.rank === t2.rank && g.id !== t2.id && g.id !== L && !g.liege && g.status !== 'dead') as any[];
const on0 = peers.map((g) => g.on ?? 50);
const lw = KC.netamiLord(s, t2);
console.log('主君が城を与えた時に妬んだ同輩', lw.length, '/', peers.length);
if (peers.length >= 4 && !lw.length) errs.push('主君の側の妬みが出ない');
if (peers.some((g, i) => (g.on ?? 50) > on0[i])) errs.push('妬みで恩が上がった');
// 預けをなくす: 古いセーブの azuke は推挙した者に
s.hero.azuke = [d1.id];
KC.migrateKachu(s);
if (s.hero.azuke || !s.hero.suishin?.includes(d1.id)) errs.push('預けが推挙した者に移らない');
if (typeof (KS as any).recall === 'function' || typeof (KS as any).azukeOf === 'function') errs.push('呼び戻しが残っている');
// 腹心は親しさ友以上の直参
s.hero.rel[d1.id] = 80;
if (!FK.fukushinOf(s).includes(d1)) errs.push('親しさ80の直参が腹心にならない');
s.hero.rel[d1.id] = 20;
if (FK.fukushinOf(s).includes(d1)) errs.push('親しさ20の直参が腹心のまま');
// 謀反: 由来に関係なく親しさと恩で（与力・ただの直参も）
s.hero.rel[t2.id] = 90; s.hero.rel[d1.id] = 90;
const rb = FK.fukushinRebel(s);
console.log('謀反でついて来る', rb.go.map((g) => g.name), '残る', rb.stay.length);
if (!rb.go.includes(t2) || !rb.go.includes(d1)) errs.push('親しさ90の者がついて来ない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
if (errs.length) process.exit(1);
