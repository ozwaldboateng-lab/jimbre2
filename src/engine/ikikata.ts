// 生き方の名（SPEC_v3 4.1・PLAN_v3 第7段）: 段（縦）とは別の横の軸。何で名を上げたかを名として持つ（二つまで）
// 行いを数え、決まった数に届くと、場面とともに名が付く。開く手は、いまある仕組みの中の一手だけ:
// - 槍の名手（首級・一騎討ちの勝ち）: 合戦の前に名乗りを上げる → 名のある敵将と一騎討ちになりやすい（yari.ts）
// - 能吏（普請・開発・治安の役目、領の内政の指図）: 自分の領の手数が城ごとに+1（ryo.ts）
// - 調略家（調略・寝返り・偵察の役目、離反工作・取次）: 離反工作の見込み+10%、密告を見抜く（漏れる見込み半分）（rihan.ts・kishitsu.ts）
// - 数寄者（茶会・名物・連歌）: 茶会で、招かなかった者の妬みも一度に戻る（kachu.ts）
// - 仁者（施し・恩賞・恩を返させずにおく…ここでは施しと恩賞）: 家中の者がついて来やすい（謀反の時の腹心 fukushin.ts）
// - 侠の者（浪人の間の野盗退治・野武士退治・用心棒・陣借り）: 仕官の誘いが来やすい（sasoi.ts）
import { pushKumi } from './kumiev';
import { deedsOf } from './yari';
import type { GameState } from './types';
import { opens } from './shikumi';

export type Iki = 'yari' | 'ri' | 'cho' | 'suki' | 'jin' | 'kyo';
export const IKI_KEYS: Iki[] = ['yari', 'ri', 'cho', 'suki', 'jin', 'kyo'];
export const IKI_NAME: Record<Iki, string> = { yari: '槍の名手', ri: '能吏', cho: '調略家', suki: '数寄者', jin: '仁者', kyo: '侠の者' };
export const IKI_DO: Record<Iki, string> = { yari: '首級・一騎討ちの勝ち', ri: '普請・開発・治安の務め', cho: '調略・離反工作・取次', suki: '茶会・名物・連歌', jin: '施し・恩賞', kyo: '野盗退治・用心棒・陣借り（浪人の間）' };
export const IKI_TE: Record<Iki, string> = { yari: '合戦の前に名乗りを上げ、名のある敵将と一騎討ちになりやすい', ri: '自分の領の手数が城ごとに+1', cho: '離反工作の見込み+10%、密告を見抜く', suki: '茶会で、招かなかった者の妬みも一度に戻る', jin: '謀反の時、家中の者がついて来やすい', kyo: '仕官の誘いが来やすい' };
export const IKI = { NEED: { yari: 6, ri: 8, cho: 6, suki: 6, jin: 6, kyo: 6 } as Record<Iki, number>, MAX: 2, DUEL_K: 1.8, TE: 1, RIHAN: 0.1, MIKKOKU: 0.5, FOLLOW: 0.2, SASOI: 1.5 };
// 役目の種類 → 数える生き方（yakume の種類の名をそのまま）
const YAKU_IKI: Record<string, Iki> = { fushin: 'ri', kaihatsu: 'ri', chian: 'ri', shinden: 'ri', choryaku: 'cho', negaeri: 'cho', teisatsu: 'cho', tori: 'cho' };

type IX = { iki?: Partial<Record<Iki, number>>; ikiNa?: Iki[]; story?: string; burai?: boolean };
const X = (s: GameState) => s.hero as unknown as IX;
export const namesOf = (s: GameState): Iki[] => (s.hero ? X(s).ikiNa ?? [] : []);
export const hasNa = (s: GameState, k: Iki) => namesOf(s).includes(k);
export function countOf(s: GameState, k: Iki): number { if (!s.hero) return 0; if (k === 'yari') { const d = deedsOf(s); return d.kubi + d.duel; } return X(s).iki?.[k] ?? 0; }
export function addIki(s: GameState, k: Iki, n = 1) { if (!s.hero || k === 'yari') return; const H = X(s); (H.iki ??= {})[k] = (H.iki[k] ?? 0) + n; }
export function ikiYaku(s: GameState, kind?: string) { const k = kind ? YAKU_IKI[kind] : undefined; if (k) addIki(s, k); }

// 月の終わり: 届いた名を一つだけ付ける（届きの割合が高いものから。二つまで）
export function ikikataMonth(s: GameState): string[] {
  if (!s.hero || !opens(s, 'ikikata')) return [];
  const H = X(s), have = H.ikiNa ?? [];
  if (have.length >= IKI.MAX) return [];
  const cand = IKI_KEYS.filter((k) => !have.includes(k) && !(k === 'kyo' && H.burai) && countOf(s, k) >= IKI.NEED[k]).sort((a, b) => countOf(s, b) / IKI.NEED[b] - countOf(s, a) / IKI.NEED[a])[0];
  if (!cand) return [];
  (H.ikiNa ??= []).push(cand);
  pushKumi(s, { k: 'ikina', kind: cand });
  return [`「${IKI_NAME[cand]}」と呼ばれるようになった（${IKI_DO[cand]}を重ねた）。${IKI_TE[cand]}。`];
}
// 無頼（侠の者が悪に転んだ）: 侠の名は消え、戻らない。略奪ができる（roninplay.ts）
export const isBurai = (s: GameState) => !!s.hero && !!X(s).burai;
export function toBurai(s: GameState) { const H = X(s); H.burai = true; H.ikiNa = (H.ikiNa ?? []).filter((k) => k !== 'kyo'); }
// 届きの具合（わが身の欄）
export function ikiLine(s: GameState): string {
  if (isBurai(s)) { const r = ikiLine0(s); return `「無頼」${r === 'まだない' ? '' : r}`; }
  return ikiLine0(s);
}
function ikiLine0(s: GameState): string {
  const have = namesOf(s);
  const near = IKI_KEYS.filter((k) => !have.includes(k) && !(k === 'kyo' && isBurai(s)) && countOf(s, k) > 0).sort((a, b) => countOf(s, b) / IKI.NEED[b] - countOf(s, a) / IKI.NEED[a]).slice(0, 2);
  return [have.length ? have.map((k) => `「${IKI_NAME[k]}」`).join('') : 'まだない', ...(have.length < IKI.MAX ? near.map((k) => `${IKI_NAME[k]}まで${Math.max(0, IKI.NEED[k] - countOf(s, k))}`) : [])].join('・');
}
// 場面の文
export const IKI_NARR: Record<Iki, string> = {
  yari: '戦場で槍を合わせた者の口から口へ、名が伝わっていく。',
  ri: '普請場でも村でも、帳面の合う働きぶりが噂になっていた。',
  cho: '敵の家中が揺れるたび、陰にこの者ありと囁かれるようになった。',
  suki: '茶の湯の席で、その目利きと作法が話の種になった。',
  jin: '施しを受けた者、報いられた者が、その名を口にするようになった。',
  kyo: '街道筋で、困った者を見捨てぬ浪人の名が広まっていた。',
};
export const IKI_SAY: Record<Iki, string> = {
  yari: 'あの槍の冴え、敵も味方も「槍の名手」と呼んでおりまする。',
  ri: '殿のお手並み、家中では「能吏」と申しておりますぞ。',
  cho: '敵方では「調略家」と恐れられておるとか。用心なされませ。',
  suki: '茶人の間では、「数寄者」と名が通っておるそうにござる。',
  jin: '領の者は殿を「仁者」と慕っておりまする。',
  kyo: 'お侍さまは「侠の者」だと、宿場の者が皆申しておりますよ。',
};
export const IKI_HERO: Record<Iki, string> = {
  yari: '名は槍が立てたもの。次の戦でも、それに恥じぬようにせねばな。',
  ri: '地味な務めでも、見ている者はおるものだな。',
  cho: '槍を使わずに勝てるなら、それに越したことはない。',
  suki: '一服の茶が人の心をほどく。それだけのことよ。',
  jin: '人あっての家だ。忘れぬようにしよう。',
  kyo: '見過ごせなかっただけのことだ。',
};
