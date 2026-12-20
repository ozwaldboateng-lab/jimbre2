// 行いの置き場所の表（整理 0）: 城下の行い（ボタンの data-h、場所は spot:〜・面は pane:〜）→ 上部の札・町の建物・下の欄。
// 札の窓（軍事・人事）・建物の窓・一覧の段分け・下の欄は、すべてこの表から作る。表にない行いは「今月の用件」（下の欄）に出る。
import type { Bld } from './machi';

// 上部の札は四つ（PLAN_v3 第9段・SPEC 9章）: 政（役目と領の窓）・戦（出陣・論功・地図）・人（家中・人材・調略）・暮らし（商い・技能・家族・名物と茶会・記録）
export type Cat = 'sei' | 'sen' | 'hito' | 'kurashi';
// ボタンの印: 旬を使う（その場で1旬が過ぎる）か、指図（領の手数・割り振り。旬は使わない）か
export type Mark = 'jun' | 'sashi';
// side: 下の欄（今月の用件）に出す、その場で目に入るもの（主命・近くの軍勢・続けて進む）
export interface Entry { bld: Bld; cat?: Cat; side?: true }
const E = (bld: Bld, cat?: Cat, side?: true): Entry => ({ bld, cat, side });
const SIDE = E('youken', undefined, true);
// 旬か指図かの印（表にない行い・窓を開くだけの行いは印なし）
export const MARK: Record<string, Mark> = {
  work: 'jun', proxy: 'jun', rest: 'jun', campwait: 'jun', join: 'jun', scout: 'jun', rise: 'jun', nozoku: 'jun', nobushi: 'jun', fuuke: 'jun',
  dojoyaburi: 'jun', teach: 'jun', ryaku: 'jun', renga: 'jun', chakai: 'jun', shikan: 'jun', jingari: 'jun', yojinbo: 'jun', hire: 'jun', kakae: 'jun', kaku: 'jun',
  info: 'jun', kenmei: 'jun', secret: 'jun', buymei: 'jun', disband: 'jun', 'rihan-open': 'jun',
  'ryo-open': 'sashi', 'pane:shiro': 'sashi', 'taba-open': 'sashi', 'hy-open': 'sashi',
};
export const MARK_NAME: Record<Mark, string> = { jun: '旬', sashi: '指図' };

export const ENTRY: Record<string, Entry> = {
  // 主命・近くの軍勢・続けて進む（下の欄）
  work: SIDE, proxy: SIDE, offers: SIDE, kake: SIDE, skip: SIDE, campwait: SIDE, // 休むは上の札（休む）と自分の屋敷に
  join: E('youken', 'sen', true),
  // 城: 登城・仕官・城の政・出陣・方面と主家との縁・茶会
  'spot:tojo': E('shiro'), shikan: E('shiro'), askshiro: E('shiro'), info: E('shiro'), kenmei: E('shiro'), secret: E('shiro', 'hito'), 'rihan-open': E('shiro', 'hito'),
  'ryo-open': E('shiro', 'sei'), 'pane:shiro': E('shiro', 'sei'), 'ryo-back': E('shiro', 'sei'),
  'jin-open': E('shiro', 'sen'), lead: E('shiro', 'sen'), 'negai-open': E('shiro', 'sen'), 'gungi-open': E('shiro', 'sen'), ronko: E('shiro', 'sen'), selfcmd: E('shiro', 'sen'),
  advance: E('shiro', 'sen'), retreat: E('shiro', 'sen'), disband: E('shiro', 'sen'),
  'hy-open': E('shiro', 'sen'), // 方面の評定（第26段）
  'pane:homen': E('shiro', 'hito'), // 主家との縁（謀反の備え・出奔）は調略の窓のそば
  // 自分の屋敷: 家のこと・家臣・人材・進言・隠居
  rest: E('ie'), chakai: E('ie', 'kurashi'), advice: E('ie'), retire: E('ie'), hire: E('ie', 'hito'), kaku: E('ie'), kakae: E('ie', 'hito'), 'fk-open': E('ie', 'hito'), 'taba-open': E('ie', 'sei'),
  // 武家屋敷・道場・寺・茶屋・市・南蛮屋
  'spot:yashiki': E('buke'), 'pane:yashiki': E('buke'),
  'spot:dojo': E('dojo'), dojoyaburi: E('dojo'), teach: E('dojo'),
  'spot:tera': E('tera'), renga: E('tera'),
  'spot:chaya': E('chaya'),
  'spot:ichi': E('ichi'), buymei: E('ichi', 'kurashi'), 'pane:akinai': E('ichi', 'kurashi'),
  'spot:nanban': E('nanban'),
  // 街道口: 旅・陣借り・用心棒
  'spot:tabi': E('kaido'), 'pane:tabi': E('kaido'), jingari: E('kaido'), yojinbo: E('kaido'),
  // 町はずれの村: 野盗・野武士・国衆
  scout: E('mura'), rise: E('mura'), ryaku: E('mura'), nozoku: E('mura'), nobushi: E('mura'), fuuke: E('mura'),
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
// 一覧の札に印と理由を足す: 行いの名の前に「旬」「指図」、押せない札には理由（title）を一行で添える
export function markUp(html: string): string {
  return html.replace(/<button class="hr-spot[^"]*"[\s\S]*?<\/button>/g, (b) => {
    const k = keyOf(b), m = k && !b.includes('hr-mk') ? MARK[k] : undefined;
    let x = m ? b.replace(/<b>/, `<b><i class="hr-mk ${m}">${MARK_NAME[m]}</i>`) : b;
    const why = /\sdisabled\b/.test(b) ? /title="([^"]+)"/.exec(b)?.[1] : undefined;
    if (why && !x.includes(`>${why}<`) && !x.includes('hr-why')) x = x.replace(/<\/button>$/, `<em class="hr-why">${why}</em></button>`);
    return x;
  });
}
