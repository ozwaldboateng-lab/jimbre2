// 融合の第三段: 宿老の主人公が、攻略の総大将として自ら軍勢を率いる（物語の外）。
// 自分の城（なければ今いる自家の城）の城兵と手勢で軍勢を立て、地図の上で動かし、敵の城や軍勢へ出陣を命じる。
// 軍勢は大名のAIには動かさせない（月の初めに主人公の命じた位置と命令へ戻す）。合戦は自ら采配するなら合戦の画面で、軍勢の全部隊を動かせる
import { heiCap, type Act } from './hero';
import { NEIGHBORS, hexDist } from './map';
import { attackTargets, pathTo, reachable, stepCost } from './move';
import { formArmy, moveArmy } from './ops';
import { orderAttack } from './orders';
import * as R from './rules';
import { castleAt, garrisonMax, hexOwner, hostile, occupancy, rand } from './state';
import { tierOf } from './ladder';
import { frontSteps, kaseiOf, kouryakuUntil } from './kouryaku';
import { allowedClan } from './homenshin';
import { ashiRoom, hireAshi } from './money';
import { homeOf, wari, wariBlock, wariRoom } from './doin';
import { addKura, azuFront, hasKura, kuraGold } from './ryo';
import type { Army, Castle, GameState } from './types';

export const LEAD = { SHARE: 0.6, MIN: 500, SHARES: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8], FOOD_COST: 0.02 }; // 城兵の何割を連れるか（既定6割）。五百人に満たなければ出られない。兵糧は兵×か月×0.02貫を領の蔵から
export const leading = (s: GameState): Army | null => { const id = s.hero?.leads; return id !== undefined && s.armies[id] ? s.armies[id] : null; };
// 出陣の道（DESIGN_direct.md 4.1）: mei 主君の命（攻略の大役。願い出て許された時も）・gozume 自分の領の城が攻められている時の後詰・homen 方面軍団長の方面の敵
export type LeadWhy = 'mei' | 'gozume' | 'homen';
export interface LeadTarget { why: LeadWhy; castle?: number; army?: number; hex: number; label: string }
export interface March { why: LeadWhy; castle?: number; army?: number; auto: boolean; stopOnArmy?: boolean; stop?: boolean }
type MX = { march?: March; ryo?: number[]; fuchu?: number };
const MH = (s: GameState) => s.hero as unknown as MX & NonNullable<GameState['hero']>;
const domainIds = (s: GameState) => { const H = MH(s); return [...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])]; };
export function leadTargets(s: GameState): LeadTarget[] {
  const H = MH(s), me = s.generals[H.id], clan = me.clan; if (!clan) return [];
  const out: LeadTarget[] = [];
  const q = H.quest;
  if (q?.kind === 'kouryaku' && q.done < q.need) out.push({ why: 'mei', castle: q.castle, hex: s.castles[q.castle].hex, label: `${s.castles[q.castle].name}（攻略の命）` });
  // 後詰: 自分の領の城の隣に敵の軍勢がいる（城主から）
  if (tierOf(s) >= 4) for (const ci of domainIds(s)) { const c = s.castles[ci]; if (c.owner !== clan) continue; for (const a of Object.values(s.armies)) if (hostile(s, clan, a.clan) && (a.hex === c.hex || NEIGHBORS[c.hex].includes(a.hex)) && !out.some((o) => o.army === a.id)) out.push({ why: 'gozume', army: a.id, hex: a.hex, label: `${c.name}に迫る${s.generals[a.main]?.name ?? '敵'}の軍勢（後詰）` }); }
  // 方面: 方面の城から6里までの敵の城（方面軍団長から）
  if (tierOf(s) >= 6) { const hf = (s.fronts ?? []).find((f) => f.leader === H.id && !f.vacant); const mine = (hf?.castles ?? []).map((i) => s.castles[i]).filter((c) => c.owner === clan);
    for (const c of s.castles) if (c.owner && hostile(s, clan, c.owner) && allowedClan(s, c.owner) && mine.some((m) => hexDist(m.hex, c.hex) <= R.hx(6)) && !out.some((o) => o.castle === c.i)) out.push({ why: 'homen', castle: c.i, hex: c.hex, label: `${c.name}（方面の敵）` }); }
  return out;
}
// 出す城: いまいる自家の城と、自分の領の城（城兵がいるもの）
export function leadFrom(s: GameState): Castle[] {
  const H = MH(s), me = s.generals[H.id], ids = new Set<number>([H.town, ...domainIds(s)]);
  return [...ids].map((i) => s.castles[i]).filter((c) => c && c.owner === me.clan);
}
const enough = (s: GameState, x: Castle, share: number) => Math.min(heiCap(s), Math.round(Math.min(x.garrison, garrisonMax(x)) * share) + (s.hero!.ie?.shu ?? 0)) >= LEAD.MIN;
export function canLead(s: GameState, from?: number, share = LEAD.SHARE): string | null {
  const H = s.hero!, me = s.generals[H.id];
  if (!me.clan) return '主家に仕える身だけ';
  if (me.rank > 1) return '侍大将になってから';
  if (!leadTargets(s).length) return tierOf(s) >= 6 ? '攻略の命か、方面の敵か、後詰の時だけ' : tierOf(s) >= 4 ? '攻略の命を受けているか（評定で出陣を願い出られる）、自分の城が攻められている時（後詰）だけ' : '攻略の主命を受けている時だけ';
  if (H.field || H.army !== null && H.army !== undefined) return '城下にいる時だけ';
  const fs = leadFrom(s), c = from !== undefined ? s.castles[from] : (fs.find((x) => x.i === H.town) ?? fs[0]);
  if (!c || !fs.includes(c) || !enough(s, c, share)) { // 出られない時は、出られるいちばん近い自家の城を教える
    const here = s.castles[H.town], alt = s.castles.filter((x) => x.owner === me.clan && x.i !== c?.i && enough(s, x, share)).sort((x, y) => hexDist(x.hex, here.hex) - hexDist(y.hex, here.hex))[0];
    const base = !c || c.owner !== me.clan ? '自家の城の城下から出陣する' : `${c.name}の兵では${LEAD.MIN}人に満たない`;
    return `${base}${alt ? `（${alt.name}からなら出られる。旅で向かう）` : ''}`;
  }
  return null;
}
export interface LeadOpt { from?: number; share?: number; food?: number; deputy?: string; target?: number; auto?: boolean; stopOnArmy?: boolean }
// 出陣（DESIGN_direct.md 4.2）: 出す城・兵の割合・兵糧・副将・目当て。自動の進軍（4.3）は既定で入
export function lead(s: GameState, opt: LeadOpt = {}): Act {
  const share = opt.share ?? LEAD.SHARE;
  const why = canLead(s, opt.from, share);
  if (why) return { ok: false, text: why };
  const H = MH(s), me = s.generals[H.id], fs = leadFrom(s);
  const c = opt.from !== undefined ? s.castles[opt.from] : (fs.find((x) => x.i === H.town) ?? fs[0]);
  const ride = c.i !== H.town; // 自分の領のよその城から出す: 早馬で駆けつける
  const cap = heiCap(s), shu = Math.min(H.ie?.shu ?? 0, cap); // 身分の兵の上限まで（手勢を先に）
  const take = Math.min(Math.round(Math.min(c.garrison, garrisonMax(c)) * share), cap - shu);
  const months = Math.max(1, Math.min(4, opt.food ?? R.CARRY_MONTHS));
  const foodCost = hasKura(s) ? Math.round((take + shu) * months * LEAD.FOOD_COST) : 0;
  const azu = !!azuFront(s), fromKura = azu ? Math.min(foodCost, kuraGold(s)) : 0, fromHand = foodCost - fromKura; // 方面軍団長は方面の蔵から、足りない分と、ほかは家の蔵から
  if (fromHand > H.gold) return { ok: false, text: `兵糧${months}か月分に${foodCost}貫が要る（${azu ? `方面の蔵${kuraGold(s)}・` : ''}家の蔵${H.gold}）` };
  // 第十六弾: 攻略の命（願い出も）で出るなら、主君の加勢（与力）が付く。家の動員の余りから（kouryaku.ts）
  const tg0 = leadTargets(s).find((x) => x.hex === opt.target) ?? leadTargets(s)[0];
  const kasei = tg0?.why === 'mei' ? kaseiOf(s, me.clan!, cap) : 0;
  const at = musterHex(s, c);
  if (at === null) return { ok: false, text: '城にも城の周りにも軍勢がひしめいていて、軍勢を出す場所がない' };
  me.status = 'free'; // 本体の軍勢の主将として立てる（立てたあと主人公に戻す）
  const a = formArmy(s, me.clan!, c, me.id, take + shu + kasei, at);
  if (!a) { me.status = 'hero'; return { ok: false, text: '軍勢を出す場所がない' }; }
  if (fromKura) addKura(s, -fromKura); if (fromHand) H.gold -= fromHand;
  c.garrison -= take; if (H.ie) H.ie.shu = 0;
  a.heroLed = true; a.mp = R.MOVE_POINTS; a.acted = false; a.food = months;
  me.status = 'army'; me.army = a.id;
  if (ride) { H.town = c.i; H.hex = c.hex; me.loc = c.i; H.jun++; }
  H.leads = a.id; H.army = a.id; H.joined = s.turn; H.leadShu = shu; (H as { leadKasei?: number }).leadKasei = kasei;
  if (a.hex !== c.hex) { H.hex = a.hex; H.field = true; }
  // 副将（家臣か寄子）: 軍勢の幕僚として隊を率いる
  const dep = opt.deputy ? s.generals[opt.deputy] : undefined;
  if (dep && dep.status !== 'dead' && dep.status !== 'captive' && dep.status !== 'army' && dep.status !== 'camp') { (H as unknown as { depPrev?: string; depId?: string }).depPrev = dep.status; (H as unknown as { depId?: string }).depId = dep.id; dep.status = 'army'; dep.army = a.id; a.staff = [dep.id]; a.deputy = dep.id; }
  // 目当て: 命の城・後詰の敵・方面の敵
  const tg = leadTargets(s).find((x) => x.hex === opt.target) ?? leadTargets(s)[0];
  H.march = tg ? { why: tg.why, castle: tg.castle, army: tg.army, auto: opt.auto ?? true, stopOnArmy: opt.stopOnArmy } : undefined;
  if (H.quest && tg?.why === 'mei') H.quest.joined = true;
  H.jun++;
  return { ok: true, text: `${ride ? `${c.name}へ早馬で駆けつけ、` : ''}${c.name}の城兵${take}・手勢${shu}、${kasei ? `主君の加勢${kasei}、` : ''}合わせて${take + shu + kasei}の軍勢を率いて出陣した（兵糧${months}か月${fromKura ? `・方面の蔵から${fromKura}貫` : ''}${fromHand ? `・家の蔵から${fromHand}貫` : ''}${dep ? `・副将${dep.name}` : ''}）。${tg ? `目当ては${tg.label}。${H.march?.auto ? '月の終わりごとに自動で進み、着けば攻めかかる。' : '地図で動かす。'}` : ''}` };
}
// 副将を軍勢から外す（軍勢を解く・散った時）
function releaseDeputy(s: GameState) {
  const H = s.hero as unknown as { depPrev?: string; depId?: string }, id = H.depId;
  if (!id) return; const g = s.generals[id];
  if (g && g.status === 'army') { g.status = (H.depPrev as typeof g.status) ?? 'kashin'; g.army = null; }
  H.depPrev = undefined; H.depId = undefined;
}
// ───────── 自動の進軍（DESIGN_direct.md 4.3）: 月の終わり（大名たちの月の処理の前）に、足の分だけ目当てへ進み、隣なら攻めかかる ─────────
export function autoMarch(s: GameState): string[] {
  const a = leading(s), H = MH(s), m = H.march;
  if (!a || !m || !m.auto || m.stop) return [];
  const me = s.generals[H.id];
  if (a.routed) { const home = homeCastle(s); if (home && a.hex !== home.hex) { const r = retreat(s); return [`軍勢が崩れたので、${r.text}`]; } return []; }
  if (H.order !== undefined) return [];
  // 目当てが片づいた
  if (m.castle !== undefined && s.castles[m.castle].owner === me.clan) { H.march = undefined; return [`${s.castles[m.castle].name}は自家の城になった。軍勢を解くか、次の目当てを選ぶ。`]; }
  if (m.army !== undefined && !s.armies[m.army]) { H.march = undefined; return ['後詰の目当ての軍勢は退いた。軍勢を解いて城へ戻れる。']; }
  const hex = m.castle !== undefined ? s.castles[m.castle].hex : s.armies[m.army!].hex;
  if (a.morale < R.RETREAT_MORALE) return ['軍勢は立て直しの途中（士気0.5で進む）。'];
  const r = marchStep(s, hex, m.stopOnArmy ?? false);
  return r.text ? [`（自動の進軍）${r.text}`] : [];
}
// 目当てのマスへ一歩: 隣なら攻めかかる。近づけない時、阻む敵に攻めかかる（stop なら止まって知らせる）
export function marchStep(s: GameState, hex: number, stop: boolean): Act {
  const a = leading(s);
  if (!a) return { ok: false, text: '軍勢を率いていない' };
  if (attackTargets(s, a).some((t) => t.hex === hex)) return commandHex(s, hex);
  const r = reachable(s, a);
  let best = a.hex, bd = hexDist(a.hex, hex);
  for (const h of r.cost.keys()) { const d = hexDist(h, hex); if (d < bd) { bd = d; best = h; } }
  const tg = attackTargets(s, a).sort((x, y) => hexDist(x.hex, hex) - hexDist(y.hex, hex))[0]; // 行く手をふさぐ敵
  if (best === a.hex) { if (tg && !stop) return commandHex(s, tg.hex); if (tg && stop) { const m = MH(s).march; if (m) m.stop = true; return { ok: false, text: '行く手を敵がふさいでいる。進軍を止めた（攻めかかるか、目当てを替える）。' }; } return { ok: false, text: a.mp <= 0 ? '今月はもう動けない（来月また動ける）' : 'これ以上近づけない' }; }
  return commandHex(s, best);
}
// 進軍を止める・再び動かす・目当てを替える
export function setMarch(s: GameState, how: 'stop' | 'go' | 'manual', target?: number): Act {
  const H = MH(s), m = H.march, a = leading(s);
  if (!a) return { ok: false, text: '軍勢を率いていない' };
  if (target !== undefined) { const tg = leadTargets(s).find((x) => x.hex === target); if (!tg) return { ok: false, text: 'そこは目当てにできない' }; H.march = { why: tg.why, castle: tg.castle, army: tg.army, auto: true }; return { ok: true, text: `目当てを${tg.label}に替えた。` }; }
  if (!m) return { ok: false, text: '目当てがない（地図で動かす）' };
  if (how === 'stop') { m.stop = true; return { ok: true, text: '進軍を止めた。この場で構える。' }; }
  if (how === 'manual') { m.auto = false; return { ok: true, text: '自動の進軍をやめた。地図で一マスずつ動かす。' }; }
  m.stop = false; m.auto = true; return { ok: true, text: '進軍を再び始めた（月の終わりごとに進む）。' };
}
// 軍勢を立てるマス: 城のマスに味方の軍勢がいれば、隣の空いたマス（自家の土地を先に、敵の城は除く）
function musterHex(s: GameState, c: Castle): number | null {
  const occ = occupancy(s), clan = c.owner!;
  if (!occ.has(c.hex)) return c.hex;
  const cand = NEIGHBORS[c.hex].filter((h) => !occ.has(h) && (!castleAt(s, h) || castleAt(s, h)!.owner === clan) && !(hexOwner(s, h) && hostile(s, clan, hexOwner(s, h))));
  cand.sort((x, y) => Number(hexOwner(s, y) === clan) - Number(hexOwner(s, x) === clan) || stepCost(c.hex, x) - stepCost(c.hex, y));
  return cand[0] ?? null;
}
// 地図で押したマス: 動かせる所なら進み、敵なら出陣を命じる
export function commandHex(s: GameState, hex: number): Act {
  const a = leading(s), H = s.hero!;
  if (!a) return { ok: false, text: '軍勢を率いていない' };
  if (a.routed && NEIGHBORS[a.hex].includes(hex) && ((castleAt(s, hex) && hostile(s, a.clan, castleAt(s, hex)!.owner)) || Object.values(s.armies).some((x) => x.hex === hex && hostile(s, a.clan, x.clan)))) return { ok: false, text: ROUTED }; // 崩れた軍勢は攻めかかれない
  const tg = attackTargets(s, a).find((t) => t.hex === hex);
  if (tg) { orderAttack(s, a, hex, true); H.order = hex; H.jun++; const c = castleAt(s, hex); return { ok: true, text: `${c ? c.name : '敵の軍勢'}へ出陣を命じた。月の終わりに合戦となる。` }; }
  const r = reachable(s, a);
  const path = pathTo(r, a.hex, hex);
  if (path.length < 2) return { ok: false, text: a.mp <= 0 ? '今月はもう動けない（来月また動ける）' : 'そこへは進めない' };
  let at = a.hex;
  for (const h of path.slice(1)) { const cost = stepCost(at, h); if (cost > a.mp) break; moveArmy(s, a, h, cost); at = h; if (a.mp <= 0) break; }
  H.hex = a.hex; const c = castleAt(s, a.hex); if (c) { H.town = c.i; H.field = false; } else H.field = true;
  H.order = undefined; H.jun++;
  return { ok: true, text: `軍勢を進めた（残りの足${Math.max(0, a.mp)}）。` };
}
// 攻略の城へ向かう（手で一歩）: 届くマスのうち、その城にいちばん近い所まで進む。隣まで来ていれば出陣を命じる
export function advance(s: GameState, ci: number): Act {
  const a = leading(s);
  if (!a) return { ok: false, text: '軍勢を率いていない' };
  if (a.routed) return { ok: false, text: ROUTED };
  const q = s.hero!.quest; if ((q?.kind !== 'kouryaku' || q.done >= q.need) && !MH(s).march) return { ok: false, text: '攻略の主命は果たした。軍勢を解いて、登城して報告せよ。' };
  return marchStep(s, s.castles[ci].hex, false);
}
// 負けて崩れた軍勢: 士気が0.5に戻るまで攻めかかれない。士気は自家の城でよく戻り（月+0.15）、兵糧の届く所で少し戻り、敵地では下がる
export const ROUTED = '軍勢は合戦に敗れて崩れている。このままでは攻めかかれない。自家の城へ退いて立て直す（士気0.5で立ち直る）か、軍勢を解く。';
export const homeCastle = (s: GameState) => { const a = leading(s); return a ? s.castles.filter((c) => c.owner === a.clan).sort((x, y) => hexDist(x.hex, a.hex) - hexDist(y.hex, a.hex))[0] ?? null : null; };
export function retreat(s: GameState): Act { // 崩れた軍勢は、いちばん近い自家の城へ一度に引き上げる（城のマスがふさがっていれば兵を城に入れて解く）
  const a = leading(s), c = homeCastle(s), H = s.hero!;
  if (!a || !c) return { ok: false, text: '退く城がない' };
  if (occupancy(s).has(c.hex)) return disband(s);
  s.orders = (s.orders ?? []).filter((o) => o.army !== a.id); a.hex = c.hex; a.mp = 0; a.acted = true;
  H.hex = c.hex; H.town = c.i; H.field = false; H.order = undefined; H.jun++;
  return { ok: true, text: `${c.name}へ引き上げた。城で兵を休ませれば、月に士気0.15ずつ立ち直る。` };
}
// 軍勢を城へ戻して解く（兵は近くの自家の城へ、手勢は家へ）
export function disband(s: GameState): Act {
  const a = leading(s), H = s.hero!, me = s.generals[H.id];
  if (!a) return { ok: false, text: '軍勢を率いていない' };
  const sick = (me.sick ?? 0) > 0;
  if (!sick && Object.values(s.armies).some((x) => hostile(s, me.clan!, x.clan) && Math.abs(x.hex - a.hex) <= 0)) return { ok: false, text: '敵と向き合っていて解けない' };
  const shu = Math.min(a.troops, H.leadShu ?? 0), rest = a.troops - shu;
  const home = s.castles.filter((c) => c.owner === me.clan).sort((x, y) => Math.abs(x.hex - a.hex) - Math.abs(y.hex - a.hex))[0];
  if (home) home.garrison = Math.min(garrisonMax(home), home.garrison + rest);
  if (H.ie) H.ie.shu += shu;
  delete s.armies[a.id]; s.orders = (s.orders ?? []).filter((o) => o.army !== a.id);
  endLead(s);
  H.jun++;
  if (sick && home) { H.town = home.i; H.hex = home.hex; H.field = false; H.dest = null; me.loc = home.i; } // 病なら、兵とともに城へ下がる
  const fin = H.quest?.kind === 'kouryaku' && H.quest.done >= H.quest.need ? `主命は果たした。主君${s.generals[s.clans[me.clan!].leader ?? ""]?.name ?? ''}の城へ向かい、登城して報告せよ。` : '';
  return { ok: true, text: `軍勢を解いた。兵は${home?.name ?? '城'}へ、手勢${shu}は家へ戻った。${sick ? `病の身は${home?.name ?? '城'}の城下で養生する。` : fin}` };
}
export function endLead(s: GameState) {
  const H = s.hero!, me = s.generals[H.id];
  H.leads = undefined; H.army = null; H.order = undefined; H.leadShu = undefined; (H as unknown as MX).march = undefined; releaseDeputy(s);
  if (me.status !== 'dead' && me.status !== 'captive') { me.status = 'hero'; me.army = null; }
}
// 大名のAIが動かしたあと: 主人公の軍勢を、主人公の命じた位置と命令へ戻す（月の処理の前）
export interface LeadSnap { id: number; hex: number; mp: number; order?: number }
export const snapLead = (s: GameState): LeadSnap | null => { const a = leading(s); return a ? { id: a.id, hex: a.hex, mp: a.mp, order: s.hero!.order } : null; };
export function restoreLead(s: GameState, sn: LeadSnap | null) {
  if (!sn) return;
  const a = s.armies[sn.id];
  if (!a) { endLead(s); return; }
  a.hex = sn.hex; a.mp = sn.mp; a.main = s.hero!.id;
  s.orders = (s.orders ?? []).filter((o) => o.army !== a.id);
  if (sn.order !== undefined) orderAttack(s, a, sn.order, true);
}
// 毎月: 軍勢が消えた（壊滅・降伏）なら率いるのをやめる。動く足を戻す
export function leadMonth(s: GameState): string[] {
  const H = s.hero;
  if (!H || H.leads === undefined) return [];
  const a = s.armies[H.leads];
  if (!a) { endLead(s); return ['率いていた軍勢は散った。']; }
  H.hex = a.hex; H.order = undefined;
  return [];
}

// ───────── 出陣を願い出る（DESIGN_direct.md 4.1。城主から・主君の城下で・月に一度・1旬） ─────────
// 許しの見込み = 0.25 + 覚え/200 + 家の狙いの家の城なら0.25 + 家が攻勢なら0.1 + 出せる兵が城兵より多ければ0.1（5〜90%）。許されればその城の攻略が大役（6か月）になる。断られても失うものはない
export const NEGAI = { RANGE: 6, MONTHS: 6 };
export function negaiTargets(s: GameState): Castle[] {
  const me = s.generals[s.hero!.id], clan = me.clan; if (!clan || tierOf(s) < 4) return [];
  const mine = domainIds(s).map((i) => s.castles[i]).filter((c) => c.owner === clan);
  const front = frontSteps(s, clan, mine); /* 間に他家の城を挟まず、道のりで行ける城だけ（第33段） */
  return s.castles.filter((c) => c.owner && hostile(s, clan, c.owner) && (front.get(c.i) ?? Infinity) <= R.hx(NEGAI.RANGE)).sort((a, b) => Math.min(...mine.map((m) => hexDist(m.hex, a.hex))) - Math.min(...mine.map((m) => hexDist(m.hex, b.hex))));
}
export function negaiChance(s: GameState, c: Castle): number {
  const H = s.hero!, me = s.generals[H.id], C = s.clans[me.clan!];
  const power = Math.max(...leadFrom(s).map((x) => Math.min(heiCap(s), Math.round(x.garrison * LEAD.SHARE) + (H.ie?.shu ?? 0))), 0);
  return Math.max(0.05, Math.min(0.9, 0.25 + H.favor / 200 + (c.owner === C.target ? 0.25 : 0) + (C.stance === '攻勢' ? 0.1 : 0) + (power > c.garrison ? 0.1 : 0)));
}
export function negaiBlock(s: GameState): string | null {
  const H = s.hero! as typeof s.hero & { negaiAt?: number }, me = s.generals[H!.id], L = me.clan ? s.generals[s.clans[me.clan].leader ?? ''] : null;
  if (tierOf(s) < 4) return '城を預かってから';
  if (!L || H!.field || L.loc !== H!.town) return '主君の城下で願い出る';
  if (H!.quest && H!.quest.done < H!.quest.need) return '大役（主命）を受けている間は願い出られない';
  if (H!.negaiAt === s.turn) return '願い出は月に一度';
  if (!negaiTargets(s).length) return '近くに攻められる敵の城がない';
  return null;
}
export function negai(s: GameState, ci: number): Act {
  const why = negaiBlock(s); if (why) return { ok: false, text: why };
  const H = s.hero! as NonNullable<GameState['hero']> & { negaiAt?: number }, me = s.generals[H.id], L = s.generals[s.clans[me.clan!].leader!], c = s.castles[ci];
  if (!negaiTargets(s).includes(c)) return { ok: false, text: 'そこへの出陣は願い出られない' };
  const p = negaiChance(s, c); H.negaiAt = s.turn; H.jun++;
  if (rand(s) < p) {
    H.quest = { kind: 'kouryaku', castle: c.i, need: 1, done: 0, until: kouryakuUntil(s, c, leadFrom(s), NEGAI.MONTHS) }; H.lastQuest = c.i;
    return { ok: true, who: L.id, line: `${c.name}か。……よかろう。そなたに任せる。${H.quest.until - s.turn}か月のうちに落としてみせよ。`, text: `出陣の願いが許された（見込み${Math.round(p * 100)}%）。${c.name}の攻略が大役になった。城下の「軍勢を率いて出陣」から出られる。` };
  }
  return { ok: true, who: L.id, line: `${c.name}は、まだ時期ではない。……待て。`, text: `出陣の願いは退けられた（見込み${Math.round(p * 100)}%）。来月また願い出られる。` };
}

// ───────── 率いる軍勢の兵を増やす（第17段の続き）: 足軽を雇う・自分の城の城兵を割く ─────────
// 足軽: 自家の城か隣にいる時、一度に500人まで。雇い代（1人3貫）は自分の金から（方面軍団長は方面の蔵から先に）。給金は主家の扶持（家の蔵）から
const purse = (s: GameState) => s.hero!.gold + (azuFront(s) ? kuraGold(s) : 0);
function withPurse<T>(s: GameState, a: Army, f: () => T): { r: T; spent: number } {
  const C = s.clans[a.clan], g0 = C.gold, p0 = purse(s); C.gold = p0;
  try { const r = f(); return { r, spent: p0 - C.gold }; } finally { C.gold = g0; }
}
export function heroAshiRoom(s: GameState): number { const a = leading(s); return a ? withPurse(s, a, () => ashiRoom(s, a)).r : 0; }
export function heroAshiBlock(s: GameState): string | null {
  const a = leading(s); if (!a) return '軍勢を率いている時だけ';
  if (!(castleAt(s, a.hex)?.owner === a.clan || NEIGHBORS[a.hex].some((j) => castleAt(s, j)?.owner === a.clan))) return '自家の城か、その隣にいる時だけ';
  if (purse(s) < R.ASHI_HIRE * 100) return `金が足りない（百人で${R.ASHI_HIRE * 100}貫）`;
  if (heroAshiRoom(s) <= 0) return '兵はもう上限まで足軽にした';
  return null;
}
export function heroHireAshi(s: GameState): Act {
  const why = heroAshiBlock(s); if (why) return { ok: false, text: why };
  const a = leading(s)!, H = s.hero!;
  const { r: n, spent } = withPurse(s, a, () => hireAshi(s, a, R.ASHI_STEP));
  if (!n) return { ok: false, text: '足軽を雇えなかった' };
  const fromKura = azuFront(s) ? Math.min(spent, kuraGold(s)) : 0;
  if (fromKura) addKura(s, -fromKura); H.gold -= spent - fromKura; H.jun++;
  return { ok: true, text: `足軽${n}人を雇い入れた（${spent}貫${fromKura ? `・方面の蔵から${fromKura}貫` : ''}）。軍勢は兵${a.troops.toLocaleString('ja-JP')}、うち足軽${Math.round(a.troops * (a.ashi ?? 0)).toLocaleString('ja-JP')}。給金は主家の扶持から出る。` };
}
// 城兵を割く: 自分の城（城下の城・自分の領の城）に限る。主家の城の城兵は割けない
// 軍勢のいるマスか隣の、自分の城（城下の城・自分の領の城）
const myHome = (s: GameState, a: Army) => { const ids = new Set(leadFrom(s).map((x) => x.i)); return [a.hex, ...NEIGHBORS[a.hex]].map((h) => castleAt(s, h)).find((c) => c && ids.has(c.i)) ?? null; };
export function heroWariBlock(s: GameState): string | null {
  const a = leading(s); if (!a) return '軍勢を率いている時だけ';
  const c = myHome(s, a); if (!c) { const h = homeOf(s, a); return h ? `${h.name}は自分の城ではない（城兵を割けるのは自分の城だけ）` : '自分の城か、その隣にいる時だけ'; }
  return wariBlock(s, a, c);
}
export const heroWariRoom = (s: GameState) => { const a = leading(s), c = a ? myHome(s, a) : null; return a && c ? wariRoom(s, a, c) : 0; };
export function heroWari(s: GameState): Act {
  const why = heroWariBlock(s); if (why) return { ok: false, text: why };
  const a = leading(s)!, c = myHome(s, a)!, n = wari(s, a, c); s.hero!.jun++;
  return { ok: true, text: `${c.name}の城兵${n}人を軍勢に加えた（城兵は半分を残す・${c.name}の治安が少し下がった）。軍勢は兵${a.troops.toLocaleString('ja-JP')}。` };
}

