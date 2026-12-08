// 与力の心服（SPEC_v3 13.3・PLAN_v3 2-2）: 与力は主家の直臣で、方面軍団長の家臣ではない。命じれば必ず動くとは限らない
// 心服 = 20 ＋ 方面軍団長との親しさ×0.5 ＋ 主家への恩×0.4（0〜100）。主家に恩を感じる者は、主家が付けた将の下知にも従う（付いたばかりの与力は40余りで「従う」）
// - 高い（60から）: 命じたとおり動く（先鋒を願い出るのは homenshin.ts の senpo）
// - 中ほど（30〜60）: 月の初めに「渋る」ことがある（心服60で0%、30で35%）。その月、その与力の部隊は動かない（移動の力0）
// - 低い（30未満）: 月の初めに25%で「病と称して」陣触に応じない（その月、名簿の陣触ができない）。渋りもする
// 上げる手: 方面の蔵から恩賞（恩）・茶会・先鋒の願いを容れる・城を落とす（親しさ）。どうにもならなければ主君に言上して替えてもらう
import { onOf } from './on';
import { rand } from './state';
import type { GameState, General } from './types';

export const SHIN = { BASE: 20, HIGH: 60, LOW: 30, REL_W: 0.5, ON_W: 0.4, SHIBU_P: 0.35, BYO_P: 0.25 };
type HX = { id: string; rel: Record<string, number>; shinFx?: { turn: number; shibu: string[]; byo: string[] } };
const X = (s: GameState) => s.hero as unknown as HX | undefined;
export function shinOf(s: GameState, g: General): number {
  const H = X(s); if (!H) return 100;
  return Math.round(Math.max(0, Math.min(100, SHIN.BASE + Math.max(0, H.rel[g.id] ?? 0) * SHIN.REL_W + onOf(g) * SHIN.ON_W)));
}
export const shinLabel = (n: number) => (n >= SHIN.HIGH ? '心服' : n >= SHIN.LOW ? '従う' : '不服');
const isYoriki = (s: GameState, g: General | undefined) => { const H = X(s); return !!H && !!g && g.yoriki === H.id && g.status !== 'dead' && g.status !== 'captive'; };
// 月の初め（方面軍団長の月の処理）: 渋る・病と称する与力を決め、渋る者の部隊を止める
export function shinMonth(s: GameState, ys: General[]): string[] {
  const H = X(s); if (!H) return [];
  const fx = { turn: s.turn, shibu: [] as string[], byo: [] as string[] }, out: string[] = [];
  for (const g of ys) {
    const n = shinOf(s, g);
    if (n < SHIN.LOW && rand(s) < SHIN.BYO_P) fx.byo.push(g.id);
    if (n < SHIN.HIGH && rand(s) < SHIN.SHIBU_P * Math.min(1, (SHIN.HIGH - n) / (SHIN.HIGH - SHIN.LOW))) {
      const a = g.army !== null && g.army !== undefined ? s.armies[g.army] : undefined;
      fx.shibu.push(g.id);
      if (a && a.main === g.id) { a.mp = 0; out.push(`与力の${g.name}が下知を渋り、${g.name}隊は今月動かない（心服${n}）。`); }
    }
  }
  for (const id of fx.byo) out.push(`与力の${s.generals[id].name}が病と称して、今月の陣触に応じないという（心服${shinOf(s, s.generals[id])}）。`);
  H.shinFx = fx;
  return out;
}
// 陣触を断る（jinbure.ts の musterBlock から）
export function shinMusterBlock(s: GameState, main: string): string | null {
  const H = X(s), g = s.generals[main];
  if (!H?.shinFx || H.shinFx.turn !== s.turn || !isYoriki(s, g)) return null;
  return H.shinFx.byo.includes(main) ? `${g.name}は病と称して陣触に応じない（心服${shinOf(s, g)}。恩賞・茶会で心服を上げるか、主君に言上して替えてもらう）` : null;
}
// 部隊を動かそうとした時（渋っている月）
export function shinMoveBlock(s: GameState, main: string): string | null {
  const H = X(s), g = s.generals[main];
  if (!H?.shinFx || H.shinFx.turn !== s.turn || !isYoriki(s, g)) return null;
  return H.shinFx.shibu.includes(main) ? `${g.name}が下知を渋っている（心服${shinOf(s, g)}）。今月は動かない` : null;
}
