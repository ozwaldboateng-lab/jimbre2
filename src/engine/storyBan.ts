// 物語の中の槍働きの盤（第15段）: 第二部の姉川。maeda.ts からは読まない（読み込みの輪を作らないため。画面と試験がここを読む）
import type { Beat } from '../data/story_toshiie';
import { addMerit } from './ranks';
import { autoAll, newBan, type Ban, type BKind } from './ban';
import { lv, hpMax, hpOf } from './skill';
import { retainersOf } from './kashin';
import { storyNotes } from './maeda';
import type { GameState } from './types';

// ───────── 第二部の盤（第15段）: 姉川。前田の列の脇へ回った浅井の一団を、利家と奥村・村井・荒子衆で押し返す ─────────
// 盤の働きは姉川の点（sv.anegawa）に足す（勝つか名のある侍大将を討てば+1。問いの点を盤が上回らないよう一つまで）。手柄は功績に
export const STORY_BAN = { PT_WIN: 1, PT_SHO: 1, PT_MAX: 1, MERIT_PER: 2 };
export const STORY_BAN_TITLE: Record<string, string> = { anegawa: '姉川 ― 前田の列' };
export function storyBan(s: GameState, k: string): Ban | null {
  if (k !== 'anegawa') return null;
  const H = s.hero!, me = s.generals[H.id], mob = (kind: BKind) => ({ kind, who: null });
  const ks = retainersOf(s).filter((g) => ['okumura', 'murai'].includes(g.id) || g.status === 'kashin').slice(0, 2);
  return newBan({
    me: [{ kind: 'kiba', who: { name: me.name, bra: me.bra, int: me.int, lea: me.lea, gid: me.id, hero: true, yari: lv(s, 'yari'), hpRate: Math.max(0.4, hpOf(s) / hpMax(s)) } },
      ...ks.map((g) => ({ kind: 'ashi' as BKind, who: { name: g.name, bra: g.bra, int: g.int, lea: g.lea, gid: g.id } })), mob('ashi'), mob('teppo')],
    foe: [mob('ashi'), mob('ashi'), mob('yumi'), { kind: 'kiba', who: { name: '浅井の侍大将', bra: 80, int: 58, lea: 70, sho: true } }], mid: [mob('ashi'), mob('ashi')], late: [mob('ashi'), mob('ashi')], // 名のある侍大将は最初の列に（先に払い切ると中盤の前に終わるため）
    end: 'oiuchi', seed: Math.floor(Math.random() * 1e9),
  });
}
export function storyBanEnd(s: GameState, k: string, b: Ban | null): Beat[] {
  if (k !== 'anegawa') return [];
  if (b && !b.over) autoAll(b);
  const H = s.hero!, sv = (H.sv ??= {});
  const sho = !!b && (b.log.some((x) => x.includes('討ち取') && x.includes('浅井の侍大将')) || (b.duelWon ?? []).length > 0);
  const pt = !b ? 0 : Math.min(STORY_BAN.PT_MAX, (b.over === 'win' ? STORY_BAN.PT_WIN : 0) + (sho ? STORY_BAN.PT_SHO : 0));
  sv.anegawa = (sv.anegawa ?? 0) + pt;
  if (b?.tegara) addMerit(s, H.id, Math.min(20, b.tegara * STORY_BAN.MERIT_PER));
  if (b) storyNotes.push(`（姉川の槍働き: ${b.over === 'win' ? '脇の一団を押し返した' : '押し返しきれなかった'}${sho ? '・浅井の侍大将を討った' : ''}。手柄${b.tegara}）`);
  return sho ? [{ bg: 'anegawa', text: '脇へ回った一団の頭が、田の中に倒れた。前田の列の横腹は、もう空いていない。' }]
    : b?.over === 'win' ? [{ bg: 'anegawa', text: '脇の一団は退いた。追わなかった。列へ戻るのが先だった。' }]
      : [{ bg: 'anegawa', text: '脇の圧は消えなかった。奥村が、黙って列の横に立ち続けた。' }];
}
