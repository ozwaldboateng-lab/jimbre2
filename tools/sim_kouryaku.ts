// 第十六弾の確かめ: 攻略の主命を、直す前（旧: 一番近い敵の城・加勢なし・合同なし・期日6か月）と後（新）で何度も試し、果たせた割合を見る
// 使い方: npx esbuild tools/sim_kouryaku.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kouryaku.mjs && node <作業用>/sim_kouryaku.mjs <セーブ.json>... [--n 12]
// 方針: 城下から攻略の命で出陣（自動の進軍）。城に届いたら軍議: 味方の力が城の手強さの2倍あれば力攻め、なければ兵糧攻め（進軍を止めて囲む）
import { readFileSync } from 'node:fs';
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as HA from '../src/engine/heroArmy';
import * as GU from '../src/engine/gungi';
import * as K from '../src/engine/kouryaku';
import { runClanAI } from '../src/engine/ai';
import { endTurn } from '../src/engine/game';
import { clanCastles, hostile } from '../src/engine/state';
import { hexDist } from '../src/engine/map';
import * as R from '../src/engine/rules';
import type { GameState } from '../src/engine/types';
void newGame;
const args = process.argv.slice(2), files = args.filter((a) => a.endsWith('.json'));
const N = Number(args[args.indexOf('--n') + 1]) || 12;
const errs: string[] = [];
let EXT = 0, KASEI = 0, FAR = 0; const SUM = { old: [0, 0], neu: [0, 0] };
const V = args.includes('-v');
const K0 = { ...K.KOURYAKU };
function setMode(old: boolean) { Object.assign(K.KOURYAKU, K0); if (old) { K.KOURYAKU.KASEI = 0; K.KOURYAKU.AID_RANGE = -1; K.KOURYAKU.EXT = 0; } }
function quest(s: GameState, old: boolean) {
  const me = s.generals[s.hero!.id], clan = me.clan!, C = s.clans[clan], mine = clanCastles(s, clan);
  const foes = s.castles.filter((c) => c.owner && hostile(s, clan, c.owner) && mine.some((m) => hexDist(m.hex, c.hex) <= R.hx(6)));
  if (V && !old) { const from = HA.leadFrom(s); for (const c of foes) { const d = Math.min(...from.map((m) => hexDist(m.hex, c.hex))); console.log(`   候補 ${c.name} ${c.owner} 道${d} 手強さ${K.resistOf(c)} 敵${K.nearFoe(s, me.clan!, c)} 味方${K.nearOwn(s, me.clan!, c)}`); } }
  if (!old) return H.kouryakuQuest(s, foes, mine);
  const tgt = foes.filter((c) => c.owner === C.target);
  const near = (tgt.length ? tgt : foes).sort((a, b) => Math.min(...mine.map((m) => hexDist(m.hex, a.hex))) - Math.min(...mine.map((m) => hexDist(m.hex, b.hex))));
  return near[0] ? { kind: 'kouryaku' as const, castle: near[0].i, need: 1, done: 0, until: s.turn + 6 } : null;
}
async function trial(f: string, seed: number, old: boolean) {
  setMode(old);
  const s: GameState = JSON.parse(readFileSync(f, 'utf8')); s.seed = seed;
  const Hh = s.hero!, me = s.generals[Hh.id], clan = me.clan!;
  if (Hh.army !== null && Hh.army !== undefined) return { none: true } as const;
  const q = quest(s, old); if (!q) return { none: true } as const;
  Hh.quest = q; Hh.jun = 0;
  const c = s.castles[q.castle], resist0 = K.resistOf(c);
  const r = HA.lead(s, { food: 3 }); /* 兵糧は3か月分（遠征の常識） */ if (!r.ok) return { none: true, why: r.text } as const;
  const troops0 = HA.leading(s)!.troops; if (/主君の加勢/.test(r.text)) KASEI++; if (!old && Math.min(...HA.leadFrom(s).map((x) => hexDist(x.hex, c.hex)), Infinity) > K.KOURYAKU.RANGE) FAR++; if (V) console.log(old ? '旧' : '新', r.text, `余り${K.kaseiOf(s, clan, 99999)}`); let saku = '';
  for (let m = 0; m < 12 && Hh.quest && Hh.quest.done < Hh.quest.need; m++) {
    const a = HA.leading(s);
    if (a && !GU.gungiBlock(s)) {
      const p = a.troops * a.morale + K.nearOwn(s, clan, c);
      const k: GU.Saku = p >= K.resistOf(c) * c.gMorale * 2 ? 'chikara' : 'hyoro';
      GU.gungi(s, k); saku ||= k;
      HA.setMarch(s, k === 'hyoro' ? 'stop' : 'go');
    }
    Hh.jun = 0; { const ex0 = !!HA.leading(s); const ls = H.heroMonth(s); if (ls.some((l) => l.includes('猶予'))) EXT++; if (V) console.log('    hm', ex0, !!HA.leading(s), ls.filter((l) => /軍勢|攻め|兵糧|崩れ|散/.test(l)).join(' / ').slice(0, 400)); }
    const snap = HA.snapLead(s); const ida = Hh.leads; await runClanAI(s, s.player); HA.restoreLead(s, snap); if (V) console.log('    AI後', ida !== undefined && s.armies[ida] ? `${Math.round(s.armies[ida].troops)} 士気${s.armies[ida].morale.toFixed(2)} 兵糧${s.armies[ida].food} order${Hh.order} saku${saku}` : 'なし');
    const n0 = s.log.length; try { await endTurn(s); } catch (e) { const bad = Object.entries(s.clans).filter(([, x]) => x.alive && x.leader && !s.generals[x.leader]).map(([k, x]) => `${k}:${x.leader}`); errs.push(`${f} ${seed} ${old ? '旧' : '新'} ${m}月目: ${String(e).slice(0, 80)} ${bad.join(',')}`); return { none: true } as const; } if (V) console.log('    合戦:', ida !== undefined && s.armies[ida] ? Math.round(s.armies[ida].troops) : 'なし', s.log.slice(n0).filter((l) => /合戦|攻め|崩れ|逃げ/.test(l.text) && l.text.includes('前田')).map((l) => l.text).join(' / ').slice(0, 500)); s.over = null; s.scenes = []; s.events = [];
    if (V) { const a2 = HA.leading(s); console.log(`  ${m}月目 ${c.name} 持ち主${c.owner} 城兵${Math.round(c.garrison)} 軍勢${a2 ? `${Math.round(a2.troops)}@${hexDist(a2.hex, c.hex)}` : 'なし'} 味方${K.nearOwn(s, clan, c)} 主命${Hh.quest ? `${Hh.quest.done}/${Hh.quest.need} 期日${Hh.quest.until - s.turn}` : 'なし'}`); }
    if (!s.clans[clan]?.alive || me.status === 'dead') break;
  }
  const qq = Hh.quest;
  return { none: false, ok: !!(qq && qq.done >= qq.need && qq.ok) || (c.owner === clan), name: c.name, resist0, troops0, saku } as const;
}
for (const f of files) for (const old of [true, false]) {
  let tried = 0, ok = 0, none = 0; const names: Record<string, number> = {}; let res = 0, tr = 0;
  for (let i = 0; i < N; i++) {
    const t = await trial(f, 7000 + i * 13, old);
    if (t.none) { none++; continue; }
    tried++; if (t.ok) ok++; SUM[old ? 'old' : 'neu'][0]++; if (t.ok) SUM[old ? 'old' : 'neu'][1]++; names[t.name] = (names[t.name] ?? 0) + 1; res += t.resist0; tr += t.troops0;
  }
  console.log(`${f.split('/').pop()} ${old ? '旧' : '新'}: 果たした ${ok}/${tried}（${tried ? Math.round(ok / tried * 100) : 0}%） 主命なし${none} 城 ${Object.entries(names).map(([k, v]) => `${k}${v}`).join('・')} 城の手強さ平均${tried ? Math.round(res / tried) : 0} 率いた兵平均${tried ? Math.round(tr / tried) : 0}`);
}
setMode(false);
const pc = (x: number[]) => x[0] ? Math.round(x[1] / x[0] * 100) : 0;
console.log(`まとめ: 旧 ${SUM.old[1]}/${SUM.old[0]}（${pc(SUM.old)}%） 新 ${SUM.neu[1]}/${SUM.neu[0]}（${pc(SUM.neu)}%） 加勢の付いた出陣${KASEI} 期日の猶予${EXT}`);
if (SUM.neu[0] && pc(SUM.neu) < 50) errs.push('新しい攻略の主命が半分も果たせない');
if (SUM.neu[0] && pc(SUM.neu) <= pc(SUM.old)) errs.push('新しい攻略の主命が旧より果たせない');
if (FAR) errs.push(`8里より遠い城を攻略の主命にした（${FAR}）`);
if (files.length > 1 && !KASEI) errs.push('主君の加勢が一度も付かない');
if (errs.length) { console.log('NG', errs); process.exit(1); } else console.log('OK');
