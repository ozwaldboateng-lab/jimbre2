// 武将で遊ぶ: 主人公の家臣団（物語の外）。足軽大将から召し抱えられ、身分と節目で上限が増える。
// 家臣は主家に属したまま、主人公の家臣（status 'kashin'・liege＝主人公）として、大名のAIには使わせない。
// 使い道: 代わりに働かせる（使い番・物見・普請）・合戦（手勢を率いて働きを上げる）・家中の進言の担い手
import type { Act } from './hero';
import { pushKumi } from './kumiev';
import { hexDist } from './map';
import { addLog, clamp100, rand } from './kashin_util';
import { isBanshu, isGov, setGov } from './joshu';
import type { GameState, General } from './types';
import { retainerBonus } from './meibutsu';
import { kinRetainers } from './family';
import { canPoach, needRel, poachBlock, poachChance, poachRoll, prestigeBonus } from './hitode';
export { canPoach, needRel, poachChance };

export const KASHIN = {
  FUCHI: 30, // 家臣一人の月の扶持（貫）
  SHITAKU: 100, // 召し抱える時の支度金
  REL: 50, // 召し抱えられる親しさ
  BUGYO_EMBER: 1, // 奉行の毎月の治め: 主人公のいない自分の城の残り火を下げる（一番統率の高い奉行で、統率60で1倍）
  PROXY: ['tsukaiban', 'monomi', 'fushin'] as string[], // 家臣に任せられる主命
};
// 抱えられる人数: 足軽組頭0・足軽大将1・侍大将3・城持ち5・国持ち8
export function capOf(s: GameState): number {
  const H = s.hero!, me = s.generals[H.id], st = H.career?.steps ?? [];
  const b = retainerBonus(s) + kinRetainers(s); // 家の格の上乗せと、一門（元服した子）の分は枠の外
  if (st.includes('kuni')) return 8 + b;
  if (st.includes('shiro')) return 5 + b;
  return ([8, 3, 1, 0][me.rank] ?? 0) + (me.rank <= 2 ? b : 0);
}
export const retainersOf = (s: GameState): General[] => (s.hero?.retainers ?? []).map((id) => s.generals[id]).filter((g) => g && g.status !== 'dead');
export const freeRetainers = (s: GameState) => retainersOf(s).filter((g) => s.hero!.quest?.proxy !== g.id);
const domain = (s: GameState) => { const H = s.hero!; const hm = (H.career?.steps ?? []).includes('homen') ? (s.fronts ?? []).find((f) => f.leader === H.id && !f.vacant)?.castles ?? [] : []; return [...new Set([...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? []), ...hm])]; }; // 府中・預かった城・方面の城
// 自分の城の城主（府中は自分）: 府中のほかの城。城主に置けるのは自分の与力（推挙した腹心・大名が付けた与力）
export const govCastles = (s: GameState) => domain(s).filter((i) => i !== s.hero!.fuchu && s.castles[i]?.owner === s.generals[s.hero!.id]?.clan);
export function govCands(s: GameState, ci: number): General[] {
  const H = s.hero!, me = s.generals[H.id];
  return Object.values(s.generals).filter((g) => g.clan === me.clan && g.id !== me.id && g.yoriki === me.id && !g.liege && !isBanshu(g) && ['free', 'governor', 'army', 'camp', 'bugyo', 'tsukai'].includes(g.status) && (!isGov(s, g) || s.castles[ci].governor === g.id)).sort((a, b) => b.cha + b.lea - a.cha - a.lea);
}
// 城主を押すたびに: 今の城主の次の与力へ（城の掛け持ちはしない。城主のいない城は作らないので、外すことはない）
export function cycleGov(s: GameState, ci: number): General | null {
  const cs = govCands(s, ci), c = s.castles[ci];
  if (!cs.length) return null;
  const i = cs.findIndex((g) => g.id === c.governor);
  const nx = cs[(i + 1) % cs.length];
  if (nx.id !== c.governor) setGov(s, c, nx);
  return nx;
}
const home = (s: GameState) => { const d = domain(s); return d.length ? d[0] : s.hero!.town; };
export const canRecruit = (s: GameState, g: General) => { const H = s.hero!, me = s.generals[H.id]; return !!me.clan && g.status === 'ronin' && g.loc === H.town && !H.followers?.includes(g.id); };

// 浪人を家臣に召し抱える（親しさ50・支度金・扶持）
export function recruit(s: GameState, gid: string): Act {
  const H = s.hero!, me = s.generals[H.id], g = s.generals[gid];
  if (!g || !canRecruit(s, g)) return { ok: false, text: 'その人は召し抱えられない' };
  if (retainersOf(s).length >= capOf(s)) return { ok: false, text: capOf(s) ? `家臣はいま${capOf(s)}人まで（出世すれば増やせる）` : '足軽大将になるまで家臣は持てない' };
  const rel = H.rel[gid] ?? 0;
  const need = needRel(s); // 浪人の身は50。仕えていれば主家の威信で下がる
  if (rel < need) return { ok: false, text: `まだ親しくない（親しさ${rel}／${need}）` };
  if (H.gold < KASHIN.SHITAKU) return { ok: false, text: `支度金${KASHIN.SHITAKU}貫が要る` };
  H.jun++;
  const p = 0.35 + (H.fame ?? 0) / 150 + me.cha / 300 + prestigeBonus(s) + (rel - need) / 150;
  if (rand(s) < Math.min(0.9, p)) {
    H.gold -= KASHIN.SHITAKU;
    take(s, g); pushKumi(s, { k: 'oath', id: g.id }); // 主従の盃の場面
    return { ok: true, who: gid, line: 'よかろう。おぬしの家で、もう一度槍を振ろう。', text: `${g.name}を家臣に召し抱えた（家臣${retainersOf(s).length}／${capOf(s)}人。扶持は月${KASHIN.FUCHI}貫）。` };
  }
  H.rel[gid] = clamp100(rel - 5);
  return { ok: true, who: gid, line: '……今はまだ、宮仕えの気にはなれぬ。', text: `${g.name}は召し抱えに応じなかった。名を上げれば、聞いてくれるかもしれない。` };
}
// 他家の武将を引き抜く（足軽大将以下・主家への恩が薄い者。親しさは召し抱えより10高く、支度金200貫）
export function poach(s: GameState, gid: string): Act {
  const g = s.generals[gid];
  if (!g || !canPoach(s, g)) return { ok: false, text: 'その人は引き抜けない' };
  const why = poachBlock(s, g, capOf(s), retainersOf(s).length);
  if (why) return { ok: false, text: why };
  const from = g.clan!, p = Math.round(poachChance(s, g) * 100);
  if (poachRoll(s, g)) { take(s, g); pushKumi(s, { k: 'oath', id: g.id }); addLog(s, `${g.name}が主家を離れ、${s.generals[s.hero!.id].name}の家臣になった。`, 'info', true); return { ok: true, who: gid, line: '……今の主家に、もう未練はござらぬ。おぬしに賭けよう。', text: `${g.name}を引き抜いて家臣にした（見込み${p}%）。元の主家との仲は少し冷えた。` }; }
  return { ok: true, who: gid, line: '……ありがたい話だが、今の主家を裏切るわけにはいかぬ。', text: `${g.name}は誘いを断った（見込み${p}%）。親しさ−8。${from ? '' : ''}` };
}
// 家臣にする（召し抱え・与力・仕官に連れて来た配下）
export function take(s: GameState, g: General) {
  const H = s.hero!, me = s.generals[H.id];
  g.clan = me.clan; g.status = 'kashin'; g.liege = me.id; g.army = null; g.loc = home(s);
  for (const c of s.castles) if (c.governor === g.id) c.governor = null;
  if (!(H.retainers ??= []).includes(g.id)) H.retainers.push(g.id);
}
// 家臣を手放す（浪人に戻る）
export function release(s: GameState, gid: string, why = '') {
  const H = s.hero!, g = s.generals[gid];
  H.retainers = (H.retainers ?? []).filter((x) => x !== gid);
  if (g && g.status !== 'dead') { g.clan = null; g.status = 'ronin'; g.liege = undefined; }
  if (why) addLog(s, `${g?.name ?? ''}が${why}`, 'info', true);
}
// 与力: 城を預かった時、主君が家中の若い者を一人預けてくれる
export function yoriki(s: GameState): General | null {
  const H = s.hero!, me = s.generals[H.id];
  if (retainersOf(s).length >= capOf(s)) return null;
  const cand = Object.values(s.generals).filter((g) => g.clan === me.clan && g.status === 'free' && g.rank >= 2 && g.id !== me.id && !g.kin && !(s.clans[me.clan!].leader === g.id)).sort((a, b) => (b.bra + b.lea) - (a.bra + a.lea));
  const g = cand[0];
  if (!g) return null;
  take(s, g);
  return g;
}
// 家臣を遣わして下の主命を果たさせる（翌月に首尾が出る）
export const canProxy = (s: GameState) => { const q = s.hero?.quest; return !!q && !q.proxy && q.done < q.need && KASHIN.PROXY.includes(q.kind) && freeRetainers(s).length > 0; };
export function proxy(s: GameState): Act {
  const H = s.hero!, q = H.quest!;
  if (!canProxy(s)) return { ok: false, text: '任せられる主命か家臣がいない' };
  const g = freeRetainers(s).sort((a, b) => (b.int + b.lea) - (a.int + a.lea))[0];
  q.proxy = g.id; q.proxyAt = s.turn; H.jun++;
  return { ok: true, who: g.id, line: 'お任せあれ。', text: `${g.name}を${s.castles[q.castle].name}へ遣わした。来月には首尾が分かる。` };
}

// 毎月: 扶持・遣わした家臣の首尾・家臣の居場所（奉行の治めは bugyoMonth）
export function kashinMonth(s: GameState): string[] {
  const H = s.hero;
  if (!H) return [];
  const me = s.generals[H.id], out: string[] = [];
  const rs = retainersOf(s);
  H.retainers = rs.map((g) => g.id);
  if (!rs.length) return out;
  // 主家が替わった・浪人になった: 家臣はついて来る
  for (const g of rs) if (g.clan !== me.clan) { if (me.clan) { g.clan = me.clan; g.status = 'kashin'; } }
  for (const g of rs) if (g.clan === me.clan && me.clan && g.status === 'free') { g.status = 'kashin'; g.liege = me.id; } // 方面の軍勢を解かれて戻った家臣
  // 扶持
  const cost = rs.length * KASHIN.FUCHI;
  if (H.gold >= cost) H.gold -= cost;
  else { H.gold = 0; const g = rs[rs.length - 1]; if (rand(s) < 0.5) { release(s, g.id, '扶持が払われず、暇を取った。'); pushKumi(s, { k: 'leave', id: g.id, unpaid: true }); out.push(`扶持が払えず、家臣の${g.name}が去った。`); } }
  // 遣わした家臣の首尾
  const q = H.quest;
  if (q?.proxy && q.proxyAt !== undefined && s.turn > q.proxyAt && q.done < q.need) {
    const g = s.generals[q.proxy];
    const p = 0.6 + ((g?.int ?? 50) + (g?.lea ?? 50)) / 500;
    if (g && rand(s) < p) { q.done = q.need; q.ok = true; q.note = `家臣の${g.name}が果たした。`; out.push(`遣わした${g.name}が主命（${q.kind === 'tsukaiban' ? '使い番' : q.kind === 'monomi' ? '物見' : '普請'}）を果たして戻った。登城して報告せよ。`); }
    else { q.proxy = undefined; out.push(`遣わした${g?.name ?? '家臣'}は首尾よくいかなかった。自分で行くか、また遣わすか。`); }
    if (g) g.loc = home(s);
  }
  // 家臣は、主人公の城（なければ主人公の町）に
  for (const g of rs) if (q?.proxy !== g.id) g.loc = home(s);
  return out;
}
// 合戦: 陣に加わる時、家臣の統率で軍勢の士気が上がる（家臣一人ごと、統率に応じて最大+0.05、合わせて+0.15まで）
export function battleBoost(s: GameState): number {
  return Math.min(0.15, retainersOf(s).reduce((t, g) => t + Math.min(0.05, g.lea / 1600), 0));
}
// 浪人になる時: 家臣は配下（仲間）になってついて来る
export function retainersToFollowers(s: GameState) {
  const H = s.hero!, me = s.generals[H.id];
  for (const g of azukeOf(s)) if (g.clan === me.clan && g.status === 'free') { g.clan = null; g.status = 'ronin'; g.liege = undefined; (H.followers ??= []).includes(g.id) || H.followers!.push(g.id); } // 預けていた者も、縁を頼ってついて来る
  H.azuke = [];
  for (const g of retainersOf(s)) { g.clan = null; g.status = 'ronin'; g.liege = undefined; (H.followers ??= []).includes(g.id) || H.followers!.push(g.id); }
  H.retainers = [];
}
// 預け: 家臣の枠を超えた配下を、主家の直臣として預けておく（主人公との縁は残り、枠が空けば呼び戻せる）
export const azukeOf = (s: GameState) => (s.hero?.azuke ?? []).map((id) => s.generals[id]).filter((g) => g && g.status !== 'dead');
export function recallBlock(s: GameState, g: General): string | null {
  const H = s.hero!, me = s.generals[H.id];
  if (!(H.azuke ?? []).includes(g.id)) return '預けた者ではない';
  if (g.clan !== me.clan) return '家中にいない';
  if (retainersOf(s).length >= capOf(s)) return `家臣の枠がいっぱい（${capOf(s)}人まで）`;
  if (g.status !== 'free') return 'いま役目に就いている（城主・部隊・奉行を解かれてから）';
  return null;
}
export function recall(s: GameState, gid: string): Act {
  const g = s.generals[gid], H = s.hero!;
  const why = g ? recallBlock(s, g) : 'その者はいない';
  if (why) return { ok: false, text: why };
  H.azuke = (H.azuke ?? []).filter((x) => x !== gid);
  const at = g.loc;
  take(s, g);
  if (H.mode === 'ryoshu') { g.status = 'free'; g.liege = H.id; g.loc = at; } // 領主なら領の陪臣として
  return { ok: true, who: gid, line: 'お呼びを待っておりました。', text: `預けていた${g.name}を呼び戻し、家臣にした（家臣${retainersOf(s).length}／${capOf(s)}人）。` };
}
// 仕官する時: 配下は家臣になる（上限まで。あふれた者は「預け」として主家の武将に）
export function followersToRetainers(s: GameState): string[] {
  const H = s.hero!, out: string[] = [];
  for (const id of [...(H.followers ?? [])]) { const g = s.generals[id]; if (!g || g.status === 'dead') continue; if (retainersOf(s).length < capOf(s)) { take(s, g); out.push(g.name); } }
  return out;
}
export const nearRetainer = (s: GameState, ci: number) => retainersOf(s).filter((g) => hexDist(s.castles[g.loc].hex, s.castles[ci].hex) <= 0);

// 毎月: 自分の奉行の治め（主人公がその城下にいない自分の城の残り火を下げる。城代の効き目を移した）
export function bugyoMonth(s: GameState) {
  const H = s.hero; if (!H) return;
  const me = s.generals[H.id]; if (!me?.clan) return;
  const bs = Object.values(s.generals).filter((g) => g.bugyo === '@' + H.id && g.clan === me.clan && g.status !== 'dead');
  if (!bs.length) return;
  const f = Math.max(...bs.map((g) => g.lea)) / 60;
  for (const i of domain(s)) { const c = s.castles[i]; if (c?.owner !== me.clan || H.town === c.i) continue; c.ember = Math.max(0, (c.ember ?? 0) - KASHIN.BUGYO_EMBER * f); }
}
// 古いセーブ: 城代の記録を城主の欄へ。城代が家臣（陪臣）なら、推挙した腹心と同じく直参の与力に引き上げて城主に置く
export function migrateDaikan(s: GameState) {
  const H = s.hero as (NonNullable<GameState['hero']> & { daikan?: Record<number, string> }) | undefined;
  if (!H?.daikan) return;
  const me = s.generals[H.id];
  for (const [k, gid] of Object.entries(H.daikan)) {
    const c = s.castles[+k], g = s.generals[gid];
    if (!c || !g || !me?.clan || c.owner !== me.clan || g.status === 'dead' || g.clan !== me.clan || c.i === H.fuchu) continue;
    if ((H.retainers ?? []).includes(gid)) { H.retainers = H.retainers!.filter((x) => x !== gid); (H.azuke ??= []).includes(gid) || H.azuke.push(gid); g.liege = undefined; g.status = 'free'; }
    if (g.liege) continue;
    g.yoriki = me.id; setGov(s, c, g);
  }
  delete H.daikan;
}
