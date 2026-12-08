// 計略（SPEC_v3 7.2・PLAN_v3 第8段）: 虚報・調略・伏兵を一つの決まりにする。小さな盤（ban.ts）と合戦の盤（tactical.ts）は、ここを呼ぶだけ。
// 決まりは三つとも同じ形: 見込み＝基の値＋（仕掛ける者の知略−受ける者の知略）÷100＋その場の上乗せ（下限〜上限）。
// 盤ごとに違うのは基の値と上下限だけ（小勢の小さな盤は効きやすく、軍勢の合戦の盤は控えめ）。
// - 虚報: 知略60から使える。回数は（知略−45）÷15。掛かった者は乱れ、手番のはじめに（武勇−40）÷100で我に返る。
// - 調略: 合戦の始めに敵の武将へ。見込みの前半で寝返り、後半で日和見。外れれば露見することがある（合戦の盤のみ）。
// - 伏兵: 森に伏せ、知略が相手より15以上高ければ一撃が強くなる。物見で見破る見込みも同じ形（合戦の盤のみ）。
export type Kei = 'kyoho' | 'choryaku' | 'fukuhei' | 'minuku';
export type Board = 'ban' | 'kassen';
export const KEI_NAME: Record<Kei, string> = { kyoho: '虚報', choryaku: '調略', fukuhei: '伏兵', minuku: '伏兵を見破る' };
// 基の値・下限・上限（盤ごと）
export const KEI: Record<Kei, Partial<Record<Board, { p0: number; lo: number; hi: number }>>> = {
  kyoho: { ban: { p0: 0.4, lo: 0.1, hi: 0.8 }, kassen: { p0: 0.25, lo: 0.1, hi: 0.6 } },
  choryaku: { kassen: { p0: 0.15, lo: 0.05, hi: 0.6 } },
  fukuhei: { kassen: { p0: 0, lo: 0, hi: 1 } }, // 伏兵は見込みでなく知略の差で効く（GAP）
  minuku: { kassen: { p0: 0.3, lo: 0.1, hi: 0.7 } },
};
export const KEI_USE = { MIN: 60, BASE: 45, PER: 15, REC0: 40, FUKU_GAP: 15, CHO_TWO: 80 };
// 見込み
export function keiChance(k: Kei, b: Board, aInt: number, dInt: number, extra = 0): number {
  const c = KEI[k][b]; if (!c) return 0;
  return Math.max(c.lo, Math.min(c.hi, c.p0 + (aInt - dInt) / 100 + extra));
}
// 虚報を使える回数（知略60で1回・75で2回・90で3回）
export const kyohoUses = (int: number) => (int >= KEI_USE.MIN ? Math.floor((int - KEI_USE.BASE) / KEI_USE.PER) : 0);
// 調略を使える回数（知略60で1回・80で2回）
export const choUses = (int: number) => (int >= KEI_USE.MIN ? (int >= KEI_USE.CHO_TWO ? 2 : 1) : 0);
// 乱れから我に返る見込み
export const recoverP = (bra: number) => Math.max(0, (bra - KEI_USE.REC0) / 100);
// 伏兵が効くか（森から、知略が15以上上回る）
export const fukuheiOk = (inForest: boolean, aInt: number, dInt: number) => inForest && aInt - dInt >= KEI_USE.FUKU_GAP;
