// 来客（物語の外の武将で遊ぶ）: 月の終わりに、城下にいれば寄子・家臣・ほかの武将が訪ねてくる（月に一人まで）。用件に答える
// 寄子は自分の出世のため（推挙を願う・大きな役目を望む）、家臣は褒美や稽古の許しを願い、ほかの武将は茶会・鷹狩り・連歌に誘い、名人は師事を勧める
import { relUp } from './najimi';
import { netami, netamiText } from './kachu';
import { retainersOf } from './kashin';
import { temperOf } from './lines';
import { addFame } from './roninplay';
import { masterSkill, skillBlock, SKILL_NAME, study, type SkillKey } from './skill';
import type { GameState, General } from './types';
import { needsYoriko, suisenYoriko, yorikoOf, yorikoSuisenBlock } from './yorioya';
import { opens } from './shikumi';

export type VisitKind = 'yk-suisen' | 'yk-yaku' | 'ks-hobi' | 'ks-keiko' | 'sasoi' | 'shiji';
export interface Visit { kind: VisitKind; gid: string; turn: number; what?: string }
type VX = { visit?: Visit; ykPromise?: string; id: string; town: number; field?: boolean; army?: number | null; leads?: number; gold: number; jun: number; rel: Record<string, number> };
const X = (s: GameState) => s.hero as unknown as VX;
export const RAIKYAKU = { P: 0.3, HOBI: 100, KEIKO: 50, SASOI: 30 };
const SASOI_WHAT = ['茶会', '鷹狩り', '連歌の会'];
const LINE: Record<VisitKind, Record<string, string>> = {
  'yk-suisen': { bold: '手柄はもう十分に立てたつもりでござる。……殿へのご推挙、お願いできませぬか。', wise: '功は積みました。あとは寄親殿のお口添えひとつかと。', gentle: '厚かましいお願いながら……推挙をいただけませぬか。', steady: '取り立ての折が来たと存じます。推挙をお願い申す。' },
  'yk-yaku': { bold: '小さな役目ばかりでは腕が鈍りまする。次は大きな役目を、それがしに。', wise: '次の大きな役目、それがしにお任せいただければ、必ず。', gentle: 'もっとお役に立ちたいのです。大きな役目を。', steady: '次の大役、それがしに振っていただけませぬか。' },
  'ks-hobi': { bold: '先の働き、少しは報いていただけませぬか。', wise: '近頃の働きに、いささかご褒美を賜りたく。', gentle: '申し上げにくいのですが……家の者が困っておりまして。', steady: 'お手元が許せば、ご褒美を願いたく存じます。' },
  'ks-keiko': { bold: '腕を磨きとうございます。道場に通う許しを。', wise: '学びたいことがございます。暇と費えを少々。', gentle: '稽古に励みたいのですが、よろしいでしょうか。', steady: '鍛え直したく、稽古の許しをいただきたい。' },
  sasoi: { bold: '気晴らしに{what}でもいかがか。', wise: '{what}を催します。おいでになりませぬか。', gentle: 'ささやかな{what}です。ぜひ。', steady: '{what}の席を設けました。ご一緒に。' },
  shiji: { bold: 'おぬし、筋がよさそうだ。{what}を教えてやろうか。', wise: '{what}に興味がおありなら、手ほどきいたしましょう。', gentle: '{what}、よろしければお教えしますよ。', steady: '{what}を学ぶ気があるなら、来なされ。' },
};
export const visitOf = (s: GameState): Visit | null => { const v = X(s)?.visit; return v && v.turn === s.turn ? v : null; };
export function visitLine(s: GameState, v: Visit): string { const g = s.generals[v.gid]; return (LINE[v.kind][temperOf(g)] ?? LINE[v.kind].steady).replace('{what}', v.what ?? ''); }
export function visitText(s: GameState, v: Visit): string {
  const g = s.generals[v.gid];
  return { 'yk-suisen': `寄子の${g.name}が訪ねてきた。取り立ての推挙を願っている。`, 'yk-yaku': `寄子の${g.name}が訪ねてきた。大きな役目を望んでいる（約せば、次の小役で先に振る）。`, 'ks-hobi': `家臣の${g.name}が褒美を願い出てきた（${RAIKYAKU.HOBI}貫）。`, 'ks-keiko': `家臣の${g.name}が稽古の許しを願い出てきた（${RAIKYAKU.KEIKO}貫）。`, sasoi: `${g.name}が${v.what}に誘いに来た（応じれば1旬・${RAIKYAKU.SASOI}貫。親しくなる）。`, shiji: `${v.what}の名人、${g.name}が訪ねてきて、師事を勧めている。` }[v.kind];
}
export const VISIT_CHOICES: Record<VisitKind, [string, string][]> = {
  'yk-suisen': [['ok', '推挙する'], ['no', 'まだ早い']],
  'yk-yaku': [['ok', '次の大きな役目を約す'], ['cheer', '励ます'], ['no', '退ける']],
  'ks-hobi': [['ok', `${RAIKYAKU.HOBI}貫を与える`], ['no', '今は待て']],
  'ks-keiko': [['ok', `許す（${RAIKYAKU.KEIKO}貫）`], ['no', '今は務めを']],
  sasoi: [['ok', `応じる（1旬・${RAIKYAKU.SASOI}貫）`], ['no', '断る']],
  shiji: [['ok', '師事する'], ['no', '断る']],
};
// 月の終わり: 城下にいれば、三割ほどで誰か一人が訪ねてくる
export function visitEvent(s: GameState, folk: General[], r: () => number): Visit | null {
  const H = X(s); if (!H || !opens(s, 'raikyaku')) return null;
  const me = s.generals[H.id];
  if (!me.clan || H.field || (H.army !== null && H.army !== undefined) || H.leads !== undefined || r() >= RAIKYAKU.P) return null;
  // 来る人の種類（寄子・家臣・誘い・名人）を等しく選んでから、その中の一人。主君は誘いに来ない
  const L = s.clans[me.clan].leader;
  const cats: Visit[][] = [[], [], [], []];
  if (needsYoriko(s)) for (const g of yorikoOf(s)) cats[0].push({ kind: yorikoSuisenBlock(s, g) ? 'yk-yaku' : 'yk-suisen', gid: g.id, turn: s.turn });
  for (const g of retainersOf(s)) if (g.status !== 'army') cats[1].push({ kind: r() < 0.5 ? 'ks-hobi' : 'ks-keiko', gid: g.id, turn: s.turn });
  for (const g of folk) {
    if (g.id === H.id || g.id === L || !g.clan || g.status === 'young' || yorikoOf(s).includes(g) || retainersOf(s).includes(g)) continue;
    const mk = masterSkill(g); if (mk && !skillBlock(s, mk as SkillKey, g)) cats[3].push({ kind: 'shiji', gid: g.id, turn: s.turn, what: SKILL_NAME[mk as SkillKey] });
    else if ((H.rel[g.id] ?? 0) >= 10) cats[2].push({ kind: 'sasoi', gid: g.id, turn: s.turn, what: SASOI_WHAT[Math.floor(r() * SASOI_WHAT.length)] });
  }
  const ne = cats.filter((x) => x.length); if (!ne.length) return null;
  const c = ne[Math.floor(r() * ne.length)];
  const v = c[Math.floor(r() * c.length)];
  H.visit = v;
  return v;
}
const rel = (s: GameState, gid: string, d: number) => { const H = X(s); H.rel[gid] = Math.max(0, Math.min(100, (H.rel[gid] ?? 0) + relUp(s, gid, d))); };
// 用件に答える
export function answerVisit(s: GameState, how: string, r: () => number, tea = false): { ok: boolean; text: string; who?: string; line?: string } {
  const H = X(s), v = visitOf(s); if (!v) return { ok: false, text: '来客は帰った' };
  const g = s.generals[v.gid]; H.visit = undefined;
  if (v.kind === 'yk-suisen') { if (how === 'ok') return suisenYoriko(s, g.id); rel(s, g.id, -2); return { ok: true, who: g.id, line: '……承知いたしました。', text: `${g.name}の推挙は見送った（親しさ−2）。` }; }
  if (v.kind === 'yk-yaku') { if (how === 'ok') { H.ykPromise = g.id; rel(s, g.id, 4); return { ok: true, who: g.id, line: 'ありがたき幸せ！ 必ず果たしてみせまする。', text: `次の小役を${g.name}に先に振ると約した（親しさ+4）。` }; } if (how === 'cheer') { rel(s, g.id, 2); return { ok: true, who: g.id, line: 'はっ、精進いたします。', text: `${g.name}を励ました（親しさ+2）。` }; } rel(s, g.id, -3); return { ok: true, who: g.id, line: '……出過ぎたことを申しました。', text: `${g.name}の望みを退けた（親しさ−3）。` }; }
  if (v.kind === 'ks-hobi') { if (how === 'ok') { if (H.gold < RAIKYAKU.HOBI) { rel(s, g.id, -1); return { ok: true, text: `与えたくとも、家の蔵に${RAIKYAKU.HOBI}貫がない（親しさ−1）。` }; } H.gold -= RAIKYAKU.HOBI; rel(s, g.id, 6); return { ok: true, who: g.id, line: 'かたじけない。いっそう励みまする。', text: `${g.name}に${RAIKYAKU.HOBI}貫を与えた（親しさ+6）。${netamiText(netami(s, g, false))}` }; } rel(s, g.id, -3); return { ok: true, who: g.id, line: '……さようでございますか。', text: `${g.name}の願いを退けた（親しさ−3）。` }; }
  if (v.kind === 'ks-keiko') { if (how === 'ok') { if (H.gold < RAIKYAKU.KEIKO) return { ok: true, text: `家の蔵に${RAIKYAKU.KEIKO}貫がない。` }; H.gold -= RAIKYAKU.KEIKO; rel(s, g.id, 2); const k = (['bra', 'lea', 'int'] as const)[Math.floor(r() * 3)]; const up = r() < 0.6; if (up) g[k] = Math.min(100, g[k] + 1); return { ok: true, who: g.id, line: up ? '腕が上がった気がいたします。' : 'まだまだ、精進が足りませぬ。', text: `${g.name}に稽古を許した（親しさ+2${up ? `・${({ bra: '武勇', lea: '統率', int: '知略' })[k]}+1` : ''}）。` }; } return { ok: true, who: g.id, line: '承知。まずは務めを。', text: `${g.name}には務めを優先させた。` }; }
  if (v.kind === 'sasoi') { if (how === 'ok') { if (H.gold < RAIKYAKU.SASOI) return { ok: true, text: `家の蔵に${RAIKYAKU.SASOI}貫がない。` }; H.gold -= RAIKYAKU.SASOI; H.jun++; rel(s, g.id, 8); addFame(s, 1); return { ok: true, who: g.id, line: 'よき日でございました。またぜひ。', text: `${g.name}の${v.what}に応じた（親しさ+8・名声+1）。` }; } rel(s, g.id, -1); return { ok: true, who: g.id, line: 'それは残念。またの折に。', text: `${g.name}の誘いを断った（親しさ−1）。` }; }
  if (v.kind === 'shiji') { if (how === 'ok') { const k = masterSkill(g) as SkillKey; const res = study(s, k, r, g, tea); return { ok: res.ok, who: g.id, line: res.ok ? 'よろしい。まずは基本からだ。' : undefined, text: res.text }; } return { ok: true, who: g.id, line: 'そうか。気が変わったら来るがよい。', text: `${g.name}の勧めを断った。` }; }
  return { ok: false, text: '' };
}
