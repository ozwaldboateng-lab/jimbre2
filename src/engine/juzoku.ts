// 従属（第40段）: 月ごとの主従の移ろい。主家が滅べば独り立ち、主家が弱れば背き、より強い隣国へ鞍替えし、長く従えばAIの主家は取り込む
import { absorb, clanPower, lordMerit, neighbors } from './diplomacy';
import { addLog, chron, humanClan, lordOf, vassalsOf, rand, pairKey } from './state';
import * as R from './rules';
import type { GameState } from './types';

export function monthJuzoku(s: GameState) {
  const J = R.JUZOKU;
  for (const C of Object.values(s.clans)) {
    if (!C.alive || !C.lord) continue;
    const mine = (x: string | null) => C.id === s.player || x === s.player;
    let L = lordOf(s, C.id);
    if (!L) { const was = C.lord; C.lord = null; addLog(s, `主家の${s.clans[was]?.name ?? ''}家が滅び、${C.name}家は独り立ちした。`, 'info', mine(was)); continue; }
    while (lordOf(s, L) && lordOf(s, L) !== C.id) L = lordOf(s, L)!; // 主家がさらに従っていれば、その上に従う
    if (L !== C.lord) C.lord = L;
    const pv = clanPower(s, C.id), pl = clanPower(s, L);
    // 背き: 主家の力が落ちれば離れる
    if (rand(s) < J.REBEL_BASE + (pl < pv * J.REBEL_RATIO ? J.REBEL_WEAK : 0)) {
      C.lord = null;
      (s.brokenAt ??= {})[pairKey(C.id, L)] = s.turn;
      if (!humanClan(s, L)) s.clans[L].target = C.id;
      addLog(s, `${C.name}家が${s.clans[L].name}家に背いた。`, 'info', mine(L));
      if (L === s.player) chron(s, `${C.name}家が背いた`);
      continue;
    }
    // 鞍替え: 主家の倍の力を持つ隣国があれば、そちらへ付く
    const alt = [...neighbors(s, C.id)].filter((n) => n !== L && s.clans[n]?.alive && !lordOf(s, n) && n !== R.IKKI_CLAN && n !== 'ashikaga' && !vassalsOf(s, C.id).length && clanPower(s, n) * lordMerit(s, n) >= pl * lordMerit(s, L) * J.SWITCH_RATIO); // 第44段: 当主の腕も見る
    if (alt.length && rand(s) < J.SWITCH_P) {
      const n = alt.sort((x, y) => clanPower(s, y) * lordMerit(s, y) - clanPower(s, x) * lordMerit(s, x))[0];
      C.lord = n; C.lordSince = s.turn;
      if (!humanClan(s, L)) s.clans[L].target = C.id;
      addLog(s, `${C.name}家が${s.clans[L].name}家を離れ、${s.clans[n].name}家に従った（鞍替え）。`, 'info', mine(L) || n === s.player);
      if (n === s.player) chron(s, `${C.name}家が当家に付いた`);
      continue;
    }
    // 取り込み: 長く従った家を、AIの主家は家中に取り込む（遊び手は降伏勧告で）
    if (!humanClan(s, L) && C.id !== s.player && s.turn - (C.lordSince ?? s.turn) >= J.ABSORB_AFTER && rand(s) < J.ABSORB_P) {
      addLog(s, `${C.name}家は${s.clans[L].name}家の家中に取り込まれた。`, 'info', mine(L));
      absorb(s, L, C.id);
    }
  }
}
