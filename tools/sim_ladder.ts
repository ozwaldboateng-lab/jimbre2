// 武将プレイの出世のシミュ（PLAN_v3 第0段）: 段ごとに何年何月で上がったか（CAREER の行）と、終わりの段を出す。
// 使い方: npx esbuild tools/sim_ladder.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_ladder.mjs && WHO=shibata_katsuie YEARS=8 SEEDS=1,2 node <作業用>/sim_ladder.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as M from '../src/engine/maeda';
import * as CR from '../src/engine/career';
import * as R from '../src/engine/rules';
import * as MB from '../src/engine/meibutsu';
import * as SKL from '../src/engine/skill';
import * as YR from '../src/engine/yari';
import * as KS from '../src/engine/kashin';
import * as RY from '../src/engine/ryo';
import { NODES } from '../src/data/story_toshiie2';
const who = process.env.WHO ?? 'shibata_katsuie', years = +(process.env.YEARS ?? 8);
for (const seed of (process.env.SEEDS ?? '1').split(',').map(Number)) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, who);
  const me = () => s.generals[s.hero.id];
  const lordHex = () => s.castles[H.lordOf(s)!.loc].hex;
  const answer = (beats: any[]) => { const q = [...beats]; let g = 0; while (q.length && g++ < 50) { const b = q.shift(); if (b.ask) { const r = M.storyChoose(s, b.ask, NODES[b.ask].choices[0].id); q.unshift(...r.beats); } } M.takeNotes(); };
  const t0 = Date.now(); let meiN = 0, sickJ = 0, battlesN = 0, kubiN = 0, duelN = 0, duelW = 0, rewN = 0; const qk: Record<string, number> = {};
  for (let m = 0; m < years * 12; m++) {
    for (const c of RY.domainCastles(s)) { if (c.chian < 70) RY.doSashi(s, c.i, 'mimawari'); RY.doSashi(s, c.i, 'inv-agri'); } // 領の指図（旬を使わない）
    let guard = 0;
    while (s.hero.jun < 3 && guard++ < 10) {
      const h = s.hero, q = h.quest; let r: any;
      const here = H.armiesHere(s);
      if (!me().clan) { if (CR.lordHere(s)) r = CR.askService(s); else { const tgt = Object.values(s.clans).filter((c: any) => c.alive && c.leader && s.generals[c.leader]?.loc !== undefined).map((c: any) => s.castles[s.generals[c.leader].loc]).sort((a: any, b: any) => Math.abs(a.hex - s.hero.hex) - Math.abs(b.hex - s.hero.hex))[(m + seed) % 3]; r = tgt ? H.moveTo(s, tgt.hex) : H.rest(s); } if (!r.ok) r = H.rest(s); if (r.text.includes('仕官した')) console.log(seed, s.year, s.month, 'SHIKAN', r.text); continue; }
      if (SKL.isSick(s) || (SKL.hpOf(s) < 25 && !H.inArmy(s))) { r = H.rest(s); if (SKL.isSick(s)) sickJ++; }
      else if (!h.field && !H.inArmy(s) && s.hero.gold > 2500 && m % 2 === 0 && H.spotsOf(s, s.castles[h.town]).includes('tera') && !SKL.skillBlock(s, 'bensetsu')) r = SKL.study(s, 'bensetsu', Math.random) as any;
      else if (!h.field && !H.inArmy(s) && s.hero.gold > 2500 && m % 2 === 1 && H.spotsOf(s, s.castles[h.town]).includes('dojo') && !SKL.skillBlock(s, 'yari')) r = SKL.study(s, 'yari', Math.random) as any;
      else if (!q && me().clan && !h.field && !H.inArmy(s) && H.lordOf(s) && H.lordOf(s)!.loc === h.town && h.jun === 0 && h.declined !== s.turn) r = H.tojo(s);
      else if (!q && me().clan && !h.field && !H.inArmy(s) && H.lordOf(s) && H.lordOf(s)!.loc !== h.town && h.jun >= 1 && !M.canGovern(s)) r = H.moveTo(s, lordHex());
      else if (H.inArmy(s) && (!q || q.done >= q.need) && !h.leads) { r = H.leaveCamp(s); if (!r.ok) r = H.campWait(s); }
      else if (H.inArmy(s)) r = H.campWait(s);
      else if (!MB.kakuBlock(s) && s.hero.gold > MB.KAKU.COST[MB.kakuOf(s)] + 1500) r = MB.raiseKaku(s);
      else if (!h.field && MB.offerAt(s, s.castles[h.town].id) && s.hero.gold > MB.offerAt(s, s.castles[h.town].id)!.price + 2000) { r = MB.buyMeibutsu(s, MB.offerAt(s, s.castles[h.town].id)!.id); meiN++; }
      else if (MB.owned(s).length && !h.field && H.lordOf(s)!.loc === h.town && MB.chakaiBlock(s)) r = MB.giveMeibutsu(s, MB.owned(s)[0].id);
      else if (!MB.chakaiBlock(s) && H.townsfolk(s, h.town).length > 2) r = MB.chakai(s, H.townsfolk(s, h.town).filter((g: any) => g.clan).map((g: any) => g.id));
      else if (s.hero.gold > 15000 && m % 12 === 5) { const mk = s.castles.find((c: any) => c.id === MB.MARKETS[m % 4]); r = mk ? H.moveTo(s, mk.hex) : H.rest(s); }
      else if (M.canAdvice(s)) { answer(M.nextAdvice(s)!.beats); continue; }
      else if (KS.canProxy(s)) r = KS.proxy(s);
      else if (!h.field && me().clan && KS.retainersOf(s).length < KS.capOf(s) && s.hero.gold > 300 && Object.values(s.generals).some((g: any) => KS.canRecruit(s, g))) { const g: any = Object.values(s.generals).find((x: any) => KS.canRecruit(s, x)); r = (h.rel[g.id] ?? 0) >= KS.KASHIN.REL ? KS.recruit(s, g.id) : H.visit(s, g.id); }
      else if (q && q.done >= q.need) r = !h.field && H.lordOf(s)!.loc === h.town ? H.tojo(s) : H.moveTo(s, lordHex());
      else if (q?.kind === 'kouryaku' && q.done < q.need) { if (here.length) r = H.joinArmy(s, here[0].id); else { const a = Object.values(s.armies).find((x: any) => x.clan === me().clan); r = a ? H.moveTo(s, (a as any).hex) : H.rest(s); } }
      else if (q?.kind === 'shutsujin') { const a = s.armies[q.army]; if (!a) r = H.rest(s); else if (here.some((x: any) => x.id === q.army)) r = H.joinArmy(s, q.army); else r = H.moveTo(s, a.hex); }
      else if (q && H.canWork(s)) r = H.work(s);
      else if (q) r = H.moveTo(s, s.castles[q.castle].hex);
      else if (h.fuchu !== undefined && !h.field && h.town !== h.fuchu && m % 6 === 0) r = H.moveTo(s, s.castles[h.fuchu].hex);
      else if (!h.field && H.lordOf(s)!.loc === h.town) r = H.tojo(s);
      else r = H.moveTo(s, lordHex());
      if (!r.ok) r = H.rest(s);
      if (r.text.includes('論功行賞')) { rewN++; if (rewN <= 3) console.log(seed, s.year, s.month, 'REWARD', r.text.slice(0, 110)); }
      if (s.hero.hyojo) H.chooseQuest(s, Math.floor(Math.random() * s.hero.hyojo.cands.length));
    }
    H.heroMonth(s);
    await runClanAI(s, s.player); await endTurn(s);
    if (s.over === 'win') { console.log(seed, 'TENKA', s.year, s.month, CR.lifeSummary(s, 'tenka')[0].slice(0, 80)); break; }
    s.over = null; s.scenes = []; s.events = [];
    const wasClan = me().clan; const e = H.heroEnd(s); if (wasClan && !me().clan) console.log(seed, s.year, s.month, 'RONIN'); if (e) { console.log(seed, 'END', s.year, s.month, e); break; }
    { const am = YR.aftermath(s); battlesN += am.lines.length ? 1 : 0; kubiN += am.lines.filter((x: string) => x.includes('首級')).length; if (am.duel) { const r: any = YR.fightDuel(s); duelN++; if (r.won) duelW++; } }
    const ev = CR.careerMonth(s); if (ev) console.log(seed, s.year, s.month, 'CAREER', ev.lines.join(' '));
    if (s.hero.quest && m % 12 === 0) qk[s.hero.quest.kind] = (qk[s.hero.quest.kind] ?? 0) + 1;
    if (s.month === 1 && s.year % 3 === 0) console.log(seed, s.year, R.RANK_NAME[me().rank], 'merit', Math.round(me().merit), 'favor', s.hero.favor, 'gold', s.hero.gold, '|', CR.goalText(s).slice(0, 80));
  }
  console.log(seed, 'KASHIN', KS.retainersOf(s).map((g: any) => g.name).join(','), 'daikan', JSON.stringify(s.hero.daikan ?? {}), 'shu', s.hero.ie?.shu);
  console.log(seed, 'QUESTS', JSON.stringify(qk), 'done', s.hero.done, 'failed', s.hero.failed, 'fame', s.hero.fame, 'kaku', MB.kakuOf(s), 'mei', meiN, 'given', (s.hero.given ?? []).length, 'sickJun', sickJ, 'skills', JSON.stringify(s.hero.skill ?? {}), 'hp', SKL.hpOf(s), '| battles', battlesN, 'kubi', kubiN, 'duel', duelN, 'won', duelW, 'rewards', rewN);
  console.log(seed, 'FIN', s.year, (s.hero.career?.steps ?? []).join(','), 'gold', s.hero.gold, (Date.now() - t0) / 1000 + 's');
}
