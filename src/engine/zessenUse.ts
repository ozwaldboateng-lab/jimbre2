// 舌戦を使う所（PLAN_v3 第8段）: 評定の献策・取次・跡目の評定を、舌戦で決める（zessen.ts）。
// 目通り（roninkake.ts）と詰問の申し開き（ryokake.ts）は、それぞれの場面の中で始める。
// ここは武将の画面の窓から始めるもの。決着は各所の決まり（heroKensaku・doTori・decideAtome）にそのまま渡す（見込みの振りを舌戦の勝ち負けに）。
import type { Beat } from '../data/story_toshiie';
import { atomeOf, atomeSupport, atomeWays, decideAtome, rivalOf, ATOME_NAME, type AtomeWay } from './atome';
import { fukushinOf } from './fukushin';
import { gekokuOf, gekokuState, oshikome, oshikomeP } from './gekoku';
import { note } from './hero';
import { haOf, isHitto, jushinOf, shikiru } from './hitto';
import { heroKensaku, heroKensakuChance, kenWhat } from './ryohyojo';
import { doTori, toriBlock, toriTargets, TORI_NAME, type ToriKind } from './toritsugi';
import * as ZS from './zessen';
import type { GameState, General } from './types';

let last: string | null = null;
let lordText: string | null = null; // 跡目の評定で家督を継いだ（画面は inherit へ）
export const takeLast = () => { const t = last; last = null; return t; };
export const takeLord = () => { const t = lordText; lordText = null; return t; };
let gekoText: string | null = null; // 下剋上で当主になった（画面は gekokuInherit へ）
export const takeGeko = () => { const t = gekoText; gekoText = null; return t; };
const alive = (g: General | undefined): g is General => !!g && !['dead', 'captive', 'young', 'ronin'].includes(g.status);
// 味方の助け手: 第一の臣なら派閥の味方の重臣、ほかは腹心
function alliesOf(s: GameState, foe: string): string[] {
  const hs = isHitto(s) ? jushinOf(s).filter((g) => haOf(s, g) === 'mikata') : fukushinOf(s);
  return hs.filter((g) => alive(g) && g.id !== foe).map((g) => g.id);
}

// ───────── 評定の献策 ─────────
// 仕切る月（第一の臣が評定を仕切る）は舌戦なしで通る（null を返す。画面はそのまま heroKensaku）
export function kenBeats(s: GameState, choice: string): Beat[] | null {
  if (shikiru(s)) return null;
  const H = s.hero as unknown as { kenTopic?: { turn: number; k: unknown; obj?: string } }, t = H.kenTopic; if (!t || t.turn !== s.turn || !t.k) return null;
  const me = s.generals[s.hero!.id], L = me.clan ? s.clans[me.clan].leader : null, foe = t.obj ?? L; if (!foe) return null;
  const what = kenWhat(s, t.k as Parameters<typeof kenWhat>[1], choice), o = s.generals[foe];
  const z = ZS.begin(s, { kind: 'ken', p: heroKensakuChance(s, t.obj ?? null), foe, allies: alliesOf(s, foe), arg: choice, head: '評定の献策' }); if (!z) return null;
  return [
    { head: '評定の献策', bg: 'zashiki_day', text: `評定の間。${me.name}は進み出て、「${what}」と述べた。${t.obj ? `${o.name}が異を唱えた。` : `${o.name}が、黙ってこちらを見ている。`}` },
    ...ZS.roundBeats(s, z),
  ];
}
ZS.onResolve('ken', (s, _win, z) => {
  const r = heroKensaku(s, z.arg ?? ''); if (r.tried) s.hero!.jun++; // 書き留めは場面のあと画面が（ronAfter）
  last = r.text;
  return [...(r.who && r.line ? [{ head: z.head, who: r.who, text: r.line }] : []), { head: z.head, text: r.text }];
});

// ───────── 取次 ─────────
export function toriBeats(s: GameState, to: string, kind: ToriKind): Beat[] | null {
  if (toriBlock(s)) return null; // できない時は画面がそのまま理由を出す
  const t = toriTargets(s).find((x) => x.clan === to); if (!t || !(kind === 'kosan' ? t.kosan.ok : t.waboku.ok)) return null;
  const lead = s.clans[to]?.leader; if (!lead || !alive(s.generals[lead])) return null;
  const z = ZS.begin(s, { kind: 'tori', p: kind === 'kosan' ? t.kosan.p : t.waboku.p, foe: lead, allies: alliesOf(s, lead), arg: `${to}:${kind}`, head: `取次 ― ${t.name}家` }); if (!z) return null;
  return [
    { head: z.head, bg: 'zashiki_day', text: `${t.name}家の当主${s.generals[lead].name}と対面した。${TORI_NAME[kind]}を説く。${kind === 'waboku' ? '（主君の許しが出なければ、話はそこまで）' : ''}` },
    ...ZS.roundBeats(s, z),
  ];
}
ZS.onResolve('tori', (s, _win, z) => {
  const [to, kind] = (z.arg ?? '').split(':');
  const r = doTori(s, to, kind as ToriKind); if (r.tried || r.ok) s.hero!.jun++;
  last = r.text;
  return [{ head: z.head, text: r.text }];
});

// ───────── 跡目の評定（後見・継ぐ）─────────
export function atomeBeats(s: GameState, way: AtomeWay): Beat[] | null {
  if (way !== 'kouken' && way !== 'tsugu') return null;
  const a = atomeOf(s); if (!a) return null;
  const w = atomeWays(s).find((x) => x.way === way); if (!w || w.block) return null;
  const heir = s.generals[a.heir], rv = rivalOf(s), foe = rv ?? heir; if (!foe) return null;
  const sup = atomeSupport(s);
  const z = ZS.begin(s, { kind: 'atome', p: w.p, foe: foe.id, allies: sup.mikata.filter(alive).map((g) => g.id), arg: way, head: '跡目の評定' }); if (!z) return null;
  return [
    { head: '跡目の評定', bg: 'zashiki_night', text: `重臣が居並ぶ広間。${ATOME_NAME[way]}と名乗り出た。${rv ? `${rv.name}が真っ向から異を唱える。` : `${heir.name}を推す者たちが、口を開いた。`}` },
    ...ZS.roundBeats(s, z),
  ];
}
ZS.onResolve('atome', (s, _win, z) => {
  const r = decideAtome(s, z.arg as AtomeWay);
  if (r.lord) { note(s, r.text); lordText = r.text; } else last = r.text;
  return [{ head: z.head, text: r.text }];
});

// ───────── 下剋上（押込: 当主に隠居を迫る。第13段）─────────
export function gekokuBeats(s: GameState): Beat[] | null {
  const st = gekokuState(s); if (!st || !gekokuOf(s)) return null;
  const L = st.lord;
  const z = ZS.begin(s, { kind: 'gekoku', p: oshikomeP(s), foe: L.id, allies: st.mikata.filter(alive).map((g) => g.id), head: '押込' }); if (!z) return null;
  return [
    { head: '押込', bg: 'zashiki_night', text: `夜更けの広間に、${st.mikata.map((g) => g.name).slice(0, 4).join('・')}ら重臣が居並ぶ。上座の${L.name}の顔がこわばった。` },
    { who: L.id, bg: 'zashiki_night', text: 'これは何の真似じゃ' },
    ...ZS.roundBeats(s, z),
  ];
}
ZS.onResolve('gekoku', (s, _win, z) => {
  const r = oshikome(s);
  if (r.lord) { note(s, r.text); gekoText = r.text; } else { note(s, r.text); last = r.text; }
  return [{ head: z.head, text: r.text }];
});
