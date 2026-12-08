// 首（名のある敵将を討ち取る）: 盤で実在の敵将を倒すか一騎討ちで勝つと、相手の格に応じた見込みで討ち死にさせる（外れれば深手）。
// 報いは首の格で大きく変える（大将首・宿老の首・侍大将の首・足軽大将から下の首）。討ち取った名は首帳に残す。
// 討たれた将の一門は主人公を仇として恨む。当主を討てばその家は家督相続（ops.ts の killGeneral が行う）
import { killGeneral } from './ops';
import { addLog, clanName, rand } from './state';
import type { GameState, General } from './types';

export type KubiGrade = 'taisho' | 'shukuro' | 'samurai' | 'ashigaru';
export const KUBI_NAME: Record<KubiGrade, string> = { taisho: '大将首', shukuro: '宿老の首', samurai: '侍大将の首', ashigaru: '首' };
// 討ち死にの見込み: 盤で倒した時・一騎討ちで勝った時（格が上ほど旗本に守られ、落ち延びやすい）
export const KUBI_KILL: Record<KubiGrade, { ban: number; duel: number }> = { taisho: { ban: 0.4, duel: 0.6 }, shukuro: { ban: 0.5, duel: 0.7 }, samurai: { ban: 0.6, duel: 0.8 }, ashigaru: { ban: 0.7, duel: 0.9 } };
// 報い: 首級（討ち死に）と手負わせ（深手）
export const KUBI_REWARD: Record<KubiGrade, { merit: number; fame: number; favor: number; hurtMerit: number; hurtFame: number }> = {
  taisho: { merit: 100, fame: 15, favor: 15, hurtMerit: 30, hurtFame: 5 },
  shukuro: { merit: 50, fame: 8, favor: 8, hurtMerit: 15, hurtFame: 3 },
  samurai: { merit: 25, fame: 4, favor: 3, hurtMerit: 8, hurtFame: 1 },
  ashigaru: { merit: 12, fame: 2, favor: 0, hurtMerit: 4, hurtFame: 0 },
};
export const KUBI = { HURT_SICK: 2, GRUDGE: 30 }; // 手負わせの病の月数・討たれた将の一門の恨み（親しさ−30）
export type KubiRec = { id: string; name: string; turn: number; grade: KubiGrade; clan?: string };
type KX = { kubicho?: KubiRec[]; rel: Record<string, number>; favor: number; fame?: number; id: string };
const X = (s: GameState) => s.hero as unknown as KX;

export function gradeOf(s: GameState, g: General): KubiGrade {
  if (Object.values(s.clans).some((c) => c.leader === g.id)) return 'taisho';
  if (g.kin || g.rank <= 0) return 'shukuro';
  if (g.rank === 1) return 'samurai';
  return 'ashigaru';
}
export const kubichoOf = (s: GameState): KubiRec[] => X(s)?.kubicho ?? [];

// 名のある敵将を倒した（盤）・一騎討ちで勝った: 討ち死にか深手かを決め、報いを与える。返すのは知らせの文
export function takeHead(s: GameState, g: General, how: 'ban' | 'duel', where: string): string {
  const H = X(s), me = s.generals[H.id];
  if (!g || g.status === 'dead') return '';
  const grade = gradeOf(s, g), rw = KUBI_REWARD[grade], clan = g.clan, wasLeader = grade === 'taisho';
  if (rand(s) < KUBI_KILL[grade][how]) {
    killGeneral(s, g, `${where}で${me.name}に討ち取られた`);
    if ((g.status as string) === 'dead') {
      me.merit += rw.merit; H.fame = Math.min(100, (H.fame ?? 0) + rw.fame); if (me.clan) H.favor = Math.min(100, H.favor + rw.favor);
      (H.kubicho ??= []).push({ id: g.id, name: g.name, turn: s.turn, grade, clan: clan ?? undefined });
      for (const k of Object.values(s.generals)) if (k.status !== 'dead' && k.id !== g.id && k.clan === clan && (k.kin || (g.kin && k.kin))) H.rel[k.id] = Math.max(0, (H.rel[k.id] ?? 0) - KUBI.GRUDGE); // 一門の仇
      addLog(s, `${me.name}が${where}で${clan ? `${clanName(s, clan)}家の` : ''}${g.name}を討ち取った${wasLeader ? '。天下にその名が響いた' : ''}。`, 'battle', true);
      return `${KUBI_NAME[grade]}！ ${g.name}を討ち取った（功績+${rw.merit}・名声+${rw.fame}${me.clan && rw.favor ? `・主君との親しさ+${rw.favor}` : ''}）。${clan ? `${clanName(s, clan)}家の一門は、仇として恨んでいる。` : ''}`;
    }
    // 物語に守られた人物は深手で止まる（killGeneral が知らせる）
  }
  g.sick = Math.max(g.sick ?? 0, KUBI.HURT_SICK);
  me.merit += rw.hurtMerit; H.fame = Math.min(100, (H.fame ?? 0) + rw.hurtFame);
  addLog(s, `${me.name}が${where}で${g.name}に深手を負わせた。`, 'battle', true);
  return `${g.name}に深手を負わせたが、首は取れなかった。郎党に担がれて落ち延びた（功績+${rw.hurtMerit}${rw.hurtFame ? `・名声+${rw.hurtFame}` : ''}）。`;
}
// 主人公の家臣が盤で倒れた: 敵将と同じ決まりで討ち死にの見込み（盤で倒された時の見込み）。外れれば深手
export function retainerFall(s: GameState, g: General, where: string): string {
  if (!g || g.status === 'dead') return '';
  if (rand(s) < KUBI_KILL[gradeOf(s, g)].ban) { killGeneral(s, g, `${where}で討ち死に`); if ((g.status as string) === 'dead') return `${g.name}は${where}で討ち死にした。`; }
  g.sick = Math.max(g.sick ?? 0, KUBI.HURT_SICK);
  return `${g.name}は深手を負った。`;
}
