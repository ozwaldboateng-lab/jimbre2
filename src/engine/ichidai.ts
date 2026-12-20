// 主人公の一代記（第25段）: 武将で遊ぶ時、落日・天下統一の年代記に出す主人公の節目。
// 出来事の場所ごとに書き足すのでなく、月ごとに主人公の身の上（家・肩書き・身分・主君・当主か・生死）の変わり目を拾う。
// 当主（大名）でいる間は、家の年代記（chron）もここへ写す（state.ts chron）。討ち取った名のある将は首帳から足す
import * as R from './rules';
import type { GameState } from './types';

export type IchidaiRec = { turn: number; text: string };
type Snap = { clan: string | null; clanName: string; title: string; rank: number; lord: string | null; lead: boolean; dead: boolean };
type HX = { id: string; title?: string; over?: string; ichidai?: IchidaiRec[]; ichidaiSnap?: Snap; kubicho?: { name: string; turn: number; grade: string }[] };
const hx = (s: GameState) => s.hero as unknown as HX | undefined;

export function ichidaiPush(s: GameState, text: string, turn = s.turn) {
  const H = hx(s); if (!H) return;
  const L = (H.ichidai ??= []);
  if (L.some((x) => x.turn === turn && x.text === text)) return;
  L.push({ turn, text });
  if (L.length > 200) L.splice(1, L.length - 200);
}

function snapOf(s: GameState, H: HX): Snap {
  const me = s.generals[H.id];
  const C = me?.clan ? s.clans[me.clan] : null;
  return { clan: me?.clan ?? null, clanName: C?.name ?? '', title: H.title ?? '', rank: me?.rank ?? 9, lord: C?.leader && C.leader !== H.id ? C.leader : null, lead: !!C && C.leader === H.id, dead: me?.status === 'dead' };
}

// 身の上の変わり目を拾う（何度呼んでもよい）
export function ichidaiTick(s: GameState) {
  const H = hx(s); if (!H) return;
  const me = s.generals[H.id]; if (!me) return;
  const now = snapOf(s, H), was = H.ichidaiSnap;
  H.ichidaiSnap = now;
  const nm = (id: string | null) => (id ? s.generals[id]?.name ?? '' : '');
  if (!was) { // 始まり
    ichidaiPush(s, now.clan ? (now.lead ? `${me.name}、${now.clanName}家の当主として起つ` : `${me.name}、${now.clanName}家に仕える${R.RANK_NAME[now.rank] ?? ''}${now.lord ? `（主君${nm(now.lord)}）` : ''}`) : `${me.name}、浪人として世に出る`);
    if (now.title && now.clan && !now.lead) ichidaiPush(s, `${now.title}`);
    return;
  }
  if (now.dead && !was.dead) { ichidaiPush(s, `${me.name}、世を去る`); return; }
  if (was.clan && now.clan !== was.clan) {
    if (!s.clans[was.clan]?.alive) ichidaiPush(s, `主家の${was.clanName}家が滅ぶ`);
    if (!now.clan) ichidaiPush(s, '浪人となる');
  }
  if (now.clan && now.clan !== was.clan) {
    if (now.lead) ichidaiPush(s, `${now.clanName}家の当主として起つ`);
    else ichidaiPush(s, `${now.clanName}家に${was.clan ? '移る' : '仕官する'}${now.lord ? `（主君${nm(now.lord)}）` : ''}`);
    return;
  }
  if (!now.clan) return;
  if (now.lead && !was.lead) ichidaiPush(s, `${now.clanName}家の家督を継ぐ`);
  else if (!now.lead && now.lord !== was.lord && now.lord) {
    const old = was.lord ? s.generals[was.lord] : null;
    ichidaiPush(s, old && old.status === 'dead' ? `主君${old.name}が世を去り、${nm(now.lord)}が家督を継ぐ` : `主君が${nm(now.lord)}に代わる`);
  }
  if (now.rank < was.rank) ichidaiPush(s, `${R.RANK_NAME[now.rank] ?? ''}に取り立てられる`);
  if (now.title && now.title !== was.title && now.title !== '浪人') ichidaiPush(s, `${now.title}となる`);
}

// 年代記に出す並び: 一代記と首帳を、月の順に
export function ichidaiOf(s: GameState): IchidaiRec[] {
  const H = hx(s); if (!H) return [];
  ichidaiTick(s);
  const kubi = (H.kubicho ?? []).filter((k) => k.grade !== 'ashigaru').map((k) => ({ turn: k.turn, text: `${k.name}を討ち取る` }));
  return [...(H.ichidai ?? []), ...kubi].map((x, i) => ({ ...x, i })).sort((a, b) => a.turn - b.turn || a.i - b.i).map(({ turn, text }) => ({ turn, text }));
}
