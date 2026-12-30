// 家督と遺言: 跡継ぎと後見役を指名し、遺言を残しておけば家督が乱れにくい。
// 跡継ぎが頼りなく、力のある一門がいれば、お家騒動で家が割れることがある（AIの家も同じ）
import { pushScene } from './lines';
import { dueOf, onOf, splitClan } from './on';
import * as R from './rules';
import { addLog, clanArmies, clanCastles, rand } from './state';
import type { Clan, GameState, General } from './types';
import { brothersOf, lineOf } from './oyako';

const usable = (s: GameState, g: General | undefined, clan: string) => !!g && g.clan === clan && !['dead', 'captive', 'ronin'].includes(g.status) && !g.ikki;
export const worth = (g: General) => g.cha + g.lea;
// 跡継ぎの候補: 筋目の順（子と孫 → 兄弟）、次に一門（元服前も）、次に宿老
export function heirCands(s: GameState, clan: string) {
  const L = s.clans[clan].leader, lord = L ? s.generals[L] : null;
  const ok = (g: General) => usable(s, g, clan) && g.id !== L;
  const first = lord ? [...lineOf(s, lord.id, ok), ...brothersOf(s, lord).filter(ok)] : [];
  const rest = Object.values(s.generals).filter((g) => ok(g) && !first.includes(g) && (g.kin || g.rank === 0)).sort((a, b) => Number(!!b.kin) - Number(!!a.kin) || (a.born ?? 0) - (b.born ?? 0));
  return [...first, ...rest];
}
export function regentCands(s: GameState, clan: string, heir?: string) {
  const L = s.clans[clan].leader;
  return Object.values(s.generals).filter((g) => usable(s, g, clan) && g.status !== 'young' && g.id !== L && g.id !== heir && (g.kin || g.rank === 0)).sort((a, b) => b.cha - a.cha);
}
export const heirOf = (s: GameState, C: Clan) => (C.heir && usable(s, s.generals[C.heir], C.id) && C.heir !== C.leader ? s.generals[C.heir] : undefined);
export const regentOf = (s: GameState, C: Clan) => (C.regent && usable(s, s.generals[C.regent], C.id) && C.regent !== C.leader ? s.generals[C.regent] : undefined);

// 家督を継いだあと（ops.succession から）: 指名と遺言の効き目、お家騒動
export function afterSuccession(s: GameState, C: Clan, prev: General | null, pick: General, designated: boolean) {
  if (designated && C.will) {
    const vs = Object.values(s.generals).filter((g) => g.clan === C.id && g.id !== pick.id && !['dead', 'captive', 'ronin', 'young'].includes(g.status));
    if (C.will === 'retainers') for (const g of vs) g.on = Math.min(100, onOf(g) + R.WILL.retainers);
    if (C.will === 'land') for (const c of clanCastles(s, C.id)) c.chian = Math.min(100, c.chian + R.WILL.land);
    if (C.will === 'tenka') C.prestige = Math.min(100, C.prestige + R.WILL.tenka);
    if (prev && C.id === s.player) pushScene(s, prev, 'testament', { heir: pick.name, will: R.WILL_NAME[C.will] });
  }
  C.heir = undefined;
  // 後見役: 指名がなければ（AIも）魅力の高い宿老・一門
  const regent = regentOf(s, C) ?? Object.values(s.generals).filter((g) => usable(s, g, C.id) && g.status !== 'young' && g.id !== pick.id && (g.kin || g.rank === 0)).sort((a, b) => b.cha - a.cha)[0];
  C.regent = undefined;
  if (C.id === s.player) (s.events ??= []).push({ kind: 'katoku', clan: C.id, old: prev?.id ?? null, heir: pick.id, will: designated && C.will ? C.will : null, regent: regent?.id ?? null, young: pick.genpuku !== undefined || (pick.born !== undefined && s.year - pick.born < 18) });
  daikeSplit(s, C, pick, designated); // 第44段
  // お家騒動: 跡継ぎが幼いか頼りなく、はるかに人望のある一門がいる
  const weak = pick.genpuku !== undefined || (pick.born !== undefined && s.year - pick.born < 18) || worth(pick) < 110;
  if (!weak) return;
  const rival = Object.values(s.generals).filter((g) => usable(s, g, C.id) && g.kin && g.id !== pick.id && g.status !== 'young' && worth(g) >= worth(pick) + R.ODOSO_GAP && (onOf(g) < 65 || dueOf(g) > 30))
    .sort((a, b) => worth(b) - worth(a))[0];
  if (!rival || rand(s) >= R.odosoChance(regent?.cha ?? 0) * (designated ? 0.6 : 1)) return;
  // 城主の城と、率いる部隊（城に入っていればその城も）を持って割れる
  const castles = s.castles.filter((c) => c.owner === C.id && (c.governor === rival.id || (rival.army !== null && s.armies[rival.army]?.hex === c.hex))).map((c) => c.i);
  if (!castles.length || clanCastles(s, C.id).length <= castles.length) return;
  const armies = clanArmies(s, C.id).filter((a) => a.main === rival.id);
  if (C.id === s.player) pushScene(s, rival, 'rebel');
  addLog(s, `${C.name}家でお家騒動。${rival.name}が${pick.name}の家督を認めない。`, 'death', C.id === s.player);
  const seat = s.castles[castles[0]]?.id ?? null;
  const nid = splitClan(s, rival, C.id, castles, armies, 'お家騒動で家を割った');
  if (C.id === s.player) (s.events ??= []).push({ kind: 'rebel', leader: rival.id, clan: nid ?? '', name: nid ? s.clans[nid].name : '', castles: castles.length, seat, why: 'odoso', heir: pick.id });
}

// 第44段 大きな家の代替わり: 城の多い家の当主が死ぬと、心の離れた宿老の城主が城ごと離れて独り立ちすることがある（三好長慶の死後のように）。
// 家中の柱が倒れれば、恩でつながっていた家臣は新しい当主に従うとは限らない。AIの家だけ（遊び手の家は離反・お家騒動の仕組みで足りる）
function daikeSplit(s: GameState, C: Clan, pick: General, designated: boolean) {
  const D = R.DAIKE, n = clanCastles(s, C.id).length;
  if (n < D.CASTLES || C.id === s.player || C.id === R.IKKI_CLAN) return;
  const p = Math.min(D.P_MAX, D.P + (n - D.CASTLES) * D.P_PER) * (designated ? D.DESIGNATED : 1);
  const govs = s.castles.filter((c) => c.owner === C.id && c.governor).map((c) => s.generals[c.governor!])
    .filter((g, i, a) => usable(s, g, C.id) && a.indexOf(g) === i && !g.kin && g.id !== pick.id && g.status !== 'young' && onOf(g) < D.ON)
    .sort((a, b) => onOf(a) - onOf(b));
  let done = 0;
  for (const g of govs) {
    if (done >= D.MAX || clanCastles(s, C.id).length <= 2) break;
    if (rand(s) >= p) continue;
    const castles = s.castles.filter((c) => c.owner === C.id && c.governor === g.id).map((c) => c.i);
    if (!castles.length) continue;
    const armies = clanArmies(s, C.id).filter((a) => a.main === g.id);
    addLog(s, `${C.name}家の${g.name}が、${pick.name}の家督を機に離れ、独り立ちした。`, 'death', true);
    splitClan(s, g, C.id, castles, armies, '主家の代替わりで離れた');
    done++;
  }
}
