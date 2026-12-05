// 行いの置き場所の表（整理 0）: 城下の行い（ボタンの data-h、場所は spot:〜・面は pane:〜）→ 上部の札・町の建物・下の欄。
// 札の窓（軍事・人事）・建物の窓・一覧の段分け・下の欄は、すべてこの表から作る。表にない行いは「今月の用件」（下の欄）に出る。
import type { Bld } from './machi';

export type Cat = 'naisei' | 'gunji' | 'jinji' | 'gaiko' | 'akinai' | 'kiroku';
// side: 下の欄（今月の用件）に出す、その場で目に入るもの（主命・近くの軍勢・続けて進む）
export interface Entry { bld: Bld; cat?: Cat; side?: true }
const E = (bld: Bld, cat?: Cat, side?: true): Entry => ({ bld, cat, side });
const SIDE = E('youken', undefined, true);

export const ENTRY: Record<string, Entry> = {
  // 主命・近くの軍勢・続けて進む（下の欄）
  work: SIDE, proxy: SIDE, offers: SIDE, kake: SIDE, skip: SIDE, campwait: SIDE, // 休むは上の札（休む）と自分の屋敷に
  join: E('youken', 'gunji', true),
  // 城: 登城・仕官・城の政・出陣・方面と主家との縁・茶会
  'spot:tojo': E('shiro'), shikan: E('shiro'), askshiro: E('shiro'), info: E('shiro'), kenmei: E('shiro'), secret: E('shiro', 'gaiko'), 'rihan-open': E('shiro', 'gaiko'),
  'ryo-open': E('shiro', 'naisei'), 'pane:shiro': E('shiro', 'naisei'), 'ryo-back': E('shiro', 'naisei'),
  'jin-open': E('shiro', 'gunji'), lead: E('shiro', 'gunji'), 'negai-open': E('shiro', 'gunji'), 'gungi-open': E('shiro', 'gunji'), ronko: E('shiro', 'gunji'), selfcmd: E('shiro', 'gunji'),
  advance: E('shiro', 'gunji'), retreat: E('shiro', 'gunji'), disband: E('shiro', 'gunji'),
  'pane:homen': E('shiro', 'gaiko'),
  // 自分の屋敷: 家のこと・家臣・人材・進言・隠居
  rest: E('ie'), chakai: E('ie'), advice: E('ie'), retire: E('ie'), hire: E('ie', 'jinji'), kaku: E('ie'), kakae: E('ie', 'jinji'), 'fk-open': E('ie', 'jinji'), 'taba-open': E('ie', 'jinji'),
  // 武家屋敷・道場・寺・茶屋・市・南蛮屋
  'spot:yashiki': E('buke'), 'pane:yashiki': E('buke'),
  'spot:dojo': E('dojo'), dojoyaburi: E('dojo'), teach: E('dojo'),
  'spot:tera': E('tera'), renga: E('tera'),
  'spot:chaya': E('chaya'),
  'spot:ichi': E('ichi'), buymei: E('ichi'), 'pane:akinai': E('ichi', 'akinai'),
  'spot:nanban': E('nanban'),
  // 街道口: 旅・陣借り・用心棒
  'spot:tabi': E('kaido'), 'pane:tabi': E('kaido'), jingari: E('kaido'), yojinbo: E('kaido'),
  // 町はずれの村: 野盗・野武士・国衆
  scout: E('mura'), rise: E('mura'), nozoku: E('mura'), nobushi: E('mura'), fuuke: E('mura'),
};

// ボタン（の HTML のかけら）の行いの名: data-h、場所と面は data-id を添える
export function keyOf(piece: string): string | null {
  const m = /data-h="([^"]+)"(?:\s+data-id="([^"]*)")?/.exec(piece);
  if (!m) return null;
  const [, h, id] = m;
  return h === 'spot' || h === 'pane' ? `${h}:${id ?? ''}` : h;
}
export const entryOf = (piece: string): Entry | null => { const k = keyOf(piece); return k ? ENTRY[k] ?? null : null; };
// 札の窓に出す行い（その札の行いだけを、一覧のかけらから拾う）
export const ofCat = (pieces: string[], cat: Cat) => pieces.filter((x) => entryOf(x)?.cat === cat);
