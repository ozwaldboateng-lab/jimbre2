// 状態の参照・小さな操作
import { castleShu } from './shushi';
import { TERA, type TeraId } from '../data/tera';
const castleIkko = (c: Castle) => castleShu(c).ikko;
import { ichidaiPush } from './ichidai';
import { HEXES, NEIGHBORS } from './map';
import * as R from './rules';
import type { Army, Castle, GameState, General, LogEntry } from './types';

export function rand(s: GameState): number {
  // mulberry32（シードは状態に保持し、セーブ後も再現可能）
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const armyList = (s: GameState) => Object.values(s.armies);

// 外交: 同盟・婚姻を結んだ勢力同士は戦わない
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export function treatyOf(s: GameState, a: string, b: string) {
  return s.treaties?.find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a)) ?? null;
}
// 連合（檄で結んだ家）どうしも同盟と同じく攻め合わず、領内を通れる
// 従属（第40段）: 生きている主家（なければ null）。主家と従う家、同じ主家に従う家どうしは結ばれている
export const lordOf = (s: GameState, clan: string | null | undefined) => { const l = clan ? s.clans[clan]?.lord : null; return l && s.clans[l]?.alive ? l : null; };
export const juzokuTie = (s: GameState, a: string, b: string) => { const la = lordOf(s, a), lb = lordOf(s, b); return la === b || lb === a; }; // 第44段: 同じ主家に従う家どうしは争える（国人どうしの争い）
// 主家の同盟は従う家にも及ぶ（主家の盟友は従う家を攻めない）
const lordPact = (s: GameState, a: string, b: string) => { const A = lordOf(s, a) ?? a, B = lordOf(s, b) ?? b; return (A !== a || B !== b) && A !== B && !!treatyOf(s, A, B); };
export const vassalsOf = (s: GameState, lord: string) => Object.values(s.clans).filter((C) => C.alive && lordOf(s, C.id) === lord).map((C) => C.id);
export const allied = (s: GameState, a: string | null, b: string | null) => !!a && !!b && a !== b && (!!treatyOf(s, a, b) || juzokuTie(s, a, b) || lordPact(s, a, b) || !!s.coalitions?.some((c) => c.members.includes(a) && c.members.includes(b)));
// 自軍から見て敵か（国人衆の城は常に敵）
export const hostile = (s: GameState, me: string, other: string | null) => other !== me && !allied(s, me, other);
// 遊び手が自ら采配する家か（第21段）: 大名で遊ぶ当家だけ。武将で遊ぶでは主家（当家）の当主はAIなので、褒美・捕虜・城攻めの引き際・調略・檄・援軍・婚姻はほかの家と同じく自ら行う
export const humanClan = (s: GameState, clan: string | null | undefined) => !!clan && clan === s.player && (!s.hero || s.clans[clan]?.leader === s.hero.id);
// 親密度（0〜100）: 贈り物で上がり、戦や手切れで下がり、毎月少しずつ並（30）へ戻る
export const AMITY = { BASE: 30, CLASH: -12, BREAK: -40, DRIFT: 1 };
export const amityOf = (s: GameState, a: string, b: string) => s.amity?.[pairKey(a, b)] ?? AMITY.BASE;
export function bumpAmity(s: GameState, a: string, b: string, v: number) { (s.amity ??= {})[pairKey(a, b)] = Math.max(0, Math.min(100, amityOf(s, a, b) + v)); }
export const amityName = (v: number) => (v >= 80 ? '昵懇' : v >= 55 ? '友好' : v >= 25 ? '普通' : v >= 12 ? '冷淡' : '険悪');
export function noteClash(s: GameState, a: string | null, b: string | null) {
  if (a && b) { const fresh = s.lastClash?.[pairKey(a, b)] !== s.turn; s.lastClash ??= {}; s.lastClash[pairKey(a, b)] = s.turn; if (fresh) bumpAmity(s, a, b, AMITY.CLASH); }
}
export const clanArmies = (s: GameState, clan: string) => armyList(s).filter((a) => a.clan === clan);
export const clanCastles = (s: GameState, clan: string) => s.castles.filter((c) => c.owner === clan);

export function occupancy(s: GameState): Map<number, Army> {
  const m = new Map<number, Army>();
  for (const a of armyList(s)) m.set(a.hex, a);
  return m;
}

export const hexOwner = (s: GameState, hex: number): string | null => s.castles[HEXES[hex].d]?.owner ?? null;
export const castleAt = (s: GameState, hex: number): Castle | null => {
  const c = HEXES[hex].c;
  return c === undefined ? null : s.castles[c];
};

export const castleKoku = (c: Castle) => c.baseKoku * c.dev;
export const clanKoku = (s: GameState, clan: string) => clanCastles(s, clan).reduce((t, c) => t + castleKoku(c), 0);
// 一揆勢は家の兵に数えない（兵糧も動員上限も使わない）
// 家の兵（動員上限と比べる数）: 出陣中の軍団と、陣払い中の名簿の兵の合計
export const clanTroops = (s: GameState, clan: string) => fieldTroops(s, clan) + Object.values(s.camps ?? {}).reduce((t, a) => t + (a.clan === clan ? a.troops : 0), 0);
// 出陣中（地図にいる）の兵だけ。兵糧がかかるのはこちら
export const fieldTroops = (s: GameState, clan: string) => clanArmies(s, clan).reduce((t, a) => t + (a.ikki ? 0 : a.troops), 0);
// 練度と足軽
export const drillOf = (a: Army) => a.drill ?? R.DRILL_START;
export const ashiOf = (a: Army) => Math.round(a.troops * (a.ashi ?? 0));
export const clanAshi = (s: GameState, clan: string) => clanArmies(s, clan).reduce((t, a) => t + (a.ikki ? 0 : ashiOf(a)), 0);
// 動員上限を使うのは農兵だけ（足軽は金で雇う）
export const farmTroops = (s: GameState, clan: string) => clanTroops(s, clan) - clanAshi(s, clan);
// 補充・AIの編成はこの人数まで（動員上限 × 動員目標）
export const mobilizeCap = (s: GameState, clan: string) => { const sou = (s.clans[clan] as { soudoin?: { until: number } }).soudoin; return Math.round(clanCapacity(s, clan) * (sou && s.turn < sou.until ? R.SOU_CAP : (s.clans[clan].mobilize ?? R.MOBILIZE_DEFAULT) / 100)); }; // 総動員の間は動員上限の120%（doin.ts）
// 動員上限: 城ごとに 石高 × 治安で決まる人数
export const clanCapacity = (s: GameState, clan: string) => Math.round(clanCastles(s, clan).reduce((t, c) => t + castleKoku(c) * R.manpowerPer(c.chian ?? R.CHIAN_START), 0) * TAX_CAP[s.clans[clan]?.tax ?? 'mid']);
const TAX_CAP = { low: 1.1, mid: 1, high: 0.95 } as const; // 年貢の率と動員上限（invest.ts の TAX と揃える）
export const garrisonMax = (c: Castle) => Math.round((R.GARRISON_BASE + castleKoku(c) * R.GARRISON_PER_KOKU) * R.CASTLE_KIND[c.kind ?? 'hira'].garrison * (1 + (c.fort ?? 0) * R.FORT_GARRISON) * (c.owner === R.IKKI_CLAN ? 1 + castleIkko(c) / R.MONTO.GARRISON : 1)) + (c.tera ? TERA[c.tera as TeraId]?.sohei ?? 0 : 0); /* 本願寺の城には門徒が籠もる（第35段）。大寺には僧兵（第37段） */
// 城の守りの倍率（自動決着）。詰城のある館は上乗せ
export const castleDef = (c: Castle) => R.CASTLE_KIND[c.kind ?? 'hira'].def + (c.tsume ? R.TSUME_DEF : 0) + (c.fort ?? 0) * R.FORT_DEF + (c.tera ? R.TERA_R.DEF : 0);
export const clanUpkeep = (s: GameState, clan: string) => Math.round(fieldTroops(s, clan) * R.FOOD_PER_SOLDIER);

export const gen = (s: GameState, id: string | null): General | null => (id ? s.generals[id] ?? null : null);

// 補佐の扱い（v1.1、v1.89で武勇を半分に）: 知略は主将と補佐の高い方、武勇は主将に補佐との差の半分を足す、統率・魅力は主将の値
export function armyStats(s: GameState, a: Army) {
  const m = s.generals[a.main];
  // 主将とすぐ下の武将のうち高い方（武勇・知略）
  const direct = (a.staff ?? (a.deputy ? [a.deputy] : [])).map((id) => gen(s, id)).filter((g): g is General => !!g && (g.boss ?? a.main) === a.main);
  return {
    bra: m.bra + Math.max(0, ...direct.map((g) => g.bra - m.bra)) * R.STAFF_BRA, // 補佐の武勇は主将との差の半分だけ（個人の腕前が軍団全体に乗りすぎないように）
    int: Math.max(m.int, ...direct.map((g) => g.int)),
    lea: m.lea,
    cha: m.cha,
  };
}
// 攻撃力・防御力・壊乱閾値（v1.3）。補佐は武勇・知略を補う
export function armyCombat(s: GameState, a: Army) {
  const st = armyStats(s, a);
  // 鉄砲を持つ兵は武将の能力によらず攻撃力が高い（自動決着）
  const g = Math.min(a.guns ?? 0, a.troops);
  const base = R.atkOf(st.bra, st.lea);
  const k = R.drillMult(drillOf(a));
  return {
    atk: (a.troops > 0 ? (base * (a.troops - g) + R.GUN_AUTO_ATK * g) / a.troops : base) * k,
    def: R.defOf(st.lea, st.int, st.cha) * k,
    rout: R.routOf(st.lea, st.cha) - R.drillRout(drillOf(a)) + (a.monto ? R.MONTO_ROUT : 0),
  };
}
export function initialMorale(s: GameState, a: Army): number {
  const m = s.generals[a.main];
  return 1 + (m.lea + m.cha) / 400 + (m.clan && s.clans[m.clan]?.leader !== m.id ? R.onMorale(m.on ?? R.ON_START) : 0) + R.fameMorale(m.fame ?? 0);
}
// 身分による兵数上限の倍率（当主が最大、一門は侍大将以上として扱う）
export function troopMult(s: GameState, g: General): number {
  if (g.clan && s.clans[g.clan]?.leader === g.id) return R.LEADER_TROOP;
  return R.RANK_TROOP[g.kin ? Math.min(g.rank, 1) : g.rank] ?? 1;
}
// 武将ひとりで率いられる兵（統率と身分）
export const personalCap = (s: GameState, g: General) => (3000 + g.lea * 100) * troopMult(s, g);
// 軍団の兵数の上限 = 主将の上限×0.6 ＋ 傘下の武将それぞれの上限×0.5
export const maxTroops = (s: GameState, a: Army) => Math.round((personalCap(s, s.generals[a.main]) * R.CORPS_MAIN_TROOP + (a.staff ?? (a.deputy ? [a.deputy] : [])).reduce((t, id) => t + (s.generals[id] ? personalCap(s, s.generals[id]) * R.CORPS_SUB_TROOP : 0), 0)) / 100) * 100;


// 他家の城の中身を、しばらく知っている（探り・城攻め・内応）
export function learnCastle(s: GameState, ci: number, clan: string = s.player) {
  const m = clan === s.player ? (s.intel ??= {}) : ((s.intelAI ??= {})[clan] ??= {});
  m[ci] = Math.max(m[ci] ?? 0, s.turn + R.INTEL_MONTHS);
}
// その家が城の中身（城兵・蔵・治安など）を知っているか: 自分の城・同盟の城、自軍か自城が同じマスか隣にいる、探り・城攻め・内応から間もない（プレイヤーもAIも同じ）
export function knowsCastle(s: GameState, clan: string, c: Castle) {
  if (c.owner === clan || allied(s, clan, c.owner)) return true;
  const until = clan === s.player ? s.intel?.[c.i] : s.intelAI?.[clan]?.[c.i];
  if ((until ?? -1) >= s.turn) return true;
  const near = (h: number) => h === c.hex || NEIGHBORS[c.hex].includes(h);
  return armyList(s).some((a) => a.clan === clan && near(a.hex)) || s.castles.some((x) => x.owner === clan && near(x.hex));
}
// 知らない城の城兵は、満ちているものと見積もる（9割）
export const seenGarrison = (s: GameState, clan: string, c: Castle) => (knowsCastle(s, clan, c) ? c.garrison : Math.round(garrisonMax(c) * 0.9));
// 年代記（節目）と戦績: プレイヤーの家だけ。エンディングの年表・戦績・散った者に使う
export function chron(s: GameState, text: string) {
  const L = (s.chronicle ??= []);
  if (L.some((x) => x.turn === s.turn && x.text === text)) return;
  L.push({ turn: s.turn, text });
  if (L.length > 300) L.splice(1, L.length - 300);
  if (s.hero && s.clans[s.player]?.leader === s.hero.id) ichidaiPush(s, text); // 主人公が当主の間は、家の節目も一代記に（第25段）
}
export const pstats = (s: GameState): import('./types').PlayerStats => (s.stats ??= { battles: 0, wins: 0, losses: 0, taken: 0, lost: 0, ended: [], peak: 0, fallen: [], biggest: null, last: null });
export function addLog(s: GameState, text: string, kind: LogEntry['kind'], mine: boolean) {
  s.log.push({ turn: s.turn, text, kind, mine });
  if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
}

export function clanName(s: GameState, id: string | null) {
  return id ? s.clans[id]?.name ?? '?' : '国人衆';
}

export function involvesPlayer(s: GameState, ...clans: (string | null)[]) {
  return clans.includes(s.player);
}

// 和暦表示
const KANJI = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export function kanjiNum(n: number): string {
  if (n <= 10) return n === 1 ? '元' : KANJI[n];
  if (n < 20) return '十' + KANJI[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  return KANJI[t] + '十' + (u ? KANJI[u] : '');
}
export function eraYear(year: number): string {
  const eras: [number, string][] = [[1596, '慶長'], [1592, '文禄'], [1573, '天正'], [1570, '元亀'], [1558, '永禄'], [1555, '弘治'], [1532, '天文']];
  for (const [start, name] of eras) if (year >= start) return `${name}${kanjiNum(year - start + 1)}年`;
  return `${year}年`;
}
export function dateLabel(s: GameState) {
  const mm = s.month <= 10 ? (s.month === 1 ? '正' : KANJI[s.month]) : s.month === 11 ? '十一' : '十二';
  return `${eraYear(s.year)}${mm}月`;
}

// 名字（家の名）: 名は多く二字。五字以上で「〜郎・〜衛門」などは三字の名（木下藤吉郎）。名が一字の三字の名は名字一字（島清興）
export function surnameOf(name: string): string {
  if (name.length >= 6 && /(.衛門|之.郎)$/.test(name)) return name.slice(0, -4); // 城戸弥左衛門・鉢屋弥之三郎
  if (name.length >= 5 && /(郎|衛|門|助|介|丸|蔵|夫|守|斎|坊)$/.test(name)) return name.slice(0, -3); // 越前守・一刀斎・伝鬼坊も三字
  return name.length <= 2 ? name : name.slice(0, Math.max(1, name.length - 2));
}
