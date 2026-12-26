// 大寺（第37段）: 延暦寺・高野山・根来寺。大名ではなく、城を持つ寺（城の持ち主は国人衆と同じく null、Castle.tera に寺のid）。
// 自ら攻めはしない。僧兵が籠もり、寄進すれば檀越として民が落ち着き、焼けば金蔵を得るかわりに仏法の敵と謗られる
import { TERA, TERA_BURNED, TERA_IDS, type TeraId } from '../data/tera';
import { HEXES } from './map';
import * as R from './rules';
import { castleShu } from './shushi';
import { addLog, clanCastles, clanName } from './state';
import type { Castle, GameState } from './types';
const T = R.TERA_R;
type TS = NonNullable<GameState['tera']>[string];
export const teraState = (s: GameState, id: string): TS => ((s.tera ??= {})[id] ??= { favor: {} });
export const teraCastle = (s: GameState, id: string) => s.castles.find((c) => c.id === id) ?? null;
export const teraAlive = (s: GameState, id: string) => teraCastle(s, id)?.tera === id;
export const favorOf = (s: GameState, id: string, clan: string) => s.tera?.[id]?.favor[clan] ?? T.FAVOR0;
// 寺を焼いた国の宗旨を減らす（その国のすべての城）
function cutShu(s: GameState, c: Castle, id: TeraId) {
  const p = HEXES[c.hex].p, sect = TERA[id].sect;
  for (const k of s.castles) if (HEXES[k.hex].p === p) (k.shuCut ??= {})[sect] = T.SHU_CUT;
}
// 始め: 健在の寺の城に僧兵を籠もらせる。シナリオの始めにもう焼かれている寺は焼け跡に（古いセーブにも）
export function initTera(s: GameState, garrisonMax: (c: Castle) => number) {
  if (s.tera) return;
  s.tera = {};
  const burned = TERA_BURNED[s.scenario ?? '1560'] ?? [];
  for (const id of TERA_IDS) {
    const c = teraCastle(s, id); if (!c) continue;
    const st = teraState(s, id), b = burned.find(([x]) => x === id);
    if (b) { st.burnedAt = -1; st.year = b[1]; st.byName = b[2]; cutShu(s, c, id); continue; }
    if (c.owner) continue; /* だれかの城になっていれば寺としては扱わない */
    c.tera = id; c.garrison = garrisonMax(c);
  }
}
// 仏法の敵: 寺を焼いた家（36か月）。誰にでも攻める名分がある
export const isHoteki = (s: GameState, clan: string | null) => !!clan && s.hoteki?.[clan] !== undefined && s.turn - s.hoteki[clan] <= T.HOTEKI_MONTHS;
// 寺の城を攻めた（bakufu.onAttack）: その寺の好みは0、ほかの寺は−20
export function onTeraAttacked(s: GameState, att: string, c: Castle | null) {
  if (!c?.tera) return;
  for (const id of TERA_IDS) { const st = teraState(s, id); st.favor[att] = id === c.tera ? 0 : Math.max(0, favorOf(s, id, att) - T.ATTACK_FAVOR); }
}
// 寺の城が落ちた（ops.captureCastle）: 焼き討ち
export function onTeraTaken(s: GameState, c: Castle, by: string) {
  const id = c.tera as TeraId | undefined; if (!id) return;
  const D = TERA[id], st = teraState(s, id);
  delete c.tera;
  st.burnedAt = s.turn; st.by = by; st.byName = clanName(s, by); st.year = s.year;
  cutShu(s, c, id);
  const C = s.clans[by];
  C.gold += D.gold;
  C.prestige = Math.max(0, C.prestige - T.PRESTIGE);
  (s.hoteki ??= {})[by] = s.turn;
  let hit = 0;
  for (const k of clanCastles(s, by)) if (castleShu(k)[D.sect] >= T.HOTEKI_MIN) { k.chian = Math.max(0, k.chian - T.HOTEKI_CHIAN); hit++; }
  for (const x of TERA_IDS) teraState(s, x).favor[by] = 0;
  addLog(s, `${clanName(s, by)}家が${D.name}を焼き討ちにした。堂塔はことごとく灰となった。寺領と金蔵を取り上げ（金+${D.gold.toLocaleString()}貫）、仏法の敵と謗られる（威信−${T.PRESTIGE}、${D.sect === 'tendai' ? '天台' : '真言'}の濃い自家の城${hit}か所の治安−${T.HOTEKI_CHIAN}、${T.HOTEKI_MONTHS}か月は誰にでも攻める名分がある）。`, 'castle', true);
}
// 寄進
export function kishinBlock(s: GameState, clan: string, id: string): string | null {
  if (!teraAlive(s, id)) return '寺はもうない';
  if (isHoteki(s, clan)) return '仏法の敵の寄進は受けない';
  const at = s.tera?.[id]?.kishinAt?.[clan];
  if (at !== undefined && s.turn - at < T.KISHIN_MONTHS) return `次の寄進は${at + T.KISHIN_MONTHS - s.turn}か月後から`;
  if (favorOf(s, id, clan) >= 100) return 'これ以上は上がらない';
  if (s.clans[clan].gold < T.KISHIN) return `金${T.KISHIN.toLocaleString()}貫が要る`;
  return null;
}
export function kishin(s: GameState, clan: string, id: string): boolean {
  if (kishinBlock(s, clan, id)) return false;
  const st = teraState(s, id);
  s.clans[clan].gold -= T.KISHIN;
  st.favor[clan] = Math.min(100, favorOf(s, id, clan) + T.KISHIN_UP);
  (st.kishinAt ??= {})[clan] = s.turn;
  addLog(s, `${TERA[id as TeraId].name}に金${T.KISHIN.toLocaleString()}貫を寄進した（好み${st.favor[clan]}）。`, 'info', clan === s.player);
  return true;
}
export const isDanotsu = (s: GameState, id: string, clan: string) => teraAlive(s, id) && favorOf(s, id, clan) >= T.DANOTSU;
// 檀越の治安（毎月）: 好み70以上の寺の宗旨が15%以上の城
export function teraChian(s: GameState, c: Castle): [string, number][] {
  if (!c.owner) return [];
  const r = castleShu(c), out: [string, number][] = [];
  for (const id of TERA_IDS) if (isDanotsu(s, id, c.owner) && r[TERA[id].sect] >= T.DANOTSU_MIN) out.push([`${TERA[id].name}の檀越`, T.DANOTSU_CHIAN]);
  return out;
}
// 毎月: 好みは並へ少しずつ戻る
export function monthTera(s: GameState) {
  for (const id of TERA_IDS) { const st = s.tera?.[id]; if (!st) continue; for (const [k, v] of Object.entries(st.favor)) { if (!s.clans[k]?.alive) { delete st.favor[k]; continue; } st.favor[k] = v > T.FAVOR0 ? Math.max(T.FAVOR0, v - T.DECAY) : Math.min(T.FAVOR0, v + T.DECAY); } }
}
// AI: 城の少ない家は寺を攻めない
export const aiTeraOk = (s: GameState, clan: string, c: Castle | null | undefined) => !c?.tera || (c.tera !== 'koyasan' && clanCastles(s, clan).length >= T.AI_CASTLES);
