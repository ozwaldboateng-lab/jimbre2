// 城主は立場: 城の欄（castle.governor）で表す。部隊・奉行・小役と兼ねられ、城を出ても城主のまま。
// 身分の 'governor' は「城主で、いま城に詰めている（待機）」の意味だけに使う（部隊に出れば 'army'・'camp' になるが、城主の欄は残る）。
// 城主のいない城は作らない: 毎月、空いた城に家中の者を任じ、誰もいなければ名のない城番を置く。
import { hexDist } from './map';
import { SEI, MEI } from './hitode';
import { addLog, rand } from './state';
import type { Castle, GameState, General } from './types';

export const JOSHU = {
  ARMY_FAR: 3, // 部隊の大将を城主に回す時の遠さの上乗せ（城にいる者・近くで待機の者を先に）
  KYU_FREE_ON: 75, // 旧主の縁が切れる当家への恩
  KYU_FOLLOW_SPAN: 35, // 旧主が背いた時: ついて行く見込み = (縁が切れる恩 − 恩) / これ
};

// 城の持ち主（城持ち）: 主人公の領なら主人公、家臣の知行（主人公の方面を除く）なら領主
export function castleLord(s: GameState, c: Castle): string | null {
  const H = s.hero, me = H ? s.generals[H.id] : null;
  if (H && me?.clan && c.owner === me.clan && (H.fuchu === c.i || (H.ryo ?? []).includes(c.i))) return H.id;
  for (const f of s.fronts ?? []) if (!f.vacant && !f.manual && f.castles.includes(c.i) && s.generals[f.leader]?.clan === c.owner) return f.leader;
  return null;
}

export const govCastle = (s: GameState, id: string | null | undefined): Castle | null => (id ? s.castles.find((c) => c.governor === id) ?? null : null);
export const isGov = (s: GameState, g: General | null | undefined) => !!g && s.castles.some((c) => c.governor === g.id);
export const isBanshu = (g: General | null | undefined) => !!g && /^jb_/.test(g.id);

const AWAY = ['army', 'dead', 'captive', 'ronin', 'young'];
// 籠城の大将: 城主が城にいればその人、いなければ城にいる家中で統率の高い者
export function keeperOf(s: GameState, c: Castle): string | null {
  const gov = c.governor ? s.generals[c.governor] : null;
  if (gov && gov.clan === c.owner && gov.loc === c.i && !AWAY.includes(gov.status)) return gov.id;
  if (!c.owner) return gov?.id ?? null;
  let best: General | null = null;
  for (const g of Object.values(s.generals)) if (g.clan === c.owner && g.loc === c.i && ['free', 'governor', 'bugyo', 'tsukai', 'camp'].includes(g.status) && (!best || g.lea > best.lea)) best = g;
  return best?.id ?? null;
}

// 城主に任じる（ほかの城の城主は解く。城にいて待機していれば城に詰める）
export function setGov(s: GameState, c: Castle, g: General) {
  for (const x of s.castles) if (x !== c && x.governor === g.id) x.governor = null;
  const old = c.governor && c.governor !== g.id ? s.generals[c.governor] : null;
  if (old && old.status === 'governor') old.status = 'free';
  c.governor = g.id;
  if (g.status === 'free' || g.status === 'governor') { g.status = 'governor'; g.loc = c.i; }
  if (old && isBanshu(old)) retireBanshu(s, old);
}
// 城主を解く
export function unsetGov(s: GameState, c: Castle) {
  const x = c.governor ? s.generals[c.governor] : null;
  c.governor = null;
  if (x && x.status === 'governor') x.status = 'free';
}

// 城主として任じてよい者（陪臣・主人公・一揆の頭・城番は外す）
const CAN = ['free', 'governor', 'army', 'camp', 'bugyo', 'tsukai'];
const eligible = (s: GameState, g: General, clan: string) => g.clan === clan && CAN.includes(g.status) && !g.liege && !g.ikki && s.hero?.id !== g.id && !isBanshu(g) && !(g as General & { yohei?: string }).yohei; // 傭兵の頭は城主にしない（doin.ts）
const posHex = (s: GameState, g: General) => (g.status === 'army' && g.army !== null && s.armies[g.army] ? s.armies[g.army].hex : s.castles[g.loc]?.hex);

// 空いた城の城主の当て: 城にいる者（魅力の高い者から）→ 家中で一番近い者（部隊の大将でもよい）
// 知行・主人公の領の城は、まず城持ちとその与力（旧主の縁の者）から。旧主の縁のある者・主人公の腹心の与力は、ほかの城にはなるべく回さない
export function pickGov(s: GameState, c: Castle, taken: Set<string>): General | null {
  const L = castleLord(s, c);
  const mine = (g: General) => !!L && (g.id === L || g.yoriki === L || g.kyushu === L);
  const tied = (g: General) => (!!g.kyushu && g.kyushu !== L) || (!!g.yoriki && g.yoriki !== L && !isGov(s, g));
  return (L ? pickFrom(s, c, taken, mine) : null) ?? pickFrom(s, c, taken, (g) => !tied(g)) ?? pickFrom(s, c, taken, () => true);
}
function pickFrom(s: GameState, c: Castle, taken: Set<string>, ok: (g: General) => boolean): General | null {
  const clan = c.owner; if (!clan) return null;
  let here: General | null = null, near: General | null = null, nd = Infinity;
  for (const g of Object.values(s.generals)) {
    if (taken.has(g.id) || !eligible(s, g, clan) || !ok(g)) continue;
    if (g.loc === c.i && g.status !== 'army') { if (!here || g.cha * 2 + g.lea > here.cha * 2 + here.lea) here = g; continue; }
    const h = posHex(s, g); if (h === undefined) continue;
    const d = hexDist(h, c.hex) + (g.status === 'army' || g.status === 'camp' ? JOSHU.ARMY_FAR : 0);
    if (d < nd || (d === nd && near && g.cha > near.cha)) { nd = d; near = g; }
  }
  return here ?? near;
}

// 名のない城番を置く
function makeBanshu(s: GameState, c: Castle): General {
  const r = () => rand(s), base = 36 + Math.floor(r() * 14);
  const st = () => Math.min(65, base + Math.floor(r() * 10));
  let id = `jb_${c.i}_${s.turn}`; for (let k = 1; s.generals[id]; k++) id = `jb_${c.i}_${s.turn}_${k}`;
  const g: General = { id, name: SEI[Math.floor(r() * SEI.length)] + MEI[Math.floor(r() * MEI.length)], clan: c.owner, bra: st(), int: st(), lea: st(), cha: st(), status: 'governor', loc: c.i, army: null, captor: null, formerClan: null, rank: 3, merit: 0, born: s.year - 35 - Math.floor(r() * 15) };
  s.generals[id] = g;
  return g;
}
// 城番を退かせる（待機のままなら、名簿から消す）
function retireBanshu(s: GameState, g: General) {
  if (isGov(s, g)) return;
  if (Object.values(s.clans).some((x) => x.leader === g.id)) return; // 家を継いだ城番は消さない（名簿から消すと当主が空になる）
  if (g.status === 'free' || g.status === 'governor') delete s.generals[g.id];
}

// 毎月: 城主の欄を確かめ、空いた城に任じる。城番は、人が空けば入れ替える
export function fillGovernors(s: GameState) {
  const taken = new Set<string>();
  for (const c of s.castles) {
    const g = c.governor ? s.generals[c.governor] : null;
    if (c.governor && (!g || !c.owner || g.clan !== c.owner || ['dead', 'captive', 'ronin', 'young'].includes(g.status) || taken.has(g.id) || (g.liege && g.status !== 'hero'))) unsetGov(s, c); // 陪臣は城主にしない
    if (c.governor) taken.add(c.governor);
  }
  // 身分の 'governor' は城主だけ（城主でなくなった者は待機に、城主で待機の者は城に詰める）
  const leaders = new Set(Object.values(s.clans).map((x) => x.leader).filter((x): x is string => !!x));
  for (const g of Object.values(s.generals)) {
    if (isBanshu(g) && !taken.has(g.id) && (g.status === 'free' || g.status === 'governor') && !leaders.has(g.id)) { delete s.generals[g.id]; continue; } // 退いた城番は名簿から消す（家を継いだ城番は消さない。消すと当主が空になる）
    if (g.status === 'governor' && !taken.has(g.id)) g.status = 'free';
    else if (g.status === 'free' && taken.has(g.id)) { const c = govCastle(s, g.id)!; g.status = 'governor'; g.loc = c.i; }
  }
  for (const c of s.castles) {
    if (!c.owner || !s.clans[c.owner]?.alive) continue;
    const cur = c.governor ? s.generals[c.governor] : null;
    if (cur && !isBanshu(cur)) continue;
    const g = pickGov(s, c, taken);
    if (g) { setGov(s, c, g); taken.add(g.id); if (c.owner === s.player) addLog(s, `${g.name}を${c.name}の城主に任じた。`, 'info', false); continue; }
    if (!cur) { const b = makeBanshu(s, c); c.governor = b.id; taken.add(b.id); }
  }
  syncYoriki(s);
}

// 城持ちの下の城持ちは与力: 主人公の領・家臣の知行の城の城主（当家の直参）は、その城持ちの与力になる（大名の直臣のまま、寄親の指揮に入る）
export function syncYoriki(s: GameState) {
  const want = new Map<string, string>();
  const put = (c: Castle, lord: string) => { const g = c.governor ? s.generals[c.governor] : null; if (g && g.id !== lord && !g.liege && g.clan === c.owner && s.hero?.id !== g.id && !isBanshu(g)) want.set(g.id, lord); };
  const H = s.hero, me = H ? s.generals[H.id] : null;
  if (H && me?.clan) for (const i of [H.fuchu, ...(H.ryo ?? [])]) if (i !== undefined && s.castles[i]?.owner === me.clan) put(s.castles[i], H.id);
  for (const f of s.fronts ?? []) if (!f.vacant && !f.manual && s.generals[f.leader]) for (const i of f.castles) if (s.castles[i]?.owner === s.generals[f.leader].clan) put(s.castles[i], f.leader);
  // 旧主の縁: 降った家の者は旧主の与力（旧主が当家の城持ちのうち）。恩が育てば縁は切れる
  const lordOk = (id: string, clan: string | null) => { const L = s.generals[id]; return !!L && L.clan === clan && !['dead', 'captive', 'ronin'].includes(L.status); };
  for (const g of Object.values(s.generals)) {
    if (!g.kyushu) continue;
    if (!lordOk(g.kyushu, g.clan) || g.liege || (g.on ?? 50) >= JOSHU.KYU_FREE_ON) { g.kyushu = undefined; continue; }
    if (!want.has(g.id) && !isGov(s, g) && (s.fronts ?? []).some((f) => !f.vacant && f.leader === g.kyushu)) want.set(g.id, g.kyushu);
  }
  // 推挙した腹心: 主人公が城持ちなら主人公の与力（主家のほかの城の城主になれば外れる）
  if (H && me?.clan && H.fuchu !== undefined) for (const id of H.suishin ?? []) { const g = s.generals[id]; if (g && g.clan === me.clan && !g.liege && !want.has(id) && !isGov(s, g) && g.status !== 'dead') want.set(id, H.id); }
  const homen = !!H && (H.career?.steps ?? []).includes('homen'); // 方面軍団長の与力は、方面の仕組み（career.ts）が付け外しする
  for (const g of Object.values(s.generals)) {
    const w = want.get(g.id);
    if (w) { g.yoriki = w; continue; }
    if (g.yoriki && !(homen && g.yoriki === H!.id)) g.yoriki = undefined;
  }
}
