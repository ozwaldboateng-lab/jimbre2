// 浪人の配下が、よその家に仕官してしまわないかの確かめ（在野の毎月の処理・AI の召し抱え）
// 使い方: npx esbuild tools/sim_haika.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_haika.mjs && node <作業用>/sim_haika.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as RP from '../src/engine/roninplay';
import { monthlyRonin, hire } from '../src/engine/ronin';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'niwa_nagahide');
const me = s.generals[s.hero.id]; me.clan = null; me.status = 'hero'; s.hero.retainers = [];
if (!RP.isRonin(s)) errs.push('浪人にならない');
// 在野の武将を三人、配下に（大名の城下に置く）
const town = s.castles.find((c: any) => c.owner && c.owner !== 'oda');
s.hero.town = town.i;
const fol = Object.values(s.generals).filter((g: any) => g.status === 'ronin' && !g.ikki).slice(0, 3) as any[];
for (const g of fol) { g.loc = town.i; }
s.hero.followers = fol.map((g) => g.id);
for (const C of Object.values(s.clans) as any[]) C.gold = 99999; // 大名に金を持たせ、召し抱えたくなるように
for (let m = 0; m < 120; m++) monthlyRonin(s);
const lost = fol.filter((g) => g.status !== 'ronin' || g.clan);
console.log('120か月の在野の処理のあと', fol.map((g) => `${g.name}:${g.status}${g.clan ? '・' + g.clan : ''}@${s.castles[g.loc].name}`).join(' ／ '));
if (lost.length) errs.push(`配下がよその家に仕えた: ${lost.map((g) => g.name).join('・')}`);
if (fol.some((g) => g.loc !== town.i)) errs.push('配下が主人公を離れて流れ歩いた');
// hire を直に呼んでも、配下は雇えない
if (hire(s, fol[0], town.owner)) errs.push('配下を直に雇えてしまう');
// 配下でない在野の者は、これまでどおり仕官できる
const free = Object.values(s.generals).find((g: any) => g.clan && g.status === 'free' && g.id !== me.id) as any; free.clan = null; free.status = 'ronin'; free.loc = town.i;
if (!hire(s, free, town.owner)) errs.push('配下でない在野の者まで雇えなくなった');
// 古いセーブ: よその家に仕えてしまった配下は、次の月に名簿から外れる
const x = fol[1]; x.clan = town.owner; x.status = 'free'; monthlyRonin(s);
if (s.hero.followers.includes(x.id)) errs.push('よその家に仕えた者が配下の名簿に残る');
if (!s.hero.followers.includes(fol[0].id)) errs.push('残るはずの配下まで外れた');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
