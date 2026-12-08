// 恩を返させる頼み（PLAN_v3 第6段）
// 推挙した者・城主に推した者・寄子を推挙した相手・登用した捕虜は、主人公に恩を負う（H.ongi に記す）。
// 恩を負う者には一度だけ頼める。頼めば恩は返したことになり、記しから消える:
// - 推挙: 主君にこちらの働きを言上してもらう（功績+30）
// - 口添え: 主君に取りなしてもらう（主君との親しさ+8・疑い−10）
// - 加勢: 城主ならその城の兵の三分の一（300まで）をこちらの府中へ回してもらう
// - 味方につく: 謀反の折に城・軍勢ごとついて来ると約束してもらう（密約の名簿に入る。主家の者だけ）
import { addUtagai } from './ryoshin';
import { addLog } from './state';
import type { GameState, General } from './types';

export type OnWhy = 'suikyo' | 'jo' | 'yoriko' | 'toyo';
export const ONWHY_NAME: Record<OnWhy, string> = { suikyo: '直参に推した', jo: '城主に推した', yoriko: '推挙して取り立てさせた', toyo: '捕虜から登用した' };
export type Tanomi = 'suikyo' | 'kuchizoe' | 'kasei' | 'mikata';
export const TANOMI_NAME: Record<Tanomi, string> = { suikyo: '推挙を頼む', kuchizoe: '口添えを頼む', kasei: '加勢を頼む', mikata: '味方につくよう頼む' };
export const ONG = { MERIT: 30, FAVOR: 8, UTAGAI: 10, KASEI_MAX: 300, KASEI_PART: 3 };

type OX = { id: string; ongi?: Record<string, { why: OnWhy; turn: number }>; favor: number; fuchu?: number; pact?: string[]; mode?: string };
const X = (s: GameState) => s.hero as unknown as OX;
const meOf = (s: GameState) => s.generals[s.hero!.id];
const alive = (g: General | undefined): g is General => !!g && g.status !== 'dead' && g.status !== 'captive';

export function recordOn(s: GameState, gid: string, why: OnWhy) { if (!s.hero || gid === s.hero.id) return; (X(s).ongi ??= {})[gid] = { why, turn: s.turn }; }
export const onDebt = (s: GameState, g: General) => (s.hero ? X(s).ongi?.[g.id] ?? null : null);
export const debtors = (s: GameState): General[] => Object.keys(X(s)?.ongi ?? {}).map((id) => s.generals[id]).filter(alive);

export function tanomiBlock(s: GameState, g: General, k: Tanomi): string | null {
  if (!onDebt(s, g)) return 'この者に返してもらう恩はない';
  if (!alive(g)) return 'その人はいない';
  const me = meOf(s), same = !!me.clan && g.clan === me.clan;
  const C = me.clan ? s.clans[me.clan] : null, lordId = C?.leader;
  if (k === 'suikyo' || k === 'kuchizoe') { if (!same) return '主家の者でなければ主君に口をきけない'; if (!lordId || lordId === me.id) return '仰ぐ主君がいない'; if (g.id === lordId) return '主君その人には頼めない'; }
  if (k === 'suikyo' && me.rank <= 0) return 'もう上の身分はない';
  if (k === 'kasei') { if (X(s).fuchu === undefined) return '兵を受ける城（府中）がない'; const c = s.castles.find((x) => x.governor === g.id && x.owner === g.clan); if (!c) return '城主でなければ兵を回せない'; if (g.clan !== me.clan) return '他家の兵は回せない'; if (c.garrison < 60) return `${c.name}の城兵が少ない`; }
  if (k === 'mikata') { if (!same) return '主家の者だけ'; if (g.id === lordId) return '主君その人には頼めない'; if ((X(s).pact ?? []).includes(g.id)) return 'もう味方の約束がある'; }
  return null;
}

export function tanomu(s: GameState, gid: string, k: Tanomi): { ok: boolean; text: string; who?: string; line?: string } {
  const g = s.generals[gid]; const why = g ? tanomiBlock(s, g, k) : 'その人はいない';
  if (why) return { ok: false, text: why };
  const H = X(s), me = meOf(s), d = H.ongi![gid];
  delete H.ongi![gid];
  let text = '', line = '';
  if (k === 'suikyo') { me.merit += ONG.MERIT; text = `${g.name}が主君にこちらの働きを言上した（功績+${ONG.MERIT}）。`; line = 'あの折のご恩、ここでお返し申す。殿には、よくよく申し上げておきました。'; }
  if (k === 'kuchizoe') { H.favor = Math.min(100, H.favor + ONG.FAVOR); addUtagai(s, -ONG.UTAGAI); text = `${g.name}が主君に取りなした（主君との親しさ+${ONG.FAVOR}・疑い−${ONG.UTAGAI}）。`; line = '殿のお疑いは、それがしが解いておきましょう。'; }
  if (k === 'kasei') {
    const c = s.castles.find((x) => x.governor === g.id && x.owner === g.clan)!, to = s.castles[H.fuchu!];
    const n = Math.min(ONG.KASEI_MAX, Math.floor(c.garrison / ONG.KASEI_PART)); c.garrison -= n; to.garrison += n;
    text = `${g.name}が${c.name}から兵${n}を${to.name}へ回した。`; line = '兵を少し回しまする。お役に立ててくだされ。';
  }
  if (k === 'mikata') { (H.pact ??= []).push(g.id); text = `${g.name}が、事あらば城・軍勢ごと味方につくと約した。`; line = '……あのご恩がなければ、今のそれがしはござらぬ。事あらば、お味方いたす。'; }
  addLog(s, `${me.name}が${g.name}に恩を返してもらった（${TANOMI_NAME[k]}）。`, 'info', false);
  return { ok: true, who: g.id, line, text: `${text}（${ONWHY_NAME[d.why]}恩は、これで返された）` };
}
export const TANOMI_KINDS: Tanomi[] = ['suikyo', 'kuchizoe', 'kasei', 'mikata'];
