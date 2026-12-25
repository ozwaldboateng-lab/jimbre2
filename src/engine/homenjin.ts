// 方面の陣立てを武将の画面で（SPEC_v3 13.3・PLAN_v3 2-5）: 方面軍団長は大名の画面へ移らず、武将の画面から
// - 方面の方針（攻略・防衛・軍備増強）と攻略目標（家か城）を決める。方面の軍勢は月の初めに、方針に従って大名のAIが陣触・進軍する
// - 方面の軍勢（与力・家臣の部隊）一つひとつに「この城へ向かえ」と下知する（Army.geko）。下知は方針より先に従う。城が落ちれば解ける
// - 与力が下知を渋っている月（shinpuku.ts）は、その部隊は動かない
import { relUp } from './najimi';
import { addIki } from './ikikata';
import { netami, netamiText } from './kachu';
import { homenOf, setHomenPolicy } from './career';
import { frontArmies } from './fronts';
import { allowedClan, goalOf } from './homenshin';
import { frontSteps } from './kouryaku';
import * as R from './rules';
import { shinMoveBlock, shinOf } from './shinpuku';
import { onOf } from './on';
import { addKura, kuraGold } from './ryo';
import { setGov } from './joshu';
import { clanName, hostile } from './state';
import type { Army, Castle, FrontPolicy, GameState, General } from './types';

export const JIN = { RANGE: R.hx(6), MAX: 10 }; // 下知・目標にできるのは、方面の城から6里までの敵の城のうち、近い10城
const meClan = (s: GameState) => s.generals[s.hero!.id].clan;
// 方面の軍勢（主人公が自ら率いる軍勢は除く）
export function jinArmies(s: GameState): Army[] { const f = homenOf(s); return f ? frontArmies(s, f).filter((a) => !a.heroLed) : []; }
// 下知・目標にできる敵の城（近い順）
export function jinCastles(s: GameState): Castle[] {
  const f = homenOf(s), clan = meClan(s); if (!f || !clan) return [];
  const mine = f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan);
  const front = frontSteps(s, clan, mine); /* 間に他家の城を挟まず、道のりで行ける城だけ（第33段） */
  const d = (c: Castle) => front.get(c.i) ?? Infinity;
  return s.castles.filter((c) => c.owner && hostile(s, clan, c.owner) && mine.length && d(c) <= JIN.RANGE).sort((x, y) => d(x) - d(y)).slice(0, JIN.MAX);
}
// 攻略目標にできる家（下知できる城の家と、方面の目標の家）
export function jinClans(s: GameState): string[] {
  const g = goalOf(s), out = new Set<string>(jinCastles(s).map((c) => c.owner!));
  if (g && s.clans[g.clan]?.alive) out.add(g.clan);
  return [...out];
}
export function jinPolicy(s: GameState, p: FrontPolicy, target: string | null): { ok: boolean; text: string } {
  const f = homenOf(s); if (!f) return { ok: false, text: '方面を任されていない' };
  if (p === 'attack' && !target) { const g = goalOf(s); target = g && s.clans[g.clan]?.alive ? `clan:${g.clan}` : null; }
  // 第18段: 担当の家（と願い出て許された家）だけを目標にできる
  if (p === 'attack' && target) { const [k, v] = target.split(':'), owner = k === 'clan' ? v : s.castles[+v]?.owner ?? null; if (!allowedClan(s, owner)) return { ok: false, text: `${clanName(s, owner)}家は担当の外。攻めるには、主君に願い出て許しを得る` }; }
  return { ok: true, text: setHomenPolicy(s, p, target) };
}
// 下知: 部隊に行き先の城を命じる（null で解く）
export function geko(s: GameState, armyId: number, ci: number | null): { ok: boolean; text: string } {
  const a = jinArmies(s).find((x) => x.id === armyId); if (!a) return { ok: false, text: '方面の軍勢ではない' };
  const g = s.generals[a.main], who = `${g?.name ?? '？'}隊`;
  if (ci === null) { a.geko = undefined; return { ok: true, text: `${who}への下知を解いた（方面の方針に従って動く）。` }; }
  const c = s.castles[ci]; if (!c || !jinCastles(s).includes(c)) return { ok: false, text: '方面から届く敵の城だけ' };
  if (!allowedClan(s, c.owner)) return { ok: false, text: `${c.name}（${clanName(s, c.owner)}家）は担当の外。攻めるには、主君に願い出て許しを得る` };
  a.geko = ci;
  const sb = shinMoveBlock(s, a.main);
  return { ok: true, text: `${who}に${c.name}（${clanName(s, c.owner!)}家）へ向かえと下知した。${sb ? `ただし${sb}` : '月の初めに動き出す。'}` };
}
export const gekoLabel = (s: GameState, a: Army) => (a.geko !== undefined ? `${s.castles[a.geko].name}へ` : '方針に従う');

// ───────── 方面の人事（人の札から）: 方面の城の城主を据える・与力に恩賞 ─────────
// 恩賞は方面の蔵（主家からの預かり）から出す。主家への恩と、自分との親しさが上がる（心服 = 20＋親しさ×0.5＋恩×0.4）。同じ者には月に一度
// 城主に据えるのは、方面の城（自分が城主の城を除く）に与力を。据えた者は親しさ+、外された与力は親しさ−
export const HJIN = { ONSHO: 300, ONSHO_ON: 8, ONSHO_REL: 5, GOV_REL: 8, OUT_REL: -10 };
type JX = { id: string; rel: Record<string, number>; hjOn?: Record<string, number> };
const JH = (s: GameState) => s.hero as unknown as JX;
const isMine = (s: GameState, g: General) => g.yoriki === JH(s).id && g.clan === meClan(s) && !['dead', 'captive', 'ronin', 'young'].includes(g.status);
export function onshoBlock(s: GameState, g: General): string | null {
  if (!homenOf(s)) return '方面を任されていない';
  if (!isMine(s, g)) return '方面の与力だけ';
  if (JH(s).hjOn?.[g.id] === s.turn) return '恩賞は同じ者に月に一度';
  if (kuraGold(s) < HJIN.ONSHO) return `方面の蔵に${HJIN.ONSHO}貫ない`;
  return null;
}
export function onsho(s: GameState, g: General): { ok: boolean; text: string } {
  const why = onshoBlock(s, g); if (why) return { ok: false, text: why };
  const H = JH(s), n0 = shinOf(s, g);
  addKura(s, -HJIN.ONSHO); g.on = Math.min(100, onOf(g) + HJIN.ONSHO_ON); H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, HJIN.ONSHO_REL)); (H.hjOn ??= {})[g.id] = s.turn;
  const nt = netamiText(netami(s, g, false)); // 同じ由来の者が妬む（第4段）
  addIki(s, 'jin'); // 恩賞は仁者の数え
  return { ok: true, text: `方面の蔵から${g.name}に恩賞${HJIN.ONSHO}貫を与えた（心服${n0} → ${shinOf(s, g)}）。${nt}` };
}
// 据えられる方面の城（自分が城主の城を除く）
export function govSeats(s: GameState): Castle[] {
  const f = homenOf(s), clan = meClan(s); if (!f) return [];
  return f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan && c.governor !== JH(s).id);
}
export function govBlock(s: GameState, g: General, c: Castle): string | null {
  if (!homenOf(s)) return '方面を任されていない';
  if (!isMine(s, g)) return '方面の与力だけ';
  if (!govSeats(s).includes(c)) return '方面の城（自分が城主の城を除く）だけ';
  if (c.governor === g.id) return 'すでにその城の城主';
  if (g.status === 'army') return '出陣中';
  return null;
}
export function setHomenGov(s: GameState, g: General, c: Castle): { ok: boolean; text: string } {
  const why = govBlock(s, g, c); if (why) return { ok: false, text: why };
  const H = JH(s), old = c.governor ? s.generals[c.governor] : null;
  setGov(s, c, g);
  H.rel[g.id] = Math.min(100, (H.rel[g.id] ?? 0) + relUp(s, g.id, HJIN.GOV_REL));
  if (old && old.yoriki === H.id) H.rel[old.id] = Math.max(-100, (H.rel[old.id] ?? 0) + HJIN.OUT_REL);
  const nt = netamiText(netami(s, g, true, `gov${c.i}`));
  return { ok: true, text: `${g.name}を${c.name}の城主に据えた${old ? `（${old.name}は城主を解かれ、面白く思っていない）` : ''}。${nt}` };
}
