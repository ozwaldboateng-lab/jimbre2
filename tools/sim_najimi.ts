// 第23段の確かめ: 親しさの上がり幅に、主人公の魅力と、相手の型（武力型→武力・知力型→知力・バランス型→両方）の係数がかかる
// 使い方: npx esbuild tools/sim_najimi.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_najimi.mjs && node <作業用>/sim_najimi.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as NJ from '../src/engine/najimi';
const errs: string[] = [];
const s0: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s0, 'shibata_katsuie');
const me = s0.generals[s0.hero.id];
const town = s0.hero.town;
const here = Object.values(s0.generals).filter((g: any) => g.id !== me.id && g.status !== 'dead') as any[];
const pick = (k: NJ.Kata) => here.find((g) => NJ.kataOf(g) === k)!;
const parts = { bu: pick('bu'), chi: pick('chi'), ryo: pick('ryo') };
console.log('相手', Object.entries(parts).map(([k, g]) => `${NJ.KATA_NAME[k as NJ.Kata]} ${g.name}（武${g.bra} 知${g.int}）`).join('・'));
const cases = [{ n: '凡庸', cha: 50, bra: 50, int: 50 }, { n: '猛将', cha: 60, bra: 95, int: 40 }, { n: '智将', cha: 60, bra: 40, int: 95 }, { n: '人たらし', cha: 95, bra: 60, int: 60 }, { n: '万能', cha: 85, bra: 85, int: 85 }];
const res: Record<string, Record<string, number>> = {};
for (const c of cases) {
  res[c.n] = {};
  for (const [k, g] of Object.entries(parts)) {
    let sum = 0;
    for (let i = 0; i < 40; i++) {
      const s: any = JSON.parse(JSON.stringify(s0));
      Object.assign(s.generals[me.id], { cha: c.cha, bra: c.bra, int: c.int });
      s.generals[g.id].loc = town; s.hero.rel[g.id] = 20; s.hero.met = {}; s.rngState = (s.rngState ?? 1) + i * 7919; if (s.seed !== undefined) s.seed += i;
      const r = H.visit(s, g.id); if (!r.ok) { errs.push('訪ねられない ' + r.text); break; }
      sum += s.hero.rel[g.id] - 20;
    }
    res[c.n][k] = sum / 40;
  }
  const m = (k: string) => NJ.relMult({ hero: { id: me.id }, generals: { [me.id]: { ...me, ...c }, [parts[k as NJ.Kata].id]: parts[k as NJ.Kata] } } as any, parts[k as NJ.Kata].id).toFixed(2);
  console.log(`${c.n.padEnd(5)}（魅${c.cha} 武${c.bra} 知${c.int}） 武力型 +${res[c.n].bu.toFixed(1)}(×${m('bu')}) 知力型 +${res[c.n].chi.toFixed(1)}(×${m('chi')}) バランス型 +${res[c.n].ryo.toFixed(1)}(×${m('ryo')})`);
}
if (!(res['猛将'].bu > res['猛将'].chi)) errs.push('猛将が武力型と親しくなりやすくない');
if (!(res['智将'].chi > res['智将'].bu)) errs.push('智将が知力型と親しくなりやすくない');
if (!(res['人たらし'].bu > res['凡庸'].bu && res['人たらし'].chi > res['凡庸'].chi)) errs.push('魅力が効かない');
if (!(res['万能'].ryo > res['凡庸'].ryo)) errs.push('バランス型に両方が効かない');
if (NJ.relUp(s0, parts.bu.id, -5) !== -5) errs.push('下がる幅にもかかっている');
console.log(errs.length ? 'NG' : 'OK', errs);
