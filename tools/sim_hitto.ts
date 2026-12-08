// 家中第一の臣の確かめ（PLAN_v3 2-8）: 主君60歳で評定を仕切る・推挙で城主が替わる・密告が当たる／外れる・主人公が密告される
// 使い方: npx esbuild tools/sim_hitto.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_hitto.mjs && node <作業用>/sim_hitto.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as HT from '../src/engine/hitto';
import * as TB from '../src/engine/taba';
import * as RHY from '../src/engine/ryohyojo';
import * as SH from '../src/engine/ryoshin';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const errs: string[] = [];
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!); CR.makeHomen(s); steps.push('homen');
if (HT.isHitto(s)) errs.push('方面軍団長で第一の臣の手が使える');
steps.push('hitto'); console.log('第一の臣', HT.isHitto(s));
const L = s.generals[s.clans.oda.leader];
L.born = s.year - 30; console.log('主君30歳', HT.shikiruWhy(s)); if (HT.shikiru(s)) errs.push('主君が若いのに評定を仕切る');
const crew0 = TB.crewOf(s).length;
L.born = s.year - 62; console.log('主君62歳', HT.shikiruWhy(s)); if (!HT.shikiru(s)) errs.push('主君60歳から評定を仕切らない');
const crew1 = TB.crewOf(s).length; console.log('割り振りの顔ぶれ', crew0, '→', crew1); if (crew1 <= crew0 && HT.jushinOf(s).length) errs.push('仕切る月に重臣が割り振りに加わらない');
s.turn++; const tp = RHY.heroKensakuTopic(s, SH.kenObjector); console.log('献策の見込み', tp ? RHY.heroKensakuChance(s, tp.obj) : '-'); if (tp && RHY.heroKensakuChance(s, tp.obj) < 0.95) errs.push('仕切る月の献策が通りやすくない');
L.born = s.year - 30;
// 重臣と派閥
const js = HT.jushinOf(s); console.log('重臣', js.map((g) => `${g.name}(${HT.HA_NAME[HT.haOf(s, g)]})`).join('・'));
if (!js.length) errs.push('重臣がいない');
// 人事（主家に城を足して、推せる座を作る）
for (const x of s.castles.filter((x: any) => x.owner === 'imagawa').slice(0, 2)) { x.owner = 'oda'; x.governor = null; }
const seats = HT.jinjiSeats(s); console.log('推せる城', seats.castles.map((c: any) => c.name).join('・'), '方面', seats.fronts.length);
const c = seats.castles[0]; let done = false;
if (c) {
  const cand = HT.jinjiCands(s).find((g) => g.id !== c.governor)!, cur = c.governor ? s.generals[c.governor] : null;
  for (let i = 0; i < 30 && !done; i++) { s.turn++; s.hero.favor = 90; const r = HT.jinji(s, cand.id, `c:${c.i}`); if (r.ok) { console.log(r.text); done = true; } }
  if (!done) errs.push('推挙が一度も通らない');
  else { if (c.governor !== cand.id) errs.push('推した者が城主にならない'); if ((s.hero.rel[cand.id] ?? 0) < HT.HITTO.NEW_REL) errs.push('推した者が味方に寄らない'); if (cur && (s.hero.rel[cur.id] ?? 0) > 0 + HT.HITTO.OUT_REL + 30) errs.push('外された者が敵に寄らない'); }
  if (HT.jinji(s, cand.id, `c:${c.i}`).ok) errs.push('人事が月に二度できる');
}
// 密告: 当たる・外れる
s.turn++; const j2 = HT.jushinOf(s); const bad = j2[0], good = j2[1] ?? j2[0];
bad.on = 10; const fv = s.hero.favor; const m1 = HT.mikkoku(s, bad.id); console.log(m1.text); if (!m1.ok || s.hero.favor <= fv || s.castles.some((x: any) => x.governor === bad.id)) errs.push('密告が当たっても座を解かれない');
s.turn++; if (good !== bad) { good.on = 80; const fv2 = s.hero.favor; const m2 = HT.mikkoku(s, good.id); console.log(m2.text); if (m2.ok || s.hero.favor >= fv2) errs.push('外れた密告に咎がない'); }
// 主人公が密告される
s.hero.pact = [js[0].id]; for (const g of HT.jushinOf(s)) s.hero.rel[g.id] = -50; let hit = 0; const f0 = s.hero.favor;
for (let i = 0; i < 200; i++) { s.turn++; if (HT.hittoMonth(s).some((x) => x.includes('密告'))) hit++; }
console.log('密告された', hit, '/200', '覚え', f0, '→', s.hero.favor); if (!hit) errs.push('主人公が密告されることがない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
