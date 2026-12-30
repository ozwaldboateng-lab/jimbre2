// 外交: 同盟・婚姻・降伏勧告
import { meibun, shisenDip } from './bakufu';
import { CHAJIN_GIFT, clanHas, GAIKO_DIP, gaikoIn } from './traits';
import { initOn } from './on';
import { enfeoffSurrendered } from './fronts';
import { graphDistances } from './map';
import { eliminateClan } from './ops';
import { addLog, allied, clanArmies, clanCastles, clanName, noteClash, pairKey, rand, treatyOf , chron, pstats, amityOf, bumpAmity, AMITY, clanKoku, amityName, humanClan, lordOf, vassalsOf, juzokuTie } from './state';
import { clanIncome as clanIncomeOf, clanItems, equip, spareItem, transferItem, unequip as unequipItem } from './money';
import * as R from './rules';
import { presOf } from './court';
import type { GameState, Treaty } from './types';

export const DIP = {
  ALLIANCE_COST: 2000, // 金（貫）。贈り物
  MARRIAGE_COST: 5000,
  SURRENDER_COST: 1000,
  ALLIANCE_MONTHS: 24, // 同盟の期間。婚姻は期限なし
  MARRIAGE_AFTER: 6, // 婚姻は同盟を結んで6か月後から
  SURRENDER_RATIO: 3, // 降伏勧告には相手の3倍以上の国力
  NEIGHBOR_RANGE: R.hx(4), // 降伏勧告は城同士がこのヘックス以内（15kmのマスで4）
  COOLDOWN: 3, // 断られたら3か月は同じ相手と交渉できない
  CLASH_MONTHS: 6, // 半年以内に戦った相手は同盟に応じにくい
  BREAK_ALLIANCE: 10,
  BROKEN_MONTHS: 36, // 手切れした相手とは3年間結び直せない // 手切れによる威信低下
  BREAK_MARRIAGE: 20,
  MAX_TREATIES: 3,
  MARRIAGE_PRESTIGE: 3,
};

export type DipKind = 'alliance' | 'marriage' | 'surrender' | 'juzoku';
export const DIP_NAME: Record<DipKind, string> = { alliance: '同盟', marriage: '婚姻', surrender: '降伏勧告', juzoku: '従属の勧め' };

// 国力: 軍団の兵×士気 ＋ 城兵の半分
export function clanPower(s: GameState, clan: string) {
  return clanArmies(s, clan).reduce((t, a) => t + a.troops * a.morale, 0) + clanCastles(s, clan).reduce((t, c) => t + c.garrison * 0.5, 0);
}

export function neighbors(s: GameState, clan: string, range = DIP.NEIGHBOR_RANGE): Set<string> {
  const d = graphDistances(clanCastles(s, clan).map((c) => c.hex));
  const out = new Set<string>();
  for (const c of s.castles) if (c.owner && c.owner !== clan && d[c.hex] <= range) out.add(c.owner);
  return out;
}

const cha = (s: GameState, clan: string) => { const l = s.clans[clan].leader; return l ? s.generals[l].cha : 50; };
const lea = (s: GameState, clan: string) => { const l = s.clans[clan]?.leader; return l ? s.generals[l].lea : 50; };
// 第44段: 当主の腕（統率と魅力の平均）。小さな家が従う先を選ぶときの重み（70で1倍、90で1.4倍）
export const lordMerit = (s: GameState, clan: string) => Math.max(0.6, 1 + ((lea(s, clan) + cha(s, clan)) / 2 - 70) * R.MEISHO.LORD_W);
const meisho = (s: GameState, clan: string) => { const l = s.clans[clan].leader; return !!l && (s.generals[l].int + s.generals[l].lea) / 2 >= R.MEISHO.NO_SEEK; };

export interface Offer { p: number; ok: boolean; reason: string; cost: number; }

// 交渉の成否見込み。from が to に申し入れる。ok=false なら申し入れ自体できない
export function evaluate(s: GameState, kind: DipKind, from: string, to: string, gift?: string | null): Offer {
  const o = evaluateBase(s, kind, from, to);
  const it = gift ? s.items?.[gift] : null;
  // 名物を添えると成功率 +格×5%
  if (o.ok && gaikoIn(s, from)) o.p = Math.min(kind === 'surrender' ? 0.85 : 0.95, o.p + GAIKO_DIP); // 外交の者がいれば
  if (o.ok && it && it.clan === from) o.p = Math.min(kind === 'surrender' ? 0.85 : 0.95, o.p + it.grade * R.ITEM_GIFT * (clanHas(s, from, 'chajin') ? CHAJIN_GIFT : 1)); // 茶人がいれば名物がよく効く
  return o;
}
function evaluateBase(s: GameState, kind: DipKind, from: string, to: string): Offer {
  const cost = kind === 'alliance' ? DIP.ALLIANCE_COST : kind === 'marriage' ? DIP.MARRIAGE_COST : kind === 'juzoku' ? R.JUZOKU.COST : DIP.SURRENDER_COST;
  const F = s.clans[from], T = s.clans[to];
  const no = (reason: string): Offer => ({ p: 0, ok: false, reason, cost });
  if (!T?.alive || from === to) return no('相手がいない');
  if (kind === 'juzoku') { const w = juzokuBlock(s, from, to); if (w) return no(w); }
  if (kind === 'surrender' && (to === R.IKKI_CLAN || from === R.IKKI_CLAN)) return no(to === R.IKKI_CLAN ? '本願寺は武家に降らない（門徒が許さない）' : '本願寺は武家を従えない'); /* 第35段 */
  if (F.gold < cost) return no(`金${cost.toLocaleString()}貫が要る`);
  const tried = s.dipTried?.[`${from}|${to}`];
  if (tried !== undefined && s.turn - tried < DIP.COOLDOWN) return no(`交渉は${tried + DIP.COOLDOWN - s.turn}か月後から`);
  const tr = treatyOf(s, from, to);
  const ratio = clanPower(s, from) / Math.max(1, clanPower(s, to));
  const clash = s.lastClash?.[pairKey(from, to)];
  const recentWar = clash !== undefined && s.turn - clash < DIP.CLASH_MONTHS;
  const prestige = (presOf(s, from) - presOf(s, to)) / 200; // 官位の分も含む
  const charm = (cha(s, from) - 50) / 200;
  let p = 0;
  if (kind === 'alliance') {
    if (tr) return no(tr.kind === 'marriage' ? '婚姻で結ばれている' : `同盟中（あと${(tr.until ?? 0) - s.turn}か月）`);
    const broken = s.brokenAt?.[pairKey(from, to)];
    if (broken !== undefined && s.turn - broken < DIP.BROKEN_MONTHS) return no(`手切れから${DIP.BROKEN_MONTHS}か月は結べない（あと${broken + DIP.BROKEN_MONTHS - s.turn}か月）`);
    if (s.treaties.filter((t) => t.a === from || t.b === from).length >= DIP.MAX_TREATIES) return no(`同盟・婚姻は${DIP.MAX_TREATIES}家まで`);
    if (s.treaties.filter((t) => t.a === to || t.b === to).length >= DIP.MAX_TREATIES) return no('相手はこれ以上同盟を結べない');
    // 相手が狙っている勢力・近くの強敵と組む話は通りやすい
    const theirTarget = T.target === from;
    const threats = [...neighbors(s, to)].filter((n) => n !== from && clanPower(s, n) > clanPower(s, to));
    // 相手（AI）にとって攻める先がこちらしか残っていなければ応じにくい
    const theirEnemies = [...neighbors(s, to, 6)].filter((n) => n !== from && !allied(s, to, n));
    const lastFront = !humanClan(s, to) && !theirEnemies.length ? 0.4 : 0;
    p = 0.15 + prestige + charm + (threats.length ? 0.15 : 0) + (ratio > 1 ? 0.05 : -0.05) - (theirTarget ? 0.35 : 0) - (recentWar ? 0.3 : 0) - lastFront;
  } else if (kind === 'marriage') {
    if (!tr) return no('先に同盟を結ぶ');
    if (tr.kind === 'marriage') return no('すでに婚姻で結ばれている');
    if (s.turn - tr.start < DIP.MARRIAGE_AFTER) return no(`同盟から${DIP.MARRIAGE_AFTER}か月後から（あと${tr.start + DIP.MARRIAGE_AFTER - s.turn}か月）`);
    p = 0.45 + prestige + charm + (ratio > 1 ? 0.1 : 0);
  } else if (kind === 'juzoku') {
    if (ratio < R.JUZOKU.RATIO) return no(`国力が相手の${R.JUZOKU.RATIO}倍以上必要（今${ratio.toFixed(1)}倍）`);
    const mb = meibun(s, from, to).ok, castles = clanCastles(s, to).length;
    p = 0.1 + (ratio - R.JUZOKU.RATIO) * 0.06 + prestige * 1.5 + charm + (lea(s, from) - 50) / 300 /* 第44段: 統率の高い当主に従いやすい */ + (tr ? 0.1 : 0) + (recentWar ? 0.1 : 0) + (mb ? 0.1 : 0) - (castles > 3 ? 0.15 : 0);
  } else {
    if (!neighbors(s, from).has(to)) return no(`城が${DIP.NEIGHBOR_RANGE}ヘックス以内で接している相手だけ`);
    const mb = meibun(s, from, to).ok; /* 名分があれば降る口実になる */
    const vas = lordOf(s, to) === from && s.turn - (T.lordSince ?? s.turn) >= 24; /* 第40段: 長く従う家は取り込みやすい */
    const need = vas ? 1.5 : mb ? R.KOSAN_MEIBUN.RATIO : DIP.SURRENDER_RATIO;
    if (ratio < need) return no(`国力が相手の${need}倍以上必要（今${ratio.toFixed(1)}倍${mb ? '' : '。名分があれば' + R.KOSAN_MEIBUN.RATIO + '倍'}）`);
    const castles = clanCastles(s, to).length;
    p = 0.1 + (ratio - DIP.SURRENDER_RATIO) * 0.06 + prestige * 1.5 + (cha(s, from) - cha(s, to)) / 200 - (castles > 3 ? 0.1 : 0) + (tr?.kind === 'marriage' ? 0.15 : tr ? 0.05 : 0) + (vas ? R.JUZOKU.SURRENDER_BONUS : 0) - (recentWar ? 0 : 0.05) + (mb ? R.KOSAN_MEIBUN.P : -R.KOSAN_MEIBUN.SHISEN);
  }
  if (s.clans[from].usurp || s.clans[to].usurp) p -= R.USURP_DIP; // 僭称した家とは結びにくい
  p -= shisenDip(s, from) + shisenDip(s, to); // 私戦を重ねる家とも
  p += (amityOf(s, from, to) - AMITY.BASE) / (kind === 'surrender' || kind === 'juzoku' ? 400 : 250); // 親密度（100で同盟+0.28・降伏+0.18）
  return { p: Math.max(0.02, Math.min(kind === 'surrender' || kind === 'juzoku' ? 0.8 : 0.9, p)), ok: true, reason: '', cost };
}

export function sign(s: GameState, a: string, b: string, kind: 'alliance' | 'marriage') {
  const old = treatyOf(s, a, b);
  if (old) s.treaties = s.treaties.filter((t) => t !== old);
  const t: Treaty = { a, b, kind, start: kind === 'marriage' && old ? old.start : s.turn, until: kind === 'marriage' ? null : s.turn + DIP.ALLIANCE_MONTHS };
  s.treaties.push(t);
  if (t.a === s.player || t.b === s.player) { const o = t.a === s.player ? t.b : t.a; chron(s, `${clanName(s, o)}家と${t.kind === 'marriage' ? '婚姻' : '同盟'}を結んだ`); }
  if (a === s.player || b === s.player) (s.events ??= []).push({ kind: 'treaty', treaty: kind, other: a === s.player ? b : a });
  if (kind === 'marriage') for (const c of [a, b]) s.clans[c].prestige = Math.min(100, s.clans[c].prestige + DIP.MARRIAGE_PRESTIGE);
  if (s.clans[a].target === b) s.clans[a].target = null;
  if (s.clans[b].target === a) s.clans[b].target = null;
}

// ───────── 従属（第40段）─────────
// 小さな家は強い家に従い、城と家を保つ。主家と従う家、同じ主家に従う家どうしは攻め合わず、領内を通れる（state.allied）
const NO_JUZOKU = (c: string) => c === R.IKKI_CLAN || c === 'ashikaga';
// from が to を従える話ができるか（できなければ、わけ）
export function juzokuBlock(s: GameState, from: string, to: string): string | null {
  if (NO_JUZOKU(to)) return to === R.IKKI_CLAN ? '本願寺は武家に従わない' : '将軍家は従えられない';
  if (NO_JUZOKU(from)) return '武家を従える家ではない';
  if (lordOf(s, from)) return `当家が${clanName(s, lordOf(s, from)!)}家に従っている`;
  const l = lordOf(s, to);
  if (l === from) return 'すでに当家に従っている';
  if (l) return `${clanName(s, l)}家に従っている`;
  if (vassalsOf(s, to).length) return '従えている家がある';
  if (humanClan(s, to)) return '当家は従わない';
  if (!neighbors(s, from).has(to)) return `城が${DIP.NEIGHBOR_RANGE}ヘックス以内で接している相手だけ`;
  return null;
}
export function becomeVassal(s: GameState, vassal: string, lord: string) {
  const V = s.clans[vassal], L = s.clans[lord];
  V.lord = lord; V.lordSince = s.turn;
  for (const x of vassalsOf(s, vassal)) s.clans[x].lord = lord;
  s.treaties = s.treaties.filter((t) => !((t.a === vassal && t.b === lord) || (t.a === lord && t.b === vassal)));
  if (V.target === lord || (V.target && juzokuTie(s, vassal, V.target))) V.target = null;
  if (L.target === vassal) L.target = null;
  for (const [k, sg] of Object.entries(s.sieges ?? {})) { const own = s.castles[+k]?.owner; if (own && juzokuTie(s, sg.clan, own)) delete s.sieges![+k]; }
  for (const k of s.coalitions ?? []) if (k.target === lord) k.members = k.members.filter((m) => m !== vassal);
  const mine = vassal === s.player || lord === s.player;
  addLog(s, `${V.name}家が${L.name}家に従った（従属）。`, 'info', mine);
  if (lord === s.player) chron(s, `${V.name}家を従えた`);
  if (vassal === s.player) chron(s, `${L.name}家に従った`);
}
// AI: 小さな家が大きな隣国に迫られると、自ら従属を願い出る（願う先は、いちばん強い隣国）
async function aiSeekLord(s: GameState, clan: string): Promise<boolean> {
  const C = s.clans[clan];
  if (NO_JUZOKU(clan) || lordOf(s, clan) || vassalsOf(s, clan).length || clanCastles(s, clan).length > R.JUZOKU.SEEK_CASTLES || meisho(s, clan)) return false; // 第44段: 名将は自分から従属を願い出ない
  const myP = Math.max(1, clanPower(s, clan));
  const near = [...neighbors(s, clan, 6)].filter((n) => s.clans[n]?.alive && !NO_JUZOKU(n) && !lordOf(s, n));
  if (!near.some((n) => !allied(s, clan, n) && clanPower(s, n) >= myP * R.JUZOKU.SEEK_RATIO)) return false;
  if (rand(s) > R.JUZOKU.SEEK_P) return false;
  const cands = near.filter((n) => clanPower(s, n) >= myP * R.JUZOKU.SEEK_RATIO && neighbors(s, n).has(clan) && !juzokuBlock(s, n, clan));
  if (!cands.length) return false;
  const lord = cands.sort((x, y) => clanPower(s, y) * lordMerit(s, y) + amityOf(s, clan, y) * 50 - clanPower(s, x) * lordMerit(s, x) - amityOf(s, clan, x) * 50)[0]; // 第44段: 当主の腕も見る
  if (humanClan(s, lord)) {
    const yes = ask ? await ask(s, clan, 'juzoku') : false;
    if (yes) becomeVassal(s, clan, lord); else addLog(s, `${C.name}家の従属の願いを退けた。`, 'info', true);
    return true;
  }
  if (rand(s) < 0.8) becomeVassal(s, clan, lord);
  return true;
}

// 降伏した勢力を吸収: 城・軍団・武将・捕虜がそのまま移る
export function absorb(s: GameState, winner: string, loser: string) {
  const L = s.clans[loser];
  const toPlayer = winner === s.player;
  if (toPlayer) { const P = pstats(s); P.ended.push(L.name); P.last = { kind: 'surrender', name: L.name, castle: s.castles.find((c) => c.owner === loser)?.name, turn: s.turn }; chron(s, `${L.name}家が降った`); }
  const castles = s.castles.filter((c) => c.owner === loser).map((c) => c.i);
  const gens = Object.values(s.generals).filter((g) => g.clan === loser && g.status !== 'dead');
  const leaderId = L.leader;
  for (const c of s.castles) if (c.owner === loser) c.owner = winner;
  for (const a of Object.values(s.armies)) if (a.clan === loser) a.clan = winner;
  for (const a of Object.values(s.camps ?? {})) if (a.clan === loser) a.clan = winner; // 陣払い中の名簿も移る
  // 蔵の兵糧・金・鉄砲もそのまま移る
  const W = s.clans[winner];
  const got = { food: Math.max(0, Math.round(L.food)), gold: Math.max(0, Math.round(L.gold)), guns: Math.max(0, L.guns) };
  W.guns += got.guns;
  if (!toPlayer) { W.food += got.food; W.gold += got.gold; }
  L.food = 0; L.gold = 0; L.guns = 0;
  for (const g of Object.values(s.generals)) {
    // 降った家の奉行・使番はいったん解く（こちらの枠で任じ直す）
    if (g.clan === loser && (g.status === 'bugyo' || g.status === 'tsukai')) g.status = 'free';
    if (g.clan === loser) delete g.bugyo;
    if (g.clan === loser && g.status !== 'dead') { g.clan = winner; initOn(s, g, true); if (winner === s.player && !s.revealed.includes(g.id)) s.revealed.push(g.id); }
    if (g.captor === loser) g.captor = winner;
  }
  s.treaties = s.treaties.filter((t) => t.a !== loser && t.b !== loser);
  // 名物は持たせたまま移る
  for (const it of clanItems(s, loser)) { const h = it.holder; transferItem(s, it, winner); if (h && s.generals[h]) equip(s, s.generals[h], it, true); }
  addLog(s, `${L.name}家が${clanName(s, winner)}家に降った。`, 'castle', true);
  // 当家に降った家は本領安堵: 当主が城持ちに、家臣はその陪臣に、蔵の兵糧と金は領の蔵に（鉄砲は当家の蔵へ）
  const f = toPlayer ? enfeoffSurrendered(s, loser, castles, gens, got, leaderId) : null;
  if (toPlayer && !f) { W.food += got.food; W.gold += got.gold; }
  if (toPlayer) (s.events ??= []).push({ kind: 'surrender', clan: loser, name: L.name, leader: leaderId, castles: castles.length, baishin: f ? Object.values(s.generals).filter((g) => g.liege === f.leader).length : 0, seat: f?.seat !== undefined ? s.castles[f.seat].id : castles.length ? s.castles[castles[0]].id : null });
  addLog(s, f ? `${L.name}家の鉄砲${got.guns.toLocaleString()}丁を当家の蔵に収めた（兵糧と金は${L.name}家の領の蔵に残る）。` : `${L.name}家の蔵を接収した（兵糧${got.food.toLocaleString()}石・金${got.gold.toLocaleString()}貫・鉄砲${got.guns.toLocaleString()}丁）。`, 'econ', toPlayer);
  L.leader = null;
  eliminateClan(s, loser, winner); // 城・軍団はもう移っているので、勢力だけが消える
}

export type DipResult = 'accepted' | 'refused';

export function propose(s: GameState, kind: DipKind, from: string, to: string, gift?: string | null): DipResult | null {
  const o = evaluate(s, kind, from, to, gift);
  if (!o.ok) return null;
  s.clans[from].gold -= o.cost;
  s.dipTried[`${from}|${to}`] = s.turn;
  const mine = from === s.player || to === s.player;
  const ok = rand(s) < o.p;
  if (!ok) { addLog(s, `${clanName(s, to)}家は${clanName(s, from)}家の${DIP_NAME[kind]}を退けた。`, 'info', mine); return 'refused'; }
  // 応じれば名物は相手の家へ（降伏なら結局こちらに残る）
  const it = gift ? s.items?.[gift] : null;
  if (it && it.clan === from && kind !== 'surrender') { transferItem(s, it, to); addLog(s, `名物「${it.name}」を${clanName(s, to)}家に贈った。`, 'info', mine); }
  if (kind === 'juzoku') { becomeVassal(s, to, from); return 'accepted'; }
  if (kind === 'surrender') { const mb = meibun(s, from, to); if (mb.ok) addLog(s, `${clanName(s, to)}家は「${mb.reasons[0]}」の名分に服し、面目を保って降った。`, 'info', mine); absorb(s, from, to); return 'accepted'; }
  sign(s, from, to, kind);
  addLog(s, kind === 'marriage' ? `${clanName(s, from)}家と${clanName(s, to)}家が婚姻を結んだ。` : `${clanName(s, from)}家と${clanName(s, to)}家が同盟を結んだ（${DIP.ALLIANCE_MONTHS}か月）。`, 'info', true);
  return 'accepted';
}

// 手切れ（同盟・婚姻の破棄）。威信を失い、諸大名は交渉に応じにくくなる
export function breakTreaty(s: GameState, by: string, other: string) {
  const t = treatyOf(s, by, other);
  if (!t) return;
  s.treaties = s.treaties.filter((x) => x !== t);
  s.brokenAt ??= {}; s.brokenAt[pairKey(by, other)] = s.turn;
  bumpAmity(s, by, other, AMITY.BREAK);
  s.clans[by].prestige = Math.max(0, s.clans[by].prestige - (t.kind === 'marriage' ? DIP.BREAK_MARRIAGE : DIP.BREAK_ALLIANCE));
  noteClash(s, by, other);
  addLog(s, `${clanName(s, by)}家が${clanName(s, other)}家との${t.kind === 'marriage' ? '婚姻' : '同盟'}を破った。`, 'castle', true);
}

// 月末: 期限切れの同盟（AI同士は半分の確率で更新）
export function expireTreaties(s: GameState) {
  for (const t of [...s.treaties]) {
    if (t.until === null || t.until > s.turn) continue;
    const withPlayer = t.a === s.player || t.b === s.player;
    if (!withPlayer && rand(s) < 0.5) { t.until = s.turn + DIP.ALLIANCE_MONTHS; continue; }
    s.treaties = s.treaties.filter((x) => x !== t);
    addLog(s, `${clanName(s, t.a)}家と${clanName(s, t.b)}家の同盟が期限を迎えた。`, 'info', withPlayer);
  }
}

// プレイヤーへの申し入れを確認する口（UIが差し込む）。なければ断る
type Ask = (s: GameState, from: string, kind: DipKind) => Promise<boolean>;
let ask: Ask | null = null;
export function setProposalHook(f: Ask | null) { ask = f; }

// AIの外交（毎月、勢力ごとに一度）
export async function aiDiplomacy(s: GameState, clan: string) {
  const C = s.clans[clan];
  if (C.alive) aiGift(s, clan); // 贈り物は交渉とは別に（月に一度まで）
  if (C.alive && await aiSeekLord(s, clan)) return; // 第40段: 迫られた小さな家は従属を願い出る
  if (!C.alive || rand(s) > 0.25) return;
  const near = [...neighbors(s, clan, 6)].filter((n) => s.clans[n].alive);
  const myP = clanPower(s, clan);
  // 0) 攻める相手がいなくなり1年戦がなければ、最も弱い盟友と手切れ
  const enemies = near.filter((n) => !allied(s, clan, n));
  const idle = s.turn - (C.lastWar ?? 0) >= 12;
  const pact = near.filter((n) => !!treatyOf(s, clan, n)); // 手切れできる相手（従属の主従は手切れでなく、そむき・取り込みで動く）
  if (!enemies.length && idle && pact.length) {
    const weakest = pact.sort((x, y) => clanPower(s, x) - clanPower(s, y))[0];
    if (!humanClan(s, weakest) || rand(s) < 0.5) {
      if (clanPower(s, weakest) * 1.3 < myP) { breakTreaty(s, clan, weakest); C.target = weakest; return; }
    }
  }
  // 1) 弱い隣国への降伏勧告
  const weak = near.filter((n) => { if (humanClan(s, n) || allied(s, clan, n)) return false; const mb = meibun(s, clan, n).ok; return clanPower(s, n) * (mb ? R.KOSAN_MEIBUN.AI_POWER : 5) <= myP && clanCastles(s, n).length <= (mb ? R.KOSAN_MEIBUN.AI_CASTLES : 1); }); /* 名分があれば大きめの家にも勧める */
  if (s.turn > 12 && weak.length && rand(s) < 0.3) {
    const n = weak[Math.floor(rand(s) * weak.length)];
    if (rand(s) < R.JUZOKU.OFFER_P) { const j = evaluate(s, 'juzoku', clan, n); if (j.ok && j.p >= 0.15) { propose(s, 'juzoku', clan, n); return; } } // 第40段: 滅ぼすより従える
    const o = evaluate(s, 'surrender', clan, n);
    if (o.ok && o.p >= 0.15) { propose(s, 'surrender', clan, n); return; }
  }
  // 2) 主攻勢力以外の隣国と同盟、6か月以上の同盟は婚姻へ
  for (const t of s.treaties) {
    const other = t.a === clan ? t.b : t.b === clan ? t.a : null;
    if (!other || t.kind !== 'alliance' || humanClan(s, other)) continue;
    const o = evaluate(s, 'marriage', clan, other);
    if (o.ok && o.p >= 0.4 && rand(s) < 0.1) { propose(s, 'marriage', clan, other); return; }
  }
  const cands = near.filter((n) => n !== C.target && !allied(s, clan, n) && clanPower(s, n) >= myP * 0.3);
  if (!cands.length) return;
  const n = cands.sort((x, y) => clanPower(s, y) - clanPower(s, x))[0]; // 強い隣国と組んで背後を固める
  // 見込みが薄ければ名物を添える
  let gift: string | null = null;
  let o = evaluate(s, 'alliance', clan, n);
  const sp = spareItem(s, clan);
  if (o.ok && o.p < 0.4 && sp) { const o2 = evaluate(s, 'alliance', clan, n, sp.id); if (o2.p >= 0.25) { o = o2; gift = sp.id; } }
  if (!o.ok || o.p < 0.25) return;
  if (n === s.player && !s.hero) { // 武将プレイでは当家の大名もAIなので、AIどうしの申し入れとして扱う
    s.clans[clan].gold -= o.cost;
    s.dipTried[`${clan}|${n}`] = s.turn;
    const yes = ask ? await ask(s, clan, 'alliance') : false;
    if (yes) { sign(s, clan, n, 'alliance'); addLog(s, `${C.name}家と同盟を結んだ（${DIP.ALLIANCE_MONTHS}か月）。`, 'info', true); }
    else addLog(s, `${C.name}家からの同盟の申し入れを断った。`, 'info', true);
    return;
  }
  propose(s, 'alliance', clan, n, gift);
}


// ───────── 贈り物（親密度を上げる）─────────
// 金・兵糧・名物を他家へ送る。同じ家へは月に一度。上がり方は相手の石高に比べた値打ちで決まり、戦の直後・当家を狙っている相手には半分
export type GiftKind = 'gold' | 'food' | 'item';
export const GIFT = { MAX: 30, ITEM_PER_GRADE: 7 };
export function giftBlock(s: GameState, from: string, to: string): string | null {
  const T = s.clans[to];
  if (!T?.alive || from === to) return '相手がいない';
  if (s.gifted?.[`${from}|${to}`] === s.turn) return 'この家へはこの月もう贈った';
  if (amityOf(s, from, to) >= 100) return '親密度はもう満ちている';
  return null;
}
// 値打ち（貫）から親密度の上がり幅を見積もる
export function giftGain(s: GameState, from: string, to: string, worth: number): number {
  const koku = Math.max(1, clanKoku(s, to));
  let g = Math.min(GIFT.MAX, (worth / (40 + koku * 4)) * 2);
  const clash = s.lastClash?.[pairKey(from, to)];
  if ((clash !== undefined && s.turn - clash < DIP.CLASH_MONTHS) || s.clans[to].target === from) g /= 2;
  return Math.max(0, Math.round(g));
}
export function sendGift(s: GameState, from: string, to: string, kind: GiftKind, amount: number | string, worthOf: (koku: number) => number): number {
  if (giftBlock(s, from, to)) return 0;
  const F = s.clans[from], T = s.clans[to];
  let gain = 0;
  if (kind === 'gold') { const n = Math.min(F.gold, +amount); if (n <= 0) return 0; F.gold -= n; T.gold += n; gain = giftGain(s, from, to, n); }
  else if (kind === 'food') { const n = Math.min(F.food, +amount); if (n <= 0) return 0; F.food -= n; T.food += n; gain = giftGain(s, from, to, worthOf(n)); }
  else { const it = s.items?.[amount as string]; if (!it || it.clan !== from) return 0; if (it.holder && s.generals[it.holder]) unequipItem(s, it); transferItem(s, it, to); gain = Math.min(GIFT.MAX, Math.round(it.grade * GIFT.ITEM_PER_GRADE * (s.clans[to].target === from ? 0.5 : 1))); }
  (s.gifted ??= {})[`${from}|${to}`] = s.turn;
  bumpAmity(s, from, to, gain);
  if (from === s.player) addLog(s, `${T.name}家へ${kind === 'gold' ? `金${(+amount).toLocaleString()}貫` : kind === 'food' ? `兵糧${(+amount).toLocaleString()}石` : `名物「${s.items![amount as string].name}」`}を贈った（親密度+${gain}）。`, 'info', true);
  return gain;
}
// 毎月: 親密度は並へ少しずつ戻る
export function driftAmity(s: GameState) {
  for (const k of Object.keys(s.amity ?? {})) { const v = s.amity![k]; s.amity![k] = v > AMITY.BASE ? Math.max(AMITY.BASE, v - AMITY.DRIFT) : Math.min(AMITY.BASE, v + AMITY.DRIFT); if (s.amity![k] === AMITY.BASE) delete s.amity![k]; }
}

// AIの贈り物: 余裕があれば、強い隣国（攻められたくない）・盟友（保ちたい）・結びたい家へ贈る。狙っている家には贈らない
export function aiGift(s: GameState, clan: string) {
  const C = s.clans[clan];
  if (rand(s) > 0.2) return;
  const inc = clanIncomeOf(s, clan);
  const reserve = Math.max(3000, inc * 4);
  if (C.gold < reserve + 500 && C.food < 30000) return;
  const myP = clanPower(s, clan);
  const near = [...neighbors(s, clan, 6)].filter((n) => s.clans[n]?.alive && n !== C.target && amityOf(s, clan, n) < 80);
  const score = (n: string) => {
    const r = clanPower(s, n) / Math.max(1, myP), tr = treatyOf(s, clan, n);
    return (r > 1.2 ? 2 + r : 0) + (tr ? 1.5 : 0) + (s.clans[n].target === clan ? 2.5 : 0) + (n === s.player ? 0.3 : 0) - amityOf(s, clan, n) / 40;
  };
  const to = near.sort((a, b) => score(b) - score(a))[0];
  if (!to || score(to) < 1 || giftBlock(s, clan, to)) return;
  const spare = C.gold - reserve;
  const gold = [10000, 3000, 1000, 500].find((n) => n <= spare * 0.3);
  const before = amityOf(s, clan, to);
  if (gold) sendGift(s, clan, to, 'gold', gold, (n) => n);
  else if (C.food > 40000) sendGift(s, clan, to, 'food', 5000, (n) => n * R.RICE_PRICE);
  else return;
  if (to === s.player) addLog(s, `${C.name}家から${gold ? `金${gold.toLocaleString()}貫` : '兵糧5,000石'}が贈られてきた（親密度${amityName(before)}→${amityName(amityOf(s, clan, to))}・${amityOf(s, clan, to)}）。`, 'info', true);
}
