// 知らせの列（SPEC_v3 8章・PLAN_v3 第1段）。いま出ている知らせ（say・report）を閉じるまで待たせるものを、一つの列に積む。
// 出す順は一か所で決める: 月の報告 → 場面 → 次の誘い。同じ種類は一つにまとめる（報告は行を足す・場面は続けて流す・誘いは先に来たものから）。
// いまの行いの結果（say）は列に入れず、列より先に出ている。
import type { Beat } from '../data/story_toshiie';
export type Say = { who?: string; line?: string; text: string; hold?: boolean; offer?: boolean; kake?: unknown };
export type Pend = { k: 'report'; lines: string[] } | { k: 'beats'; beats: Beat[] } | { k: 'say'; say: Say };
const ORDER: Record<Pend['k'], number> = { report: 0, beats: 1, say: 2 };
let q: Pend[] = [];
export function clearPend() { q = []; }
export function pendHas(k: Pend['k']) { return q.some((p) => p.k === k); }
export function pendCount() { return q.length; }
export function hold(p: Pend) {
  const same = q.find((x) => x.k === p.k);
  if (same && same.k === 'report' && p.k === 'report') { same.lines = [...new Set([...same.lines, ...p.lines])]; return; }
  if (same && same.k === 'beats' && p.k === 'beats') { same.beats = [...same.beats, ...p.beats]; return; }
  q.push(p); q.sort((a, b) => ORDER[a.k] - ORDER[b.k]);
}
// 列の頭を取り出す（無ければ null）
export function takeNext(): Pend | null { return q.shift() ?? null; }
// 月の報告だけを先に取り出す（閉じずに次の行いをしようとした時）
export function takeReport(): string[] | null { const i = q.findIndex((p) => p.k === 'report'); if (i < 0) return null; const p = q.splice(i, 1)[0] as { lines: string[] }; return p.lines; }
