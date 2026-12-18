// 物語の開ける表（PLAN_v3 第10段・SPEC 10章）: どの仕組みが使えるかを一つの表で決める。
// 物語の外（自由に遊ぶ武将）は FREE、利家の物語は章ごとの STORY。仕組みの側は opens(s, 鍵) だけを見る。
// 物語らしい呼び名や絵（前田家・荒子衆・府中・物語の締めの言葉）は仕組みではないので inStory で分ける。
import type { GameState } from './types';

export type Chap = 'maku1' | 'maku2' | 'bu2' | 'bu3' | 'bu4' | 'bu5';

export type Shikumi =
  | 'ladder' // 出世の階段（段・目標・取り立て・城の拝領・段ごとの兵・主な遊び）
  | 'ronin' // 浪人の身（主家を失えば浪人に・仕官し直す）
  | 'lifesum' // 一生の締め
  | 'retire' // 隠居
  | 'seki' // 席次・家中第一の臣・跡目の評定
  | 'gekoku' // 下剋上（宿老の訴えで当主に隠居を迫る）
  | 'family' // 妻・子・跡継ぎ
  | 'plot' // 謀反の備え・密約・内々の誘い・主家との縁（出奔）
  | 'rihan' // 離反工作
  | 'tobatsu' // 野盗・国衆の討伐を自分で
  | 'fukushin' // 腹心
  | 'yorioya' // 寄親に付く（足軽組頭・足軽大将）
  | 'yoriko' // 寄子が付く（侍大将から）
  | 'taba' // 命の束（大役と小役）・割り振り
  | 'kura' // 家の蔵の知行を多めに・兵糧の費え
  | 'raikyaku' // 来客
  | 'ikikata' // 生き方の名
  | 'shunin' // 城持ちの一年の目当て
  | 'negai' // 出陣を願い出る
  | 'kensaku' // 主家の評定で献策
  | 'honjin' // 本陣の盤（総大将が自ら戦う）
  | 'keiko' // 道場で盤を試す
  | 'master' // 師に技能を習う
  | 'ryoshu' // 大名の画面で自分の領を治める
  | 'ryoshuStay' // 大名の画面に居続ける（物語はひと月ずつ城下へ戻る）
  | 'advice' // 家中の進言
  | 'shuFuchi' // 手勢の扶持を払う
  | 'rakuichiAny' // 段に関わらず楽市を布ける（物語の府中）
  | 'kuniView'; // 城下の欄に国の城を並べる（国持ちと同じ見え方）

// 物語の外: いつでも開いている（段や身分の条件は、それぞれの仕組みが見る）
const FREE = new Set<Shikumi>(['ladder', 'ronin', 'lifesum', 'retire', 'seki', 'gekoku', 'family', 'plot', 'rihan', 'tobatsu', 'fukushin', 'yorioya', 'yoriko', 'taba', 'kura', 'raikyaku', 'ikikata', 'shunin', 'negai', 'kensaku', 'honjin', 'keiko', 'master', 'ryoshu', 'ryoshuStay', 'advice', 'shuFuchi']);

// 物語の章ごと: true は章の間ずっと、文字は「その場面を過ぎてから」（storyDone の id）
type Open = Partial<Record<Shikumi, true | string>>;
const STORY_ALL: Open = { rakuichiAny: true, kuniView: true, keiko: true, master: true, honjin: true };
// 第十四段: 利家の一生を出世の階段に重ねて、章ごとに今の仕組みを開ける（赤母衣衆 → 侍大将・府中 → 国主 → 加賀 → 大老）。
// 物語の筋を崩すもの（浪人・謀反・出奔・下剋上・隠居・家族・一生の締め・出世の階段そのもの）は閉じたまま。段は場面が決める（syncStorySteps）
const WORLD: Open = { negai: true, taba: true, yoriko: true }; // 世の中が動く間だけ（第五部の天下の静けさでは止める）
const SHUKURO: Open = { kensaku: true, fukushin: true, seki: true }; // 宿老（国主）から。仕組みの側も国持ち・宿老の段を見る
export const STORY: Record<Chap, Open> = {
  maku1: {}, // 第一幕は物語の画面（ui/story.ts）で、武将の画面の仕組みは使わない
  maku2: { ...STORY_ALL, advice: 'kaze', negai: true }, // 赤母衣衆: 道場・師事・出陣を願い出る
  bu2: { ...STORY_ALL, ...WORLD, advice: true, raikyaku: true, ikikata: true }, // 侍大将・府中三人衆: 命の束・寄子・来客・生き方
  bu3: { ...STORY_ALL, ...WORLD, ...SHUKURO, advice: true, raikyaku: true, ikikata: true }, // 能登の国主: 献策・腹心・席次
  bu4: { ...STORY_ALL, ...WORLD, ...SHUKURO, advice: true, raikyaku: true, ikikata: true, ryoshu: true }, // 加賀: 大名の画面
  bu5: { ...STORY_ALL, ...SHUKURO, advice: true, raikyaku: true, ikikata: true }, // 大老
};
// 物語の段（出世の節目）を場面に合わせる: 家督で家を立て、府中で城を預かり、能登で国持ち、託されて家中第一の臣
const STORY_STEPS: [string, 'ie' | 'shiro' | 'kuni' | 'hitto'][] = [['katoku', 'ie'], ['fuchu', 'shiro'], ['noto', 'kuni'], ['takusareru', 'hitto']];
export function syncStorySteps(s: GameState) {
  const H = s.hero as (GameState['hero'] & { career?: { steps: string[]; since?: number; kuniAt?: number } }) | null | undefined;
  if (!H || H.story !== 'toshiie') return;
  const d = H.storyDone ?? [], car = (H.career ??= { steps: [] });
  for (const [ev, k] of STORY_STEPS) if (d.includes(ev) && !car.steps.includes(k)) {
    car.steps.push(k);
    if (k === 'shiro') car.since ??= s.turn;
    if (k === 'kuni') car.kuniAt ??= s.turn;
  }
}

export const inStory = (s: GameState) => s.hero?.story === 'toshiie';
// いまの章（物語の中だけ）
export function chapOf(s: GameState): Chap | null {
  const H = s.hero; if (!H || H.story !== 'toshiie') return null;
  const d = H.storyDone ?? [];
  return d.includes('ryo4') ? 'bu5' : d.includes('ryo3') ? 'bu4' : d.includes('ryo') ? 'bu3' : d.includes('katoku') ? 'bu2' : 'maku2';
}
export function opens(s: GameState, k: Shikumi): boolean {
  if (!s.hero) return false;
  if (!inStory(s)) return FREE.has(k);
  const c = chapOf(s), v = c ? STORY[c][k] : undefined;
  return v === true || (typeof v === 'string' && (s.hero.storyDone ?? []).includes(v));
}
// 表を見る（試験・仕様書の表に）
export const openList = (s: GameState): Shikumi[] => ([...FREE, 'rakuichiAny', 'kuniView'] as Shikumi[]).filter((k) => opens(s, k));
