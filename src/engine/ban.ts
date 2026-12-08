// 槍働きの盤（武将で遊ぶ）: ヘックスの合戦とは別の、8×10マスの手番制の小さな戦い。
// 駒は一人ずつ。騎馬（主人公・足が速い）・足軽（普通）・弓（中距離・足が遅い）・鉄砲（長距離・最も遅い・撃った次の手番は撃てない）。相性はない。
// 攻撃に使う能力: 騎馬・足軽は武勇、弓は知略、鉄砲は武勇と知略の平均。守りと体も武勇（首取りの個人技）。武芸の段・剣豪は攻めと会心に効く。
// 名のない兵の腕は、その側の大将（味方は主人公、敵は名のある将）の統率で決まる。反撃できるのは隣接攻撃の駒だけ。
// 地形: 柵・矢盾（通れない。弓・鉄砲は越えて撃てる。野の障害物は矢盾、砦と鉄砲備えは柵）・林（その中の駒は弓・鉄砲の傷が半分）・川（足が2つ要る）・丘（その上から攻めると+2）
// 全体の勝ち負けは本体の合戦が決める。盤では自分の働き（手柄）を競う。乱数は盤ごとの種から（同じ種なら同じ流れ）
import { keiChance, kyohoUses, recoverP } from './keiryaku';
import { TRAITS } from '../data/traits';
export type BKind = 'kiba' | 'ashi' | 'yumi' | 'teppo';
export type BSide = 'me' | 'foe';
export type Terr = '.' | 'saku' | 'tate' | 'mori' | 'kawa' | 'oka'; // saku: 柵（砦・鉄砲備え）、tate: 矢盾（野の障害物）。どちらも通れず、越えて撃てる
export const isWall = (t: Terr) => t === 'saku' || t === 'tate';
export interface Piece {
  id: number; side: BSide; kind: BKind; name: string; gid?: string; hero?: boolean; sho?: boolean; art?: string; // sho: 名のある将。art: 駒の絵を替える（道場の木刀の主人公・武芸者）
  hp: number; maxhp: number; atk: number; def: number; int: number; mov: number; rmin: number; rmax: number; crit: number;
  x: number; y: number; moved: boolean; acted: boolean; noShootUntil?: number; alive: boolean;
  kyoho: number; confused?: number; flee?: boolean; gone?: boolean; // 虚報の残り回数・混乱の残り手番・逃げる（追い討ち）・盤から去った
  calm?: number; dazed?: number; confBy?: number; kyoAt?: number; // 我に返った直後で虚報が効かない手番・乱れて攻められない手番（主人公）・乱した者・虚報を使った手番
  bra: number; // 一騎討ちに使う武勇
  rival?: boolean; // 同輩の駒（味方だが自分では動かせない。討ち取りは同輩の手柄）
  npc?: boolean; // 自分では動かせない味方（同輩・同僚）。手番の終わりに自分で動き、討ち取りは主人公の手柄にならない
  kills?: number; dealt?: number; // この盤で討ち取った数・与えた傷（配下の成長に）
}
export interface Ban {
  lead?: { me: number; foe: number; meInt?: number; foeInt?: number };
  kyoTegara?: number; // 虚報で乱した敵が討たれた手柄 // 名のない兵の腕を決める、その側の大将の統率
  w: number; h: number; terr: Terr[]; pieces: Piece[]; turn: number; maxTurn: number; phase: BSide;
  log: string[]; tegara: number; kills: number; rivalTegara: number; over?: 'win' | 'lose' | 'retreat' | 'time'; seed: number;
  floor?: 'ita'; dojo?: boolean; ikki?: boolean; // ikki: 一騎討ちの盤（道場と同じ決まり） // 道場破り: 板の間の一対一（局面の変わり目なし。時切れは体力の割合で判定）
  end: 'oiuchi' | 'shingari'; ichiban?: boolean; event?: string; // 終盤の形（勝ち戦なら追い討ち、負け戦なら殿）・一番槍が出たか・局面の変わり目の知らせ
  mid: BanSetup['foe']; late: BanSetup['foe']; // 中盤に現れる敵・殿で迫る敵
  duel?: Duel; duelWon?: string[]; duelLost?: number; // 一騎討ち（いま戦っている・勝った相手の名・負けた数）
  mochi?: Mochi; rescued?: number; // 持ち場（足軽大将から）・後詰めで救った組の数
  goal?: Goal; goalLabel?: string; breached?: boolean; night?: boolean; honjin?: boolean; // night: 夜討ち（盤を暗く）。honjin: 本陣の盤（退くは「本陣を下げる」） // 小競り合いのねらい（主命。なければ合戦の槍働き）・砦を破られた
}
// 小競り合い（足軽大将の主命）のねらい: reach 主人公が敵の端（一番上の行）に着けば果たす・rout 敵を討ち払えば果たす・hold 手番の終わりまで主人公が持ちこたえれば果たす
export type Goal = 'reach' | 'rout' | 'hold';
export const GOAL_NAME: Record<Goal, string> = { reach: '物見（敵陣の端まで）', rout: '夜討ち（砦の敵を討ち払う）', hold: '砦の守り（持ちこたえる）' };
// 持ち場: 先陣（敵が近くから始まり、一番槍は倍）・脇備え（中盤から横を突けて傷+2）・鉄砲備え（モブが鉄砲、陣の前に柵）・後詰め（崩れかけた味方の組を救う）
export type Mochi = 'senjin' | 'waki' | 'teppo' | 'gozume';
export const MOCHI_NAME: Record<Mochi, string> = { senjin: '先陣', waki: '脇備え', teppo: '鉄砲備え', gozume: '後詰め' };
export const MOCHI_DESC: Record<Mochi, string> = { senjin: '敵が近くから始まる。一番槍の手柄は倍、敵の足軽が一駒多い', waki: '中盤から敵の横を突ける（傷+2）', teppo: 'モブが鉄砲になり、陣の前に柵が立つ', gozume: '盤の中ほどで崩れかけた味方の組を二つ救う（足が遅く傷も深い。生き残れば一組につき手柄+2）' };
// 一騎討ち: 三合のうち二合を取れば勝ち。攻める・受ける・崩すの三すくみ（攻めは崩しに、崩しは受けに、受けは攻めに勝つ）
export interface Duel { me: number; foe: number; sub: Ban } // 一騎討ち: 本盤の主人公と敵将の駒の番号と、二人だけの小さな盤
export const KIND: Record<BKind, { name: string; ch: string; mov: number; rmin: number; rmax: number; hp: number; atk: number; def: number }> = {
  kiba: { name: '騎馬', ch: '騎', mov: 5, rmin: 1, rmax: 1, hp: 26, atk: 10, def: 4 },
  ashi: { name: '足軽', ch: '足', mov: 4, rmin: 1, rmax: 1, hp: 22, atk: 9, def: 4 },
  yumi: { name: '弓', ch: '弓', mov: 3, rmin: 2, rmax: 3, hp: 16, atk: 8, def: 2 },
  teppo: { name: '鉄砲', ch: '鉄', mov: 2, rmin: 2, rmax: 4, hp: 16, atk: 12, def: 2 },
};
export const TERR_NAME: Record<Terr, string> = { '.': '野', saku: '柵', mori: '林', tate: '矢盾', kawa: '川', oka: '丘' };
export const DUEL = { TEGARA: 3 }; // 一騎討ちで討ち取った時の手柄（名のある将の手柄に足す）
// 一騎討ちの盤（道場破りと同じ一対一。駒は騎馬の絵）: 6×6の野、二マスずつ動き、隣を打つ（打たれた方は打ち返す）。八手で決まらなければ残りの体力の割合で判定
export const IKKI = { W: 6, H: 6, TURNS: 8, MOV: 2, HP: 1.6, LOSE_KEEP: 0.1, JUDGE_TEGARA: 4 };
export const BAN = { W: 8, H: 10, TURNS: 8, OKA: 2, CRIT_BASE: 0.05, CRIT_YARI: 0.03, CRIT_MULT: 1.5, TEGARA_MOB: 1, TEGARA_SHO: 5, ICHIBAN: 3, OIUCHI: 1, SHINGARI: 6, NAKA: 4, SHU: 7, LOSE_KEEP: 0.5 };
export const stageOf = (b: Ban) => (b.turn >= BAN.SHU ? 'shu' : b.turn >= BAN.NAKA ? 'naka' : 'jo');
export const stageName = (b: Ban) => b.ikki ? '一騎討ち' : b.dojo ? '一本勝負' : b.goal ? b.goalLabel ?? GOAL_NAME[b.goal] : ({ jo: '序盤', naka: '中盤', shu: b.end === 'oiuchi' ? '終盤・追い討ち' : '終盤・殿' })[stageOf(b)];

// ───────── 乱数（盤ごとの種） ─────────
export function rnd(b: Ban): number { let t = (b.seed = (b.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

// ───────── 駒を作る ─────────
export interface Who { name: string; bra: number; int: number; lea: number; gid?: string; hero?: boolean; sho?: boolean; rival?: boolean; npc?: boolean; yari?: number; hpRate?: number; art?: string; mov?: number }
// 武将の型で駒を決める: 武勇が知略より10以上高ければ足軽、知略が10以上高ければ弓、それ以外は鉄砲
export const kindOf = (w: { bra: number; int: number }): BKind => (w.bra - w.int >= 10 ? 'ashi' : w.int - w.bra >= 10 ? 'yumi' : 'teppo');
const atkStat = (k: BKind, w: Who) => (k === 'yumi' ? w.int : k === 'teppo' ? (w.bra + w.int) / 2 : w.bra);
// 駒の値（DESIGN: 盤は首取りの個人技）。武将: 攻め＝素＋(攻めの能力−50)÷4＋武芸の段＋剣豪2、守り＝素＋(武勇−50)÷12、体＝素＋武勇÷10。
// 名のない兵: 腕＝30＋大将の統率×0.3（統率50で45）。攻め＝素＋(腕−50)÷4、守り＝素−1＋(腕−45)÷12、体＝素−4＋(腕−45)÷5
export const PIECE = { ATK_DIV: 4, DEF_DIV: 12, HP_DIV: 10, KENSEI_ATK: 2, KENSEI_CRIT: 0.1, YARI_ATK: 1, MOB_BASE: 30, MOB_LEA: 0.3, MOB_MID: 45, MOB_HP_DIV: 5 };
export const mobArm = (lea: number) => PIECE.MOB_BASE + lea * PIECE.MOB_LEA;
export function makePiece(id: number, side: BSide, kind: BKind, w: Who | null, x: number, y: number, leadLea = 50, leadInt = 50): Piece {
  const K = KIND[kind];
  const kensei = !!w?.gid && TRAITS[w.gid] === 'kensei';
  const arm = mobArm(leadLea);
  const atk = w ? Math.max(3, K.atk + Math.round((atkStat(kind, w) - 50) / PIECE.ATK_DIV) + (w.yari ?? 0) * PIECE.YARI_ATK + (kensei ? PIECE.KENSEI_ATK : 0)) : Math.max(3, K.atk + Math.round((arm - 50) / PIECE.ATK_DIV));
  const def = w ? Math.max(1, K.def + Math.round((w.bra - 50) / PIECE.DEF_DIV)) : Math.max(1, K.def - 1 + Math.round((arm - PIECE.MOB_MID) / PIECE.DEF_DIV));
  const maxhp = w ? K.hp + Math.round(w.bra / PIECE.HP_DIV) : Math.max(6, K.hp - 4 + Math.round((arm - PIECE.MOB_MID) / PIECE.MOB_HP_DIV));
  const hp = Math.max(1, Math.round(maxhp * (w?.hpRate ?? 1)));
  return {
    id, side, kind, name: w?.name ?? `${side === 'me' ? '味方' : '敵'}の${K.name}`, gid: w?.gid, hero: w?.hero, sho: w?.sho, rival: w?.rival, npc: w?.npc || w?.rival, art: w?.art,
    hp, maxhp, atk, def, int: w?.int ?? Math.round(KY.MOB_INT0 + leadInt * KY.MOB_INT), mov: w?.mov ?? K.mov, rmin: K.rmin, rmax: K.rmax, crit: BAN.CRIT_BASE + (w?.yari ?? 0) * BAN.CRIT_YARI + (kensei ? PIECE.KENSEI_CRIT : 0),
    x, y, moved: false, acted: false, alive: true, kyoho: w ? kyohoUses(w.int) : 0, // 虚報は知略60からの武将だけ（知略60で1回・75で2回・90で3回）
    bra: w ? w.bra + (w.yari ?? 0) * 4 : 40, // 一騎討ちに使う武勇（武芸一段で+4）
  };
}

// ───────── 盤を作る ─────────
export interface BanSetup { honjin?: boolean; goalLabel?: string; goal?: Goal; fort?: 'foe' | 'me'; sleep?: boolean; spread?: boolean; mochi?: Mochi; rescue?: { kind: BKind; who: Who | null }[]; me: { kind: BKind; who: Who | null }[]; foe: { kind: BKind; who: Who | null }[]; seed: number; maxTurn?: number; end?: 'oiuchi' | 'shingari'; mid?: { kind: BKind; who: Who | null }[]; late?: { kind: BKind; who: Who | null }[] }
// その側の大将の統率（味方は主人公、敵は名のある将の中で最も高い者。名のある者がいなければ50）
function leadOf(list: BanSetup['me']): Who | null { const ws = list.map((u) => u.who).filter((w): w is Who => !!w); return ws.find((w) => w.hero) ?? ws.filter((w) => w.sho).sort((a, c) => c.lea - a.lea)[0] ?? [...ws].sort((a, c) => c.lea - a.lea)[0] ?? null; }
function leadLea(list: BanSetup['me']): number { const ws = list.map((u) => u.who).filter((w): w is Who => !!w); const h = ws.find((w) => w.hero) ?? ws.filter((w) => w.sho).sort((a, c) => c.lea - a.lea)[0] ?? ws.sort((a, c) => c.lea - a.lea)[0]; return h ? h.lea : 50; }
export function newBan(o: BanSetup): Ban {
  const b: Ban = { w: BAN.W, h: BAN.H, terr: Array(BAN.W * BAN.H).fill('.'), pieces: [], turn: 1, maxTurn: o.maxTurn ?? BAN.TURNS, phase: 'me', log: [], tegara: 0, kills: 0, rivalTegara: 0, seed: o.seed | 0 || 1, end: o.end ?? 'oiuchi', mid: o.mid ?? [], late: o.late ?? [], mochi: o.mochi, goal: o.goal, goalLabel: o.goalLabel };
  // 地形: 中ほど（上下3行は陣地として空ける）に林・丘・柵、川を一筋
  const mid = (y: number) => y >= 3 && y <= b.h - 4;
  const put = (t: Terr, n: number) => { for (let k = 0, tries = 0; k < n && tries < 60; tries++) { const x = Math.floor(rnd(b) * b.w), y = 3 + Math.floor(rnd(b) * (b.h - 6)); if (mid(y) && b.terr[y * b.w + x] === '.') { b.terr[y * b.w + x] = t; k++; } } };
  // 川: 盤の左の端から右の端まで一筋（一列に一マス）。途中で一度、上か下へ一行ずれる（4〜5行目のあたり）。四度に一度は川のない盤
  if (rnd(b) < 0.75) { let ry = 4 + Math.floor(rnd(b) * 2); const jog = 2 + Math.floor(rnd(b) * 4), dy = ry === 4 ? 1 : -1; for (let x = 0; x < b.w; x++) { if (x === jog) { b.terr[ry * b.w + x] = 'kawa'; ry += dy; } b.terr[ry * b.w + x] = 'kawa'; } } // ずれる列は二マス（川筋を途切れさせない）
  put('mori', 2 + Math.floor(rnd(b) * 2)); put('oka', 2); put('tate', 1 + Math.floor(rnd(b) * 2)); // 野の障害物は矢盾
  // 並べる: 味方は下の2行、敵は上の2行。主人公（騎馬）は真ん中
  const place = (side: BSide, list: BanSetup['me']) => {
    const rows = side === 'me' ? [b.h - 1, b.h - 2] : o.mochi === 'senjin' ? [2, 3] : [0, 1]; // [後ろ, 前]。弓・鉄砲は後ろ。先陣は敵が二行近い
    const cols = [3, 4, 2, 5, 1, 6, 0, 7];
    list.forEach((u, i) => { const y = rows[u.kind === 'yumi' || u.kind === 'teppo' ? 0 : 1], used = (x: number) => b.pieces.some((p) => p.x === x && p.y === y); const x = cols.find((c) => !used(c)) ?? i % b.w; b.pieces.push(makePiece(b.pieces.length, side, u.kind, u.who, x, y, b.lead![side], (side === 'me' ? b.lead!.meInt : b.lead!.foeInt) ?? 50)); });
  };
  if (o.mochi === 'teppo') for (let x = 2; x <= 5; x++) b.terr[(b.h - 3) * b.w + x] = 'saku'; // 鉄砲備え: 陣の前に柵
  if (o.mochi === 'senjin') for (let y = 2; y <= 3; y++) for (let x = 0; x < b.w; x++) b.terr[y * b.w + x] = '.'; // 先陣: 敵の陣を空ける
  if (o.fort) { const y = o.fort === 'foe' ? 2 : b.h - 3; for (let x = 0; x < b.w; x++) b.terr[y * b.w + x] = x === 3 || x === 4 ? '.' : 'saku'; for (let x = 0; x < b.w; x++) if (b.terr[(y + (o.fort === 'foe' ? 1 : -1)) * b.w + x] === 'saku') b.terr[(y + (o.fort === 'foe' ? 1 : -1)) * b.w + x] = '.'; } // 砦: 一行の柵（真ん中の二マスが木戸）
  b.lead = { me: leadLea(o.me), foe: leadLea(o.foe), meInt: leadOf(o.me)?.int ?? 50, foeInt: leadOf(o.foe)?.int ?? 50 };
  place('me', o.me); place('foe', o.foe);
  if (o.spread) for (const p of b.pieces) if (p.side === 'foe') { for (let k = 0; k < 30; k++) { const x = Math.floor(rnd(b) * b.w), y = 1 + Math.floor(rnd(b) * 4); if (!at(b, x, y) && !isWall(terrAt(b, x, y))) { p.x = x; p.y = y; break; } } } // 物見: 敵は2〜5行目に散らばって見張る
  if (o.sleep) b.night = true;
  if (o.honjin) b.honjin = true;
  if (o.sleep) for (const p of b.pieces) if (p.side === 'foe') p.confused = 1; // 夜討ち: 敵ははじめの一手、寝込んでいて乱れる
  // 後詰め: 盤の中ほど（5行目）に、崩れかけた味方の組（体は半ば。自分では動かせない）
  (o.rescue ?? []).forEach((u, i) => { const x = [2, 5, 3, 4][i % 4], y = 5; b.terr[y * b.w + x] = '.'; const p = makePiece(b.pieces.length, 'me', u.kind, u.who, x, y, b.lead!.me, b.lead!.meInt ?? 50); p.npc = true; p.hp = Math.ceil(p.maxhp * 0.4); p.mov = 2; (p as Piece & { rescue?: boolean }).rescue = true; p.name = `崩れかけた味方の${KIND[u.kind].name}`; b.pieces.push(p); });
  return b;
}

// ───────── 盤のしくみ ─────────
export const at = (b: Ban, x: number, y: number) => b.pieces.find((p) => p.alive && p.x === x && p.y === y) ?? null;
export const terrAt = (b: Ban, x: number, y: number): Terr => b.terr[y * b.w + x];
export const dist = (a: { x: number; y: number }, c: { x: number; y: number }) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y);
const inside = (b: Ban, x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// 動ける先（味方の駒は通り抜けられるが止まれない。敵の駒と柵は通れない。川は足が2つ）
export function reach(b: Ban, p: Piece): { x: number; y: number }[] {
  if (p.moved || p.acted) return [];
  const best = new Map<number, number>([[p.y * b.w + p.x, 0]]), q: [number, number, number][] = [[p.x, p.y, 0]];
  while (q.length) {
    q.sort((a, c) => a[2] - c[2]); const [x, y, c] = q.shift()!;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (!inside(b, nx, ny)) continue;
      const t = terrAt(b, nx, ny); if (isWall(t)) continue;
      const o = at(b, nx, ny); if (o && o.side !== p.side) continue;
      const nc = c + (t === 'kawa' ? 2 : 1); if (nc > p.mov) continue;
      const k = ny * b.w + nx; if ((best.get(k) ?? Infinity) <= nc) continue;
      best.set(k, nc); q.push([nx, ny, nc]);
    }
  }
  return [...best.keys()].map((k) => ({ x: k % b.w, y: Math.floor(k / b.w) })).filter((t) => (t.x === p.x && t.y === p.y) || !at(b, t.x, t.y));
}
export const canShoot = (b: Ban, p: Piece) => p.kind !== 'teppo' || (p.noShootUntil ?? 0) < b.turn;
// その場から攻められる敵
export function targets(b: Ban, p: Piece, from: { x: number; y: number } = p): Piece[] {
  if (p.acted || !canShoot(b, p) || p.dazed === b.turn) return []; // 乱れた主人公は攻められない（動けはする）
  return b.pieces.filter((o) => o.alive && o.side !== p.side && dist(from, o) >= p.rmin && dist(from, o) <= p.rmax);
}
// 傷の見積もり（乱れと会心を除く）
export function baseDmg(b: Ban, a: Piece, d: Piece) {
  let v = a.atk - d.def + (terrAt(b, a.x, a.y) === 'oka' ? BAN.OKA : 0) + (b.mochi === 'waki' && a.side === 'me' && d.side === 'foe' && b.turn >= BAN.NAKA ? 2 : 0); // 脇備えは中盤から横を突く
  if (a.rmax > 1 && terrAt(b, d.x, d.y) === 'mori') v /= 2; // 林の中の駒は、弓・鉄砲の傷が半分
  return Math.max(1, Math.round(v));
}
function hit(b: Ban, a: Piece, d: Piece, counter: boolean): string {
  const crit = rnd(b) < a.crit;
  const v = Math.max(1, Math.round(baseDmg(b, a, d) * (0.85 + rnd(b) * 0.3) * (crit ? BAN.CRIT_MULT : 1)));
  d.hp = Math.max(0, d.hp - v);
  if (d.side !== a.side) a.dealt = (a.dealt ?? 0) + v;
  let t = `${a.name}${counter ? 'の返し' : ''}が${d.name}に${v}${crit ? '（会心）' : ''}`;
  if (!b.ichiban && !counter && a.side === 'me' && d.side === 'foe' && a.rmax === 1) { // 一番槍: 最初に敵に槍をつけた者
    b.ichiban = true;
    if (a.hero) { const v0 = BAN.ICHIBAN * (b.mochi === 'senjin' ? 2 : 1); b.tegara += v0; t = `一番槍！（手柄+${v0}） ${t}`; } else if (a.rival) { b.rivalTegara += BAN.ICHIBAN; t += `（一番槍は同輩の${a.name}に取られた）`; } else t += `（一番槍は${a.name}に取られた）`;
  }
  if (d.hp <= 0) {
    d.alive = false; t += `、${d.name}を討ち取った`;
    if (d.side !== a.side) a.kills = (a.kills ?? 0) + 1;
    const v2 = (d.sho ? BAN.TEGARA_SHO : BAN.TEGARA_MOB) + (d.flee ? BAN.OIUCHI : 0);
    if (a.side === 'me' && d.side === 'foe') { if (a.rival) b.rivalTegara += v2; else if (!a.npc) { b.kills++; b.tegara += v2; } }
    if (d.side === 'foe' && d.confused && d.confBy !== undefined && b.pieces[d.confBy]?.hero) { b.tegara += KY.TEGARA; b.kyoTegara = (b.kyoTegara ?? 0) + KY.TEGARA; } // 計略の手柄
  }
  return t;
}
// 攻める（隣接攻撃の駒は、生きていれば返す）
export function attack(b: Ban, a: Piece, d: Piece): string {
  const lines = [hit(b, a, d, false)];
  if (d.alive && d.rmax === 1 && dist(a, d) === 1) lines.push(hit(b, d, a, true));
  if (a.kind === 'teppo') a.noShootUntil = b.turn + 1;
  a.acted = true; a.moved = true;
  const t = lines.join('。') + '。'; b.log.push(t); judge(b); return t;
}
export function move(b: Ban, p: Piece, x: number, y: number): boolean {
  if (!reach(b, p).some((t) => t.x === x && t.y === y)) return false;
  p.x = x; p.y = y; p.moved = true; return true;
}
export function wait(p: Piece) { p.moved = true; p.acted = true; }
export const hero = (b: Ban) => b.pieces.find((p) => p.hero) ?? null;
// 道場の判定: 残りの体力の割合が師範より多ければ勝ち（同じなら負け。看板は簡単には渡らない）
export function dojoJudge(b: Ban): boolean { const h = hero(b), f = b.pieces.find((p) => p.side === 'foe'); return !!h && !!f && h.hp / h.maxhp > Math.max(0, f.hp) / f.maxhp; }
function judge(b: Ban) {
  if (b.over) return;
  const h = hero(b);
  if (b.goal === 'reach' && h?.alive && h.y === 0) { b.over = 'win'; b.log.push('敵陣の端まで見届けた。'); return; }
  if (b.goal === 'hold' && b.pieces.some((p) => p.alive && p.side === 'foe' && p.y >= b.h - 2)) { b.over = 'lose'; b.breached = true; b.log.push('敵に砦の内へ踏み込まれた。砦は破られた。'); return; } // 砦の守り: 下の二行（砦の内）に敵が入れば破られる
  if (b.dojo && h && !h.alive) { b.over = 'lose'; b.log.push('一本取られた。'); return; }
  if (b.dojo && !b.pieces.some((p) => p.alive && p.side === 'foe')) { b.over = 'win'; b.log.push('一本！ 師範を打ち負かした。'); return; }
  if (h && !h.alive) { b.over = 'lose'; b.tegara = Math.floor(b.tegara * BAN.LOSE_KEEP); b.log.push(`${h.name}は手傷を負い、後ろへ運ばれた（手柄の半ばを失った）。`); return; }
  if (!b.pieces.some((p) => p.alive && p.side === 'foe')) { b.over = 'win'; b.log.push('目の前の敵を討ち払った。'); countRescue(b); }
}
// 後詰め: 盤が終わった時、生き残った崩れかけの組一つにつき手柄+2（主人公が倒れた時は数えない）
function countRescue(b: Ban) {
  if (b.mochi !== 'gozume' || b.rescued !== undefined || b.over === 'lose') return;
  const n = b.pieces.filter((p) => (p as Piece & { rescue?: boolean }).rescue && p.alive).length;
  b.rescued = n; if (n) { b.tegara += n * 2; b.log.push(`崩れかけた味方の組を${n}つ救った（手柄+${n * 2}）。`); }
}
export function retreat(b: Ban) { if (!b.over) { b.over = 'retreat'; b.log.push(b.honjin ? '本陣を下げた。' : '持ち場へ退いた。'); countRescue(b); } }
// 手番を終える
export function endPhase(b: Ban) {
  if (b.over) return;
  if (b.phase === 'me') { b.phase = 'foe'; for (const p of b.pieces) if (p.side === 'foe') { p.moved = false; p.acted = false; } return; }
  b.phase = 'me'; b.turn++; b.event = undefined;
  if (b.turn > b.maxTurn && b.dojo) { const r = dojoJudge(b); b.over = r ? 'win' : 'lose'; b.log.push(`時が尽きた。判定で${r ? '勝ち（師範の方が深く打たれていた）' : '負け（打たれた深さで及ばなかった）'}。`); return; }
  if (b.turn > b.maxTurn) {
    b.over = 'time'; countRescue(b);
    const h = hero(b);
    if (b.goal) b.log.push(b.goal === 'hold' && h?.alive ? '砦を持ちこたえた。' : b.goal === 'reach' ? '敵陣の端まで行き着けなかった。' : '砦の敵を討ち払えなかった。');
    else if (b.end === 'shingari' && h?.alive) { b.tegara += BAN.SHINGARI; b.log.push(`殿を務め上げた（手柄+${BAN.SHINGARI}）。`); }
    else b.log.push(b.end === 'oiuchi' ? '敵は散り、追い討ちを止めた。' : '合戦の流れが変わり、槍を収めた。');
    return;
  }
  for (const p of b.pieces) if (p.side === 'me') { p.moved = false; p.acted = false; }
  if (b.turn === BAN.NAKA && b.mid.length) { const n = spawn(b, b.mid); b.event = `中盤: 敵の新手が現れた（${n.join('・')}）。${b.mochi === 'waki' ? '脇備えから敵の横が開いた。いまから攻めは傷+2。' : ''}`; b.log.push(b.event); }
  if (b.turn === BAN.SHU && !b.dojo) {
    if (b.end === 'oiuchi') { for (const p of b.pieces) if (p.side === 'foe' && p.alive) p.flee = true; b.event = '終盤: 味方の勝ち戦。敵が崩れて逃げ出した。追い討ちで討つほど手柄になる。'; }
    else { const n = spawn(b, b.late); b.event = `終盤: 味方の負け戦。殿を命じられた。${b.maxTurn}手目の終わりまで、あなたが持ちこたえれば手柄（敵の追手: ${n.join('・') || 'なし'}）。`; }
    b.log.push(b.event);
  }
  judge(b);
}
// 新手を上の2行の空いた所に置く
function spawn(b: Ban, list: BanSetup['foe']): string[] {
  const out: string[] = [];
  for (const u of list) {
    const free: [number, number][] = []; for (const y of [0, 1, 2]) for (let x = 0; x < b.w; x++) if (!at(b, x, y) && !isWall(terrAt(b, x, y))) free.push([x, y]);
    if (!free.length) break;
    const [x, y] = free[Math.floor(rnd(b) * free.length)];
    const p = makePiece(b.pieces.length, 'foe', u.kind, u.who, x, y, b.lead?.foe ?? 50, b.lead?.foeInt ?? 50); p.moved = true; p.acted = true; b.pieces.push(p); out.push(p.sho ? p.name : KIND[u.kind].name);
  }
  return out;
}

// ───────── 虚報（知略で敵を惑わせる。知略60からの武将だけ）DESIGN: 陣中に偽りの報せを広める ─────────
// 敵の駒すべてに一つずつ振る。掛かる見込み＝0.4＋(自分の知略−相手の知略)÷100（1割〜8割）。名のない兵の知略は大将の知略で決まる（20＋大将の知略×0.4）
// 掛かった駒は最大2手乱れる。乱れた駒は自分の手番のはじめに (武勇−40)÷100 の見込みで我に返る。我に返った直後の一手は掛からない
// 虚報は手番を使わない（一手に一度。使ったあとも動いて攻められる）。乱れた敵がその間に討たれたら、乱した主人公に手柄+1
export const KY = { MIN: 60, BASE: 45, PER: 15, P0: 0.4, LO: 0.1, HI: 0.8, TURNS: 2, MOB_INT0: 20, MOB_INT: 0.4, REC0: 40, TEGARA: 1, AI_EXPECT: 1.2, AI_NEAR: 3 };
export const kyohoChance = (a: Piece, d: Piece) => keiChance('kyoho', 'ban', a.int, d.int); // 計略は一つの決まり（keiryaku.ts）
export const recoverChance = (p: Piece) => recoverP(p.bra);
export const kyohoReady = (b: Ban, a: Piece) => a.alive && a.kyoho > 0 && !a.confused && a.dazed !== b.turn && a.kyoAt !== b.turn;
export const kyohoTargets = (b: Ban, a: Piece): Piece[] => (kyohoReady(b, a) ? b.pieces.filter((o) => o.alive && !o.gone && o.side !== a.side && !o.confused && o.calm !== b.turn) : []);
export const kyohoExpect = (b: Ban, a: Piece) => kyohoTargets(b, a).reduce((t, d) => t + kyohoChance(a, d), 0);
export function kyoho(b: Ban, a: Piece): string {
  const ts = kyohoTargets(b, a); if (!ts.length) return '';
  a.kyoho--; a.kyoAt = b.turn;
  const hit: string[] = [];
  for (const d of ts) if (rnd(b) < kyohoChance(a, d)) { d.confused = KY.TURNS; d.confBy = a.id; hit.push(d.side === 'foe' && !d.sho && !d.gid && !d.hero ? KIND[d.kind].name : d.name); }
  const t = hit.length ? `${a.name}の虚報が陣中に広まり、${hit.join('・')}が乱れた（${hit.length}／${ts.length}駒）。` : `${a.name}は虚報を流したが、誰も乗らなかった。`;
  b.log.push(t); return t;
}
// 乱れた駒の手番のはじめ: 武勇しだいで我に返る。主人公は乱れても動けるが攻められない。返すのは 'back'（我に返った）・'dazed'（主人公）・'wild'（勝手に動く）
function confuseTick(b: Ban, p: Piece): 'back' | 'dazed' | 'wild' {
  if (rnd(b) < recoverChance(p)) { p.confused = 0; p.calm = b.turn + 1; b.log.push(`${p.name}は早くも我に返った。`); return 'back'; }
  if (p.hero) { p.dazed = b.turn; p.confused = Math.max(0, (p.confused ?? 1) - 1); if (!p.confused) p.calm = b.turn + 1; b.log.push(`${p.name}は乱れていて、この手は攻められない。`); return 'dazed'; }
  return 'wild';
}
// 惑った駒: 勝手に動き、近くの駒を敵味方構わず攻めることがある
function confusedStep(b: Ban, p: Piece): string | null {
  const tiles = reach(b, p); const t = tiles[Math.floor(rnd(b) * tiles.length)] ?? p;
  p.x = t.x; p.y = t.y; p.moved = true;
  const near = b.pieces.filter((o) => o.alive && o !== p && dist(p, o) >= p.rmin && dist(p, o) <= p.rmax);
  let out: string | null = null;
  if (near.length && canShoot(b, p) && rnd(b) < 0.7) { const d = near[Math.floor(rnd(b) * near.length)]; out = `（乱れて）${attack(b, p, d)}`; }
  p.acted = true;
  if (p.alive && p.confused) { p.confused--; if (!p.confused) { p.calm = b.turn + 1; b.log.push(`${p.name}は我に返った。`); } }
  return out;
}
// 自分の手番のはじめ: 惑っている味方の駒は勝手に動く
export function runConfused(b: Ban, side: BSide): string[] {
  const out: string[] = [];
  for (const p of b.pieces.filter((q) => q.side === side && q.alive && q.confused)) { const k = confuseTick(b, p); if (k !== 'wild') { out.push(b.log[b.log.length - 1]); continue; } const t = confusedStep(b, p); if (t) out.push(t); if (b.over) break; }
  return out;
}
// 逃げる駒（追い討ち）: 上の端へ。端に着けば盤から去る
function fleeStep(b: Ban, p: Piece): string | null {
  const tiles = reach(b, p); let best = tiles[0] ?? p;
  for (const t of tiles) if (t.y < best.y) best = t;
  p.x = best.x; p.y = best.y; p.moved = true; p.acted = true;
  if (p.y === 0) { p.alive = false; p.gone = true; const t = `${p.name}は逃げ去った。`; b.log.push(t); judge(b); return t; }
  return null;
}

// ───────── 動かし方（敵の手番と、オート） ─────────
// 一つの駒の一手: 攻められる所へ動いて攻める。攻められなければ、いちばん近い敵へ寄る
export function aiStep(b: Ban, p: Piece): string | null {
  if (!p.alive || p.acted || b.over) return null;
  if (p.confused && p.dazed !== b.turn) { const k = confuseTick(b, p); if (k === 'wild') return confusedStep(b, p); }
  if (p.flee) return fleeStep(b, p);
  if ((p as Piece & { rescue?: boolean }).rescue) { // 崩れかけた味方の組は、攻めずに味方の陣（下の端）へ退がる
    const tiles = reach(b, p); let best = { t: { x: p.x, y: p.y }, v: -1e9 };
    for (const t of tiles) { const v = t.y * 3 + Math.min(...b.pieces.filter((o) => o.alive && o.side !== p.side).map((o) => dist(t, o)), 9); if (v > best.v) best = { t, v }; }
    p.x = best.t.x; p.y = best.t.y; wait(p); return null;
  }
  const foes = b.pieces.filter((o) => o.alive && o.side !== p.side);
  if (!foes.length) return null;
  // 虚報: 見込みが半分ほどあり、強い相手（主人公・名のある将・攻めの高い駒）が射程にいれば、六割ほどで使う
  if (kyohoReady(b, p)) { // 敵と組み合う手前で、見込みで一駒余りは乱せるなら使う（手番は使わない）
    const close = foes.some((o) => b.pieces.some((m) => m.alive && m.side === p.side && dist(m, o) <= KY.AI_NEAR));
    if (close && kyohoExpect(b, p) >= KY.AI_EXPECT) kyoho(b, p);
  }
  const tiles = p.moved ? [{ x: p.x, y: p.y }] : reach(b, p);
  if (p.dazed === b.turn) { let far = { t: { x: p.x, y: p.y }, v: -1 }; for (const t of tiles) { const v = Math.min(99, ...foes.map((o) => dist(t, o))); if (v > far.v) far = { t, v }; } p.x = far.t.x; p.y = far.t.y; wait(p); return null; } // 乱れた主人公（おまかせ）: 敵から離れる
  // 主人公・名のある将は、体が三分の一を切ったら、討ち取れる相手がいない限り退がる
  if (p.hero && b.goal === 'reach' && p.side === 'me') { // 物見のオート: 敵と組み合わず、なるべく上の端へ
    let best = { t: { x: p.x, y: p.y }, v: 1e9 };
    for (const t of tiles) { const v = t.y * 10 - Math.min(...foes.map((o) => dist(t, o))); if (v < best.v) best = { t, v }; }
    p.x = best.t.x; p.y = best.t.y; p.moved = true; judge(b); if (b.over) return null;
  }
  if ((p.hero || p.sho) && p.hp / p.maxhp < 0.35 && !tiles.some((t) => canShoot(b, p) && targets(b, p, t).some((d) => baseDmg(b, { ...p, x: t.x, y: t.y }, d) >= d.hp))) {
    let far = { t: { x: p.x, y: p.y }, v: -1 };
    for (const t of tiles) { const v = Math.min(...foes.map((o) => dist(t, o))); if (v > far.v) far = { t, v }; }
    p.x = far.t.x; p.y = far.t.y; wait(p); return null;
  }
  let best: { t: { x: number; y: number }; d: Piece; score: number } | null = null;
  if (canShoot(b, p)) for (const t of tiles) for (const d of targets(b, p, t)) {
    const dmg = baseDmg(b, { ...p, x: t.x, y: t.y }, d), kill = dmg >= d.hp ? 30 : 0;
    const back = d.rmax === 1 && dist(t, d) === 1 ? baseDmg(b, d, p) : 0; // 返される傷
    const score = dmg + kill + (d.hero ? 6 : 0) + (d.sho ? 4 : 0) - back * 0.6 + (p.rmax > 1 ? dist(t, d) : 0) + (terrAt(b, t.x, t.y) === 'oka' ? 1 : 0);
    if (!best || score > best.score) best = { t, d, score };
  }
  if (best) { p.x = best.t.x; p.y = best.t.y; p.moved = true; return attack(b, p, best.d); }
  // 寄る: 弓・鉄砲は射程の外の端まで、隣接の駒はなるべく近くへ
  let near: { t: { x: number; y: number }; v: number } | null = null;
  for (const t of tiles) { const m = Math.min(...foes.map((o) => dist(t, o))); const v = p.rmax > 1 ? Math.abs(m - p.rmax) : m; if (!near || v < near.v) near = { t, v }; }
  if (near) { p.x = near.t.x; p.y = near.t.y; }
  wait(p); return null;
}
// 敵の手番をまとめて（画面は一駒ずつ見せるので aiStep を使う）
export function runSide(b: Ban, side: BSide): string[] {
  const out: string[] = [];
  for (const p of b.pieces.filter((q) => q.side === side && q.alive)) { const t = aiStep(b, p); if (t) out.push(t); if (b.over) break; }
  return out;
}
// ───────── 一騎討ち（主人公が名のある将の隣で名乗る） ─────────
export const duelFoes = (b: Ban): Piece[] => { const h = hero(b); return h && h.alive && !h.acted && !h.confused && h.dazed !== b.turn && b.phase === 'me' && !b.over ? b.pieces.filter((p) => p.alive && p.sho && p.side === 'foe' && !p.flee && dist(h, p) === 1) : []; };
// 二人だけの盤: 駒の値（攻め・守り・会心・武勇）はそのまま、今の体力のまま（数合続くよう、道場と同じく1.6倍に）。どちらも騎馬で二マスずつ
function ikkiBoard(me: Piece, foe: Piece, seed: number): Ban {
  const sub = newBan({ me: [], foe: [], seed, maxTurn: IKKI.TURNS, goalLabel: '一騎討ち' });
  sub.w = IKKI.W; sub.h = IKKI.H; sub.terr = Array(IKKI.W * IKKI.H).fill('.'); sub.dojo = true; sub.ikki = true;
  const cl = (p: Piece, id: number, side: BSide, x: number, y: number): Piece => ({ ...p, id, side, kind: 'kiba', rmin: 1, rmax: 1, mov: IKKI.MOV, x, y, moved: false, acted: false, alive: true, kyoho: 0, confused: 0, dazed: undefined, calm: undefined, kyoAt: undefined, confBy: undefined, flee: false, gone: false, noShootUntil: undefined, npc: false, rival: false, hero: side === 'me', sho: false, art: undefined, maxhp: Math.round(p.maxhp * IKKI.HP), hp: Math.max(1, Math.round(p.hp * IKKI.HP)) }); // 敵将は sho にしない（深手で逃げ回らない。道場の師範と同じ）
  sub.pieces = [cl(me, 0, 'me', 3, IKKI.H - 1), cl(foe, 1, 'foe', 3, 0)];
  return sub;
}
export function startDuel(b: Ban, foe: Piece): Duel | null {
  const h = hero(b); if (!h || !duelFoes(b).includes(foe)) return null;
  b.duel = { me: h.id, foe: foe.id, sub: ikkiBoard(h, foe, Math.floor(rnd(b) * 1e9)) };
  b.log.push(`${h.name}が名乗りを上げ、${foe.name}と一騎討ちになった。`);
  return b.duel;
}
// 武将の画面の一騎討ち（合戦の後に敵将が挑んでくる）: 本盤なしで二人だけの盤を立てる
export function ikkiBan(me: Who, foe: Who, seed: number): Ban {
  const tmp = newBan({ me: [{ kind: 'kiba', who: { ...me, hero: true } }], foe: [{ kind: 'kiba', who: { ...foe, sho: true } }], seed });
  return ikkiBoard(tmp.pieces[0], tmp.pieces[1], seed);
}
// 一騎討ちの首尾: ko（討ち取った）・jwin（判定勝ち）・jlose（判定負け）・down（打ち倒された）・retreat（勝負を捨てて退いた）
export type IkkiRes = 'ko' | 'jwin' | 'jlose' | 'down' | 'retreat';
export function ikkiResult(sub: Ban): IkkiRes { const timed = sub.turn > sub.maxTurn; return sub.over === 'win' ? (timed ? 'jwin' : 'ko') : sub.over === 'retreat' ? 'retreat' : timed ? 'jlose' : 'down'; }
export const ikkiWon = (sub: Ban) => ['ko', 'jwin'].includes(ikkiResult(sub));
// 一騎討ちを終えて本盤へ: 傷を本盤の体に戻し、首尾を本盤に書く
export function finishDuel(b: Ban): string {
  const d = b.duel; if (!d || !d.sub.over) return '';
  const sub = d.sub, me = b.pieces[d.me], f = b.pieces[d.foe], sm = sub.pieces[0], sf = sub.pieces[1], r = ikkiResult(sub);
  me.hp = Math.min(me.maxhp, Math.round(Math.max(0, sm.hp) / IKKI.HP)); f.hp = Math.min(f.maxhp, Math.round(Math.max(0, sf.hp) / IKKI.HP));
  let t: string;
  if (r === 'ko') { f.hp = 0; f.alive = false; b.kills++; b.tegara += BAN.TEGARA_SHO + DUEL.TEGARA; (b.duelWon ??= []).push(f.name); t = `一騎討ちで${f.name}を討ち取った（手柄+${BAN.TEGARA_SHO + DUEL.TEGARA}）。`; }
  else if (r === 'jwin') { f.hp = Math.max(1, f.hp); f.flee = true; b.tegara += IKKI.JUDGE_TEGARA; t = `一騎討ちは決着がつかなかったが、${f.name}の方が深く傷ついていた。${f.name}は退いていく（手柄+${IKKI.JUDGE_TEGARA}）。`; }
  else if (r === 'down') { me.hp = Math.max(1, Math.round(me.maxhp * IKKI.LOSE_KEEP)); f.hp = Math.max(1, f.hp); b.duelLost = (b.duelLost ?? 0) + 1; t = `一騎討ちで${f.name}に打ち倒され、深手を負った。`; }
  else { me.hp = Math.max(1, me.hp); f.hp = Math.max(1, f.hp); b.duelLost = (b.duelLost ?? 0) + 1; t = r === 'retreat' ? `一騎討ちの勝負を捨てて、${f.name}から退いた。` : `一騎討ちは決着がつかず、${me.name}の方が深く傷ついていた。`; }
  me.acted = true; me.moved = true; b.duel = undefined;
  b.log.push(t); judge(b); return t;
}
export function endDuel(b: Ban) { b.duel = undefined; }
// オート: 終わるまで両方を動かす
export function autoAll(b: Ban) {
  for (let g = 0; g < 100 && !b.over; g++) {
    const h = hero(b);
    if (b.phase === 'me' && h?.alive && h.hp / h.maxhp < 0.25) { retreat(b); break; } // 主人公が危うければ、手柄を確かめて退く
    runSide(b, b.phase); endPhase(b);
  }
}
