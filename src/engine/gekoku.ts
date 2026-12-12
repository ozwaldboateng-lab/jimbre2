// 下剋上（PLAN_v3 第13段）: 方面軍団長・家中第一の臣（段6・7）の先の道。謀反・跡目の評定・隠居のほかに、当主の座を奪う道。
// 名声と功績が高く、家中の重臣（城主・方面軍団長）の一定の割合が「味方」なら、重臣たちが「この方こそ当主にふさわしい」と訴え出る。
// 受ければ、当主に隠居を迫る（押込）。舌戦で決まり（味方の重臣が助けの手）、勝てば当主は隠居して一門に下がり、主人公が家を継いで大名の遊び方へ。
// 敵方の重臣は恩が下がり、何人かは出奔する。負ければ主君との親しさが大きく下がり、疑いが積もる（詰問・謀反の前夜の流れへ）。退ければ、訴えた重臣との親しさが少し下がる。
// 斎藤道三の美濃の国盗りの形（家中の支持で主を退け、自ら国主となる）
import { haOf, jushinOf } from './hitto';
import { tierOf } from './ladder';
import { opens } from './shikumi';
import { desert } from './ops';
import { unbindAll } from './ryo';
import { zMikomi, zRoll } from './zessen';
import { addLog, clanName, rand } from './state';
import type { GameState, General } from './types';

export const GEKO = {
  FAME: 60, MERIT: 700, RATIO: 0.6, MIN_JU: 3, // 訴えの起きる条件: 名声60・功績700・重臣3人以上のうち6割が味方
  COOL: 12, // 退けたか、しくじったあと、次に訴えが起きるまで（か月）
  P0: 0.2, SUP_W: 0.5, FAME_W: 200, FAVOR_W: 400, // 押込の見込み: 0.2＋味方の割合×0.5＋(名声−60)÷200−(主君との親しさ−50)÷400（主君に好かれているほど言い出しにくい）
  REFUSE_REL: 5, // 退けた時、訴えた重臣との親しさ
  LOSE_FAVOR: 30, LOSE_UTA: 35, // しくじった時: 主君との親しさ−30・疑い+35
  TEKI_ON: 20, DESERT_P: 0.35, // 成った時、敵方の重臣の主家への恩−20、35%で出奔
};
type GX = { id: string; favor: number; fame?: number; rel: Record<string, number>; utagai?: number; mode?: string; gekoku?: { turn: number; by: string[] }; gekokuAt?: number; career?: { steps: string[] } };
const X = (s: GameState) => s.hero as unknown as GX | undefined;
const meOf = (s: GameState) => s.generals[X(s)!.id];
const alive = (g: General | undefined): g is General => !!g && !['dead', 'captive', 'young', 'ronin'].includes(g.status);

// 機運: 条件ごとの今の値と、満たしていない条件
export function gekokuState(s: GameState) {
  const H = X(s); if (!H) return null;
  const me = meOf(s), t = tierOf(s);
  if (!me.clan || t < 6 || t > 7 || !opens(s, 'gekoku')) return null;
  const L = s.clans[me.clan]?.leader ? s.generals[s.clans[me.clan].leader!] : undefined;
  if (!L || L.id === me.id) return null;
  const all = jushinOf(s).filter(alive), mikata = all.filter((g) => haOf(s, g) === 'mikata'), teki = all.filter((g) => haOf(s, g) === 'teki');
  const ratio = all.length ? mikata.length / all.length : 0, fame = H.fame ?? 0, merit = Math.round(me.merit);
  const lack: string[] = [];
  if (fame < GEKO.FAME) lack.push(`名声${fame}／${GEKO.FAME}`);
  if (merit < GEKO.MERIT) lack.push(`功績${merit}／${GEKO.MERIT}`);
  if (all.length < GEKO.MIN_JU) lack.push(`家中の重臣${all.length}／${GEKO.MIN_JU}人`);
  else if (ratio < GEKO.RATIO) lack.push(`味方の重臣${mikata.length}／${Math.ceil(all.length * GEKO.RATIO)}人（${Math.round(GEKO.RATIO * 100)}%）`);
  return { lord: L, all, mikata, teki, ratio, fame, merit, lack, ripe: !lack.length };
}
export const gekokuOf = (s: GameState) => { const H = X(s), g = H?.gekoku; return g && gekokuState(s) ? g : null; };
// 押込の見込み
export function oshikomeP(s: GameState): number {
  const st = gekokuState(s); if (!st) return 0;
  const H = X(s)!;
  return Math.max(0.05, Math.min(0.9, GEKO.P0 + st.ratio * GEKO.SUP_W + (st.fame - GEKO.FAME) / GEKO.FAME_W - (H.favor - 50) / GEKO.FAVOR_W));
}
// 一行の見え方（家中・方面の欄）
export function gekokuLine(s: GameState): string | null {
  const st = gekokuState(s); if (!st) return null;
  if (gekokuOf(s)) return '下剋上: 重臣たちが訴え出ている。応えるかどうか決める時';
  if (st.ripe) return `下剋上の機運は熟した（味方の重臣${st.mikata.length}／${st.all.length}人）。近く重臣たちが訴え出るかもしれない`;
  return `下剋上の機運: ${st.lack.join('・')}`;
}
// 毎月: 機運が熟していれば、重臣たちが訴え出る
export function gekokuMonth(s: GameState): string[] {
  const H = X(s), st = gekokuState(s); if (!H || !st) return [];
  if (H.gekoku) { if (s.turn - H.gekoku.turn > 3) { H.gekoku = undefined; H.gekokuAt = s.turn; return ['重臣たちの訴えに応えずにいるうちに、機運はしぼんだ。']; } return []; }
  if (!st.ripe || (H.gekokuAt !== undefined && s.turn - H.gekokuAt < GEKO.COOL)) return [];
  H.gekoku = { turn: s.turn, by: st.mikata.map((g) => g.id) };
  addLog(s, `${st.mikata.slice(0, 3).map((g) => g.name).join('・')}ら重臣が、${meOf(s).name}こそ当主にふさわしいと訴え出た。`, 'info', true);
  return [`${st.mikata.map((g) => g.name).join('・')}ら重臣${st.mikata.length}人が、密かに訪ねてきた。「${st.lord.name}様では家は保てませぬ。御身こそ当主にふさわしい」${H.mode === 'ryoshu' ? '（城下へ出て応える）' : ''}`];
}
// 退ける
export function refuse(s: GameState): string {
  const H = X(s), g = gekokuOf(s); if (!H || !g) return '訴えは出ていない';
  for (const id of g.by) H.rel[id] = (H.rel[id] ?? 0) - GEKO.REFUSE_REL;
  H.gekoku = undefined; H.gekokuAt = s.turn;
  addLog(s, `${meOf(s).name}は重臣たちの訴えを退けた。`, 'info', true);
  return `重臣たちの訴えを退けた（訴えた重臣との親しさ−${GEKO.REFUSE_REL}）。主君は何も知らない。`;
}
// 押込を決める（舌戦で決まっていればその勝ち負け）。lord が true なら家を継いだ
export function oshikome(s: GameState): { ok: boolean; lord?: boolean; text: string } {
  const H = X(s), st = gekokuState(s); if (!H || !st || !gekokuOf(s)) return { ok: false, text: '訴えは出ていない' };
  const me = meOf(s), C = s.clans[me.clan!], L = st.lord, cn = clanName(s, me.clan!), p = oshikomeP(s), mk = zMikomi(s, p);
  H.gekoku = undefined; H.gekokuAt = s.turn;
  if (!zRoll(s, p)) {
    H.favor = Math.max(0, H.favor - GEKO.LOSE_FAVOR); H.utagai = Math.min(100, (H.utagai ?? 0) + GEKO.LOSE_UTA);
    addLog(s, `${me.name}が${L.name}に隠居を迫ったが、退けられた。`, 'info', true);
    return { ok: false, text: `${L.name}に隠居を迫ったが、退けられた（${mk}）。主君との親しさ−${GEKO.LOSE_FAVOR}・疑い+${GEKO.LOSE_UTA}。もはや主君の目は険しい` };
  }
  // 成った: 当主は隠居して一門に下がり、主人公が家を継ぐ
  unbindAll(s); // 領主の画面で結んだ領の蔵を解く（金は家の蔵に）
  C.leader = me.id; me.rank = 0; L.kin = true;
  (L as General & { inkyo?: boolean }).inkyo = true;
  for (const f of s.fronts ?? []) if (!f.vacant && f.leader === L.id) { f.vacant = true; f.policy = 'defend'; f.target = null; }
  const gone: string[] = [];
  for (const g of st.teki) { g.on = Math.max(0, (g.on ?? 60) - GEKO.TEKI_ON); if (rand(s) < GEKO.DESERT_P) { desert(s, g, `${g.name}は下剋上を良しとせず、${cn}家を去った`); gone.push(g.name); } }
  addLog(s, `${me.name}が${L.name}を隠居させ、${cn}家の当主となった（下剋上）。`, 'info', true);
  return { ok: true, lord: true, text: `重臣${st.mikata.length}人を背に${L.name}に隠居を迫り、${cn}家の当主となった（${mk}）。${L.name}は隠居して一門に下がった。${gone.length ? `${gone.join('・')}は下剋上を良しとせず家を去った。` : ''}${st.teki.length ? `敵方の重臣${st.teki.length}人の恩は薄れている。` : ''}` };
}
