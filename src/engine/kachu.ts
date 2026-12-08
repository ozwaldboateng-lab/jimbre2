// 家中を一つの名簿に（SPEC_v3 5.2・PLAN_v3 第4段）
// 自分の言うことを聞く者を、一つの名簿の見え方にする。一人ひとりに印は二つだけ:
// - 由来: 抱えた（自分が召し抱えた家臣・浪人の間の配下。扶持は自分から）／付けられた（主家が付けた寄子・与力、国の国衆。扶持は主家から）
// - 立場: 城主・奉行・部隊の将・役目・待機
// いまの呼び名（家臣・配下・一門・寄子・与力・国衆）は、この名簿の見え方の違いとして残す。腹心は親しさが「友」以上の者の呼び名で、別の枠にしない。
// 置き場（H.retainers・H.followers・H.yoriko・g.yoriki）は残し、ここから引く（第3段の役目と同じ流儀）。
// 心服: 付けられた者は、自分との親しさと主家への恩で決まる（shinpuku.ts）。国衆は国の治め方への満足（kuni.ts の kshin）。抱えた者は親しさだけ。
// 妬み: 城や恩賞を一人に与えると、同じ由来の者の親しさが少し下がる（気性で違い、妬まない者もいる）。茶会で戻せる。主君（大名の画面）にも同じ決まり（恩が下がる）。
import { addIki, hasNa } from './ikikata';
import { isGov, govCastle } from './joshu';
import { kunishuOf, kshinOf } from './kuni';
import { SHIN, shinOf } from './shinpuku';
import { rand } from './state';
import { yorikoOf } from './yorioya';
import { traitOf } from './traits';
import type { GameState, General } from './types';

export type Origin = 'kakae' | 'tsuke';
export type Yobina = '家臣' | '一門' | '配下' | '寄子' | '与力' | '国衆';
export type KachuRow = { g: General; origin: Origin; yobi: Yobina; tachiba: string; rel: number; shin: number; fukushin: boolean };
export const ORIGIN_NAME: Record<Origin, string> = { kakae: '抱えた', tsuke: '付けられた' };
export const KACHU = {
  FRIEND: 70, // 腹心と呼ぶ親しさ（hero.ts の HERO.FRIEND と同じ「友」）
  NETAMI: 3, // 妬みの基（城・大きな恩賞。小さな恩賞はその半分）
  NETAMI_CAP: 12, // 一人に積もる妬みの上限（茶会で戻る分）
};
type HX = { id: string; rel: Record<string, number>; retainers?: string[]; followers?: string[]; kids?: { gid?: string }[]; netami?: Record<string, number>; netamiAt?: Record<string, number>; orders?: Record<string, unknown>; taba?: { items: { who?: string; ok?: boolean }[] } };
const X = (s: GameState) => s.hero as unknown as HX | undefined;
const alive = (g: General | undefined): g is General => !!g && g.status !== 'dead';

// 立場（一つ）: 城主・奉行・部隊の将・部隊・役目・待機
export function tachibaOf(s: GameState, g: General): string {
  if (isGov(s, g)) return `${govCastle(s, g.id)?.name ?? ''}の城主`;
  if (g.bugyo || g.status === 'bugyo') return '奉行';
  if ((g.status === 'army' || g.status === 'camp') && g.army !== null && s.armies[g.army]?.main === g.id) return '部隊の将';
  if (g.status === 'army' || g.status === 'camp') return '部隊';
  if (g.status === 'captive') return '捕らわれ';
  const H = X(s);
  if (H?.orders?.[g.id] || (H?.taba?.items ?? []).some((x) => x.who === g.id && x.ok === undefined)) return '役目';
  return '待機';
}

// 家中の名簿: 抱えた者（家臣・一門・配下）→ 付けられた者（寄子・与力・国衆）
export function kachuOf(s: GameState): KachuRow[] {
  const H = X(s); if (!H) return [];
  const me = s.generals[H.id], kids = new Set((H.kids ?? []).map((k) => k.gid).filter(Boolean) as string[]);
  const seen = new Set<string>([H.id]), out: KachuRow[] = [];
  const add = (g: General | undefined, origin: Origin, yobi: Yobina) => {
    if (!alive(g) || seen.has(g.id)) return; seen.add(g.id);
    const rel = H.rel[g.id] ?? 0;
    const shin = origin === 'kakae' ? Math.max(0, Math.min(100, rel)) : yobi === '国衆' ? Math.round(kshinOf(g)) : shinOf(s, g);
    out.push({ g, origin, yobi, tachiba: tachibaOf(s, g), rel, shin, fukushin: rel >= KACHU.FRIEND });
  };
  for (const id of H.retainers ?? []) add(s.generals[id], 'kakae', kids.has(id) ? '一門' : '家臣');
  for (const id of H.followers ?? []) add(s.generals[id], 'kakae', '配下');
  for (const g of yorikoOf(s)) add(g, 'tsuke', '寄子');
  const ks = me?.clan ? kunishuOf(s) : [];
  for (const g of ks) add(g, 'tsuke', '国衆');
  if (me?.clan) for (const g of Object.values(s.generals)) if (g.yoriki === H.id && g.clan === me.clan && !g.liege && !['ronin', 'young'].includes(g.status)) add(g, 'tsuke', '与力');
  return out;
}
export const originOf = (s: GameState, g: General | undefined): Origin | null => (g ? kachuOf(s).find((r) => r.g.id === g.id)?.origin ?? null : null);
export const isTsuke = (s: GameState, g: General | undefined) => originOf(s, g) === 'tsuke';

// 付けられた者は、心服が60を割ると小役を渋ることがある（心服60で0%、30で35%。shinpuku.ts の決まりを寄子・国衆にも）。渋れば、その心服の値を返す
export function shibuRoll(s: GameState, g: General): number | null {
  const r = kachuOf(s).find((x) => x.g.id === g.id);
  if (!r || r.origin !== 'tsuke' || r.shin >= SHIN.HIGH) return null;
  return rand(s) < SHIN.SHIBU_P * Math.min(1, (SHIN.HIGH - r.shin) / (SHIN.HIGH - SHIN.LOW)) ? r.shin : null;
}
export const yobinaOf = (s: GameState, g: General | undefined): string => (g ? kachuOf(s).find((r) => r.g.id === g.id)?.yobi ?? '家中' : '');

// ───────── 妬み ─────────
// 気性: 妬まない者もいる（茶人・僧、また名ごとに四人に一人）。武が魅力に勝るほど妬みやすい（0〜1.5倍）
const hash = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
export function netamiF(g: General): number {
  const t = traitOf(g);
  if (t === 'chajin' || t === 'so' || hash(g.id) % 4 === 0) return 0;
  return Math.max(0.5, Math.min(1.5, 1 + (g.bra - g.cha) / 100));
}
export const netamiName = (g: General) => (netamiF(g) === 0 ? '妬まない' : netamiF(g) >= 1.2 ? '妬みやすい' : '');
// 自分が一人に城・恩賞を与えた時: 同じ由来の家中の者の親しさが下がる。下がった分は覚えておき、茶会で戻る。返すのは妬んだ者の名
// key: 同じ月に同じ座を何度も替えても、妬みは一度だけ（城主の付け替えなど）
export function netami(s: GameState, to: General, big = true, key?: string): string[] {
  const H = X(s); if (!H) return [];
  if (key) { const at = (H.netamiAt ??= {}); if (at[key] === s.turn) return []; at[key] = s.turn; }
  const rows = kachuOf(s), me = rows.find((r) => r.g.id === to.id); if (!me) return [];
  const base = big ? KACHU.NETAMI : KACHU.NETAMI / 2, out: string[] = [];
  const nt = (H.netami ??= {});
  for (const r of rows) {
    if (r.g.id === to.id || r.origin !== me.origin || r.g.status === 'captive') continue;
    const d = Math.round(base * netamiF(r.g)); if (d <= 0) continue;
    const room = KACHU.NETAMI_CAP - (nt[r.g.id] ?? 0); if (room <= 0) continue;
    const dd = Math.min(d, room);
    H.rel[r.g.id] = Math.max(0, (H.rel[r.g.id] ?? 0) - dd); nt[r.g.id] = (nt[r.g.id] ?? 0) + dd; out.push(r.g.name);
  }
  return out;
}
export const netamiText = (names: string[]) => (names.length ? `${names.slice(0, 3).join('・')}${names.length > 3 ? `ほか${names.length - 3}人` : ''}が面白くない顔をした（親しさが下がった。茶会で戻せる）。` : '');
// 茶会: 招いた者の妬みを戻す
export function teaRestore(s: GameState, guests: string[]): number {
  const H = X(s); if (!H) return 0; addIki(s, 'suki'); if (!H.netami) return 0; // 茶会は数寄者の数え
  if (hasNa(s, 'suki')) guests = Object.keys(H.netami); // 数寄者は、招かなかった者の妬みも一度に戻る
  let n = 0;
  for (const id of guests) { const v = H.netami[id]; if (!v) continue; H.rel[id] = Math.min(100, (H.rel[id] ?? 0) + v); delete H.netami[id]; n++; }
  return n;
}
// 主君（大名の画面で、自分の家の当主として）が一人に城・恩賞を与えた時: 同じ身分の家中の者の恩が下がる（同じ気性の決まり）
type GN = General & { netamiOn?: number };
export function netamiLord(s: GameState, to: General, big = true): string[] {
  const clan = to.clan; if (!clan) return [];
  const L = s.clans[clan]?.leader, base = big ? KACHU.NETAMI : KACHU.NETAMI / 2, out: string[] = [];
  for (const g of Object.values(s.generals) as GN[]) {
    if (g.id === to.id || g.id === L || g.clan !== clan || g.rank !== to.rank || g.liege || ['dead', 'captive', 'young', 'ronin'].includes(g.status) || /^jb_/.test(g.id) || s.hero?.id === g.id) continue;
    const d = Math.round(base * netamiF(g)); if (d <= 0) continue;
    const room = KACHU.NETAMI_CAP - (g.netamiOn ?? 0); if (room <= 0) continue;
    const dd = Math.min(d, room);
    g.on = Math.max(0, (g.on ?? 50) - dd); g.netamiOn = (g.netamiOn ?? 0) + dd; out.push(g.name);
  }
  return out;
}
export function teaRestoreLord(gs: General[]): number {
  let n = 0;
  for (const g of gs as GN[]) { if (!g.netamiOn) continue; g.on = Math.min(100, (g.on ?? 50) + g.netamiOn); g.netamiOn = 0; n++; }
  return n;
}

// ───────── 古いセーブ: 預けをなくす ─────────
// 預けていた者は、主家の直参のまま（親しさは残る）。推挙した者の記録（suishin）に移し、城持ちなら与力に付く（joshu.ts の syncYoriki）
export function migrateKachu(s: GameState) {
  const H = s.hero as unknown as { azuke?: string[]; suishin?: string[] } | undefined;
  if (!H?.azuke) return;
  for (const id of H.azuke) if (s.generals[id] && !(H.suishin ??= []).includes(id)) H.suishin.push(id);
  delete H.azuke;
}
