// 跡目の評定の確かめ（PLAN_v3 2-9）: 柴田勝家を家中第一の臣にして主君を亡くし、四つの道（後見・継ぐ・割る・身を引く）それぞれで大名になれるか・身を引けるか
// 使い方: npx esbuild tools/sim_atome.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_atome.mjs && node <作業用>/sim_atome.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as ATM from '../src/engine/atome';
import * as HT from '../src/engine/hitto';
import { killGeneral } from '../src/engine/ops';
import { tierOf } from '../src/engine/ladder';
const errs: string[] = [];
function setup(seed: number) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, 'shibata_katsuie');
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!); CR.makeHomen(s); steps.push('homen', 'hitto');
  for (const x of s.castles.filter((x: any) => x.owner === 'imagawa').slice(0, 2)) { x.owner = 'oda'; x.governor = 'niwa_nagahide'; } // 重臣の城を足す
  killGeneral(s, s.generals[s.clans.oda.leader], 'テスト');
  return s;
}
for (const way of ['kouken', 'tsugu', 'waru', 'hiku'] as ATM.AtomeWay[]) {
  let done = false;
  for (let seed = 1; seed <= 30 && !done; seed++) {
    const s = setup(seed), a = ATM.atomeOf(s);
    if (!a) { errs.push(`${way}: 跡目の評定が開かれない`); break; }
    const heir = s.generals[a.heir];
    if (way === 'kouken') { heir.lea = 30; heir.cha = 40; } // 頼りない跡目
    if (way === 'tsugu' || way === 'waru') for (const g of HT.jushinOf(s)) s.hero.rel[g.id] = 60;
    const ws = ATM.atomeWays(s); if (seed === 1) console.log(way, '跡目', heir.name, s.year - (heir.born ?? s.year), '歳', ws.map((w) => `${w.way}:${w.block ? '×' : Math.round(w.p * 100) + '%'}`).join(' '));
    if (way === 'waru') {
      const ms = ATM.prepWaru(s); s.hero.town = s.hero.fuchu; s.hero.field = undefined;
      const r = CR.rebel(s); console.log(' 割る', r.ok, r.text.slice(0, 80), '味方', ms.map((g) => g.name).join('・'));
      if (r.ok && r.clan && s.clans[r.clan].leader === s.hero.id) { done = true; const got = s.castles.filter((c: any) => c.owner === r.clan).length; console.log(' 新しい家の城', got); if (ms.some((g) => s.castles.some((c: any) => c.governor === g.id && c.owner !== r.clan))) errs.push('割る: 味方の重臣の城がついて来ない'); }
      else errs.push('割る: 大名になれない ' + r.text);
      break;
    }
    const r = ATM.decideAtome(s, way);
    if (way === 'hiku') { console.log(' ', r.text); if (s.clans.oda.leader !== heir.id || s.hero.favor !== ATM.ATOME.HIKU_FAVOR || ATM.atomeOf(s)) errs.push('身を引けない'); done = true; break; }
    if (ws.find((w) => w.way === way)?.block) { errs.push(`${way}: 選べない ${ws.find((w) => w.way === way)!.block}`); break; }
    if (r.lord) { console.log(' ', r.text, '(種', seed, ')'); if (s.clans.oda.leader !== s.hero.id) errs.push(`${way}: 当主にならない`); if (way === 'kouken' && s.hero.kouken !== heir.id) errs.push('後見の印がない'); done = true; }
    else if (seed === 1) console.log('  外れ', r.text.slice(0, 90), '覚え', s.hero.favor);
  }
  if (!done && !errs.some((e) => e.startsWith(way))) errs.push(`${way}: 30回で一度も通らない`);
}
// 相談4: 敗れた時、敵方の重臣が新しい主君になり、主人公は段7のまま家中に残る
{ let seen = false;
  for (let seed = 1; seed <= 40 && !seen; seed++) {
    const s = setup(seed), a = ATM.atomeOf(s); if (!a) continue;
    const js = HT.jushinOf(s); if (!js.length) { errs.push('負け: 重臣がいない'); break; }
    for (const g of js) s.hero.rel[g.id] = -60; // みな敵
    const heir = s.generals[a.heir]; heir.lea = 20; heir.cha = 20;
    const rv = ATM.rivalOf(s); if (!rv) { errs.push('負け: 跡目を制する重臣が出ない'); break; }
    const r = ATM.decideAtome(s, 'kouken'); if (r.lord) continue;
    seen = true; console.log(' 負け', r.text);
    if (s.clans.oda.leader !== rv.id) errs.push('負け: 勝った重臣が主君にならない');
    if (s.generals[s.hero.id].clan !== 'oda' || tierOf(s) !== 7) errs.push(`負け: 家中第一の臣のまま残らない（段${tierOf(s)}）`);
    if (s.hero.favor !== ATM.ATOME.LOSE_FAVOR || ATM.atomeOf(s)) errs.push('負け: 覚えか評定の後始末がおかしい');
    if (!heir.kin) errs.push('負け: 跡目が一門に残らない');
  }
  if (!seen && !errs.some((e) => e.startsWith('負け'))) errs.push('負け: 40回で一度も負けない'); }
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
