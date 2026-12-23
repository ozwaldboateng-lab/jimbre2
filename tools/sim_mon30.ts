// 第30段: 合戦の盤面の城攻め。いろいろな城を、城兵の2倍・3倍・5倍の軍勢で盤面のAIどうしに攻めさせ、勝ち負け・損害・門の数を出す
// 使い方（AUTO=1 で自動の城攻め）: npx esbuild tools/sim_mon30.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_mon30.mjs && node <作業用>/sim_mon30.mjs
import { newGame } from '../src/engine/setup';
import { createTactical } from '../src/engine/tactical';
import { autoResolve } from '../src/engine/tacticalAI';
import { battle } from '../src/engine/combat';
import { NEIGHBORS } from '../src/engine/map';
import { occupancy, hostile } from '../src/engine/state';
import { formArmy } from '../src/engine/ops';
for (const mult of (process.env.MULT ?? '2,3,5').split(',').map(Number)) {
  const st: Record<string, number> = { 攻め手: 0, 守り手: 0, 持ち越し: 0, 寄せ手の損害: 0, 城方の損害: 0 };
  let n = 0, gates = 0, onGate = 0;
  for (const seed of [1, 2]) {
    const base: any = newGame('takeda', 'normal', seed);
    const cs = base.castles.filter((c: any) => c.owner && c.garrison >= 800).slice(0, 30);
    for (const c of cs) {
      const s: any = structuredClone(base);
      s.seed = seed * 1000 + c.i;
      const foe = s.castles.find((x: any) => x.owner && x.owner !== c.owner && hostile(s, x.owner, c.owner)); /* 攻め手の家と、その城の武将 */
      const main = foe && (Object.values(s.generals) as any[]).find((g: any) => g.clan === foe.owner && g.status === 'free' && g.lea >= 55);
      if (!main) continue;
      const occ = occupancy(s);
      const hex = NEIGHBORS[c.hex].find((j) => !occ.has(j));
      if (hex === undefined) continue;
      const a: any = formArmy(s, foe.owner, foe, main.id, 1000, hex);
      if (!a) continue;
      a.troops = Math.round(s.castles[c.i].garrison * mult); a.morale = 1; a.cannon = 0;
      if (process.env.AUTO) { /* 自動の城攻め（AIどうし・盤面なし） */
        const g0 = s.castles[c.i].garrison, a0 = a.troops; n++;
        const r = battle(s, a, { kind: 'castle', hex: c.hex, castle: c.i }, false);
        st[r.outcome === '攻撃側の勝利' ? '攻め手' : r.outcome === '守備側の勝利' ? '守り手' : '持ち越し']++;
        st.寄せ手の損害 += a0 - r.aEnd; st.城方の損害 += g0 - r.dEnd; continue;
      }
      const tac = createTactical(s, a, { kind: 'castle', hex: c.hex, castle: c.i }, null, []);
      n++; gates += Object.keys(tac.gates).length; onGate += tac.units.filter((u) => u.side === 'D' && tac.tiles[u.tile] === 'G').length;
      const t0: Record<number, number> = {}; for (const u of tac.units) t0[u.id] = u.troops;
      autoResolve(tac, s);
      if (process.env.LOG && n === +process.env.LOG) console.log(tac.reason, '\n' + tac.log.join('\n'));
      if (process.env.REASON) st['理由:' + tac.reason] = (st['理由:' + tac.reason] ?? 0) + 1;
      st[tac.over === 'A' ? '攻め手' : tac.over === 'D' ? '守り手' : '持ち越し']++;
      for (const u of tac.units) st[u.side === 'A' ? '寄せ手の損害' : '城方の損害'] += (t0[u.id] ?? 0) - u.troops;
    }
  }
  if (process.env.REASON) console.log(st);
  console.log(`城兵の${mult}倍で${n}回: 攻め手の勝ち${st.攻め手} 守り手の勝ち${st.守り手} 持ち越し${st.持ち越し} ／ 損害 寄せ手${st.寄せ手の損害}・城方${st.城方の損害} ／ 門の数${(gates / n).toFixed(1)} 門の上の城兵${(onGate / n).toFixed(1)}`);
}
