// 第6段の確かめ: 主君の気質（役目の向き・取り立ての物差し・疑い）・取り立ての辞退・城の返上・陣借りは近くの軍勢に一戦だけ・養子・恩を返させる頼み
// 使い方: npx esbuild tools/sim_kishitsu.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kishitsu.mjs && node <作業用>/sim_kishitsu.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as KSH from '../src/engine/kishitsu';
import * as RS from '../src/engine/ryoshin';
import * as RP from '../src/engine/roninplay';
import * as FA from '../src/engine/family';
import * as ONK from '../src/engine/ongaeshi';
import { deedsOf } from '../src/engine/yari';
import * as R from '../src/engine/rules';
import { hexDist } from '../src/engine/map';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
const me = s.generals[s.hero.id], L = s.generals[s.clans[me.clan].leader];
console.log('主君', L.name, '気質', KSH.KISHI_NAME[KSH.kishitsuOf(L)]);
// 気質を順に変えて見る
const set = (b: number, i: number, l: number, c: number) => { L.bra = b; L.int = i; L.lea = l; L.cha = c; };
set(90, 50, 70, 40); if (KSH.kishitsuOf(L) !== 'budan') errs.push('武勇が一番なのに武断でない');
set(50, 90, 60, 60); if (KSH.kishitsuOf(L) !== 'saigi') errs.push('知略が魅力より15高いのに猜疑でない');
set(50, 80, 60, 75); if (KSH.kishitsuOf(L) !== 'ryori') errs.push('知略が一番で魅力が近いのに吏僚でない');
set(50, 60, 60, 90); if (KSH.kishitsuOf(L) !== 'kanyo') errs.push('魅力が一番なのに寛容でない');
// 役目の向き: 武断は攻略・出陣が増える
set(90, 50, 70, 40);
const pool = ['kouryaku', 'kenjo', 'teisatsu'].map((kind) => ({ kind }));
const fp = KSH.favorPool(s, pool, 'QUEST'); console.log('武断の役目の札', fp.map((q) => q.kind).join(','));
if (fp.filter((q) => q.kind === 'kouryaku').length < 2) errs.push('武断の主君で攻略が出やすくならない');
// 取り立ての物差し: 武断は首級と城
KSH.markPromoted(s); const d: any = deedsOf(s); d.kubi += 2; d.castles += 1;
const y1 = KSH.yardstick(s); console.log('武断の物差し', y1); if (y1.bonus <= 0) errs.push('武断の主君が首級・城を上乗せしない');
set(50, 80, 60, 75); KSH.countYaku(s); KSH.countYaku(s);
const y2 = KSH.yardstick(s); console.log('吏僚の物差し', y2); if (y2.bonus !== 2 * KSH.KISHI.YAKU) errs.push('吏僚の主君が役目を上乗せしない');
set(50, 60, 60, 90); if (KSH.favorGate(s, 50) !== 45 || KSH.yardstick(s).bonus !== 0) errs.push('寛容の主君の関門が違う');
// 疑い: 猜疑は1.5倍
set(50, 90, 60, 60); s.hero.mode = 'ryoshu'; s.hero.utagai = 0; RS.addUtagai(s, 10); console.log('猜疑の疑い', s.hero.utagai); if (s.hero.utagai !== 15) errs.push('猜疑の主君で疑いが積もりやすくならない');
set(50, 60, 60, 90); s.hero.utagai = 0; RS.addUtagai(s, 10); if (s.hero.utagai !== 6) errs.push('寛容の主君で疑いが積もりにくくならない');
s.hero.mode = undefined; s.hero.utagai = 0;
if (!KSH.kishitsuLine(s)) errs.push('気質の一行が出ない');
// 取り立ての辞退
me.rank = 2; KSH.notePromotion(s, 2); const f0 = s.hero.favor;
if (!KSH.jitaiOffer(s)) errs.push('取り立てのあと辞退の札が出ない');
const j = KSH.jitai(s); console.log(j.text);
if (!j.ok || me.rank !== 3 || s.hero.favor !== Math.min(100, f0 + KSH.JITAI.FAVOR) || !KSH.promoBlocked(s)) errs.push('辞退で身分・親しさ・一年の止めが効かない');
if (KSH.jitaiOffer(s)) errs.push('辞退のあとも札が残る');
// 城の返上
(s.hero.career ??= { steps: [] }).steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
const extra = s.castles.find((c: any) => c.owner === me.clan && c.i !== s.hero.fuchu && c.i !== L.loc);
(s.hero.ryo ??= []).push(extra.i);
s.hero.favor = 50; const hj = RS.henjo(s, extra.i); console.log(hj.text);
if (!hj.ok || s.hero.ryo.includes(extra.i) || s.hero.favor !== 50 + RS.HENJO.FAVOR) errs.push('返上で城が外れない・親しさが上がらない');
if (!RS.henjoBlock(s)) errs.push('返上のあと半年の止めが効かない');
if (RS.henjo(s, s.hero.fuchu).ok) errs.push('府中まで返上できてしまう');
// 養子: 子がなく、親しさ友以上の家臣がいれば跡継ぎに
const ret = Object.values(s.generals).find((g: any) => g.clan === me.clan && g.status === 'free' && g.id !== me.id && g.id !== L.id) as any;
s.hero.retainers = [ret.id]; ret.liege = me.id; s.hero.rel[ret.id] = 60;
if (FA.heirSon(s)) errs.push('親しさ60の家臣が跡継ぎになる');
s.hero.rel[ret.id] = 80;
if (FA.heirSon(s)?.id !== ret.id || !FA.heirIsYoshi(s)) errs.push('親しい家臣が養子の跡継ぎにならない');
me.status = 'dead'; const sc = FA.succeedSon(s); console.log(sc.text);
if (!sc.ok || s.hero.id !== ret.id) errs.push('養子が家を継がない');
// 恩を返させる頼み
const me2 = s.generals[s.hero.id];
const deb = Object.values(s.generals).find((g: any) => g.clan === me2.clan && g.status === 'free' && g.id !== me2.id && g.id !== s.clans[me2.clan].leader) as any;
if (ONK.tanomiBlock(s, deb, 'kuchizoe') === null) errs.push('恩のない者に頼めてしまう');
ONK.recordOn(s, deb.id, 'suikyo');
const fv = s.hero.favor; const t1 = ONK.tanomu(s, deb.id, 'kuchizoe'); console.log(t1.text);
if (!t1.ok || s.hero.favor !== Math.min(100, fv + ONK.ONG.FAVOR)) errs.push('口添えで親しさが上がらない');
if (ONK.tanomu(s, deb.id, 'suikyo').ok) errs.push('恩を二度返させられる');
ONK.recordOn(s, deb.id, 'jo'); const t2 = ONK.tanomu(s, deb.id, 'mikata'); console.log(t2.text);
if (!t2.ok || !s.hero.pact.includes(deb.id)) errs.push('味方につく約束が密約の名簿に入らない');
// 陣借り: 浪人になって、近くの軍勢に一戦だけ
const t = H.heroOf(s)!; t.clan = null; t.status = 'hero'; s.hero.retainers = []; s.hero.fuchu = undefined; s.hero.ryo = []; s.hero.field = true;
if (!RP.isRonin(s)) errs.push('浪人にならない');
const gm: any = Object.values(s.generals).find((g: any) => g.clan && g.clan !== 'oda' && g.status === 'free');
s.armies[9001] = { id: 9001, clan: gm.clan, main: gm.id, deputy: null, troops: 2000, morale: 70, hex: s.castles[s.hero.town].hex, mp: 0, acted: false, departTroops: 2000, routed: false, monto: false };
const a: any = s.armies[9001];
if (!a) errs.push('軍勢がない');
else {
  const near = Object.keys(s.armies).length; void near;
  // 主人公を軍勢から1マス離れた所に置く
  s.hero.hex = a.hex; const far = Object.values(s.armies).some((x: any) => hexDist(x.hex, a.hex) > R.hx(RP.MERC_NEAR));
  console.log('近くの軍勢', RP.mercArmies(s).length, '遠い軍勢あり', far);
  if (!RP.mercArmies(s).includes(a)) errs.push('同じ所の軍勢に陣借りできない');
  if (RP.mercArmies(s).some((x: any) => hexDist(x.hex, s.hero.hex) > R.hx(RP.MERC_NEAR))) errs.push('遠い軍勢にも陣借りできてしまう');
  const jg = RP.jingari(s, a.id); console.log(jg.text); if (!jg.ok || !s.hero.merc) errs.push('陣借りできない');
  a.fought = (a.fought ?? 0) + 5; const g0 = s.hero.gold; const out = RP.roninMonth(s); console.log(out.join(' / '));
  if (s.hero.merc || s.hero.gold <= g0) errs.push('一戦のあと陣を離れない・雇い賃が出ない');
}
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
if (errs.length) process.exit(1);
