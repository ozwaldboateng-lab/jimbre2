// 大寺（第37段）: 大名ではなく、城を持つ寺。自ら攻めはしないが、僧兵が籠もり、焼けば仏法の敵と謗られる
import type { Shu } from './shushi';
export type TeraId = 'hieizan' | 'koyasan' | 'negoro';
export interface TeraDef { name: string; sect: Shu; sohei: number; gold: number; guns?: number; blurb: string; boon: string }
export const TERA: Record<TeraId, TeraDef> = {
  hieizan: { name: '延暦寺', sect: 'tendai', sohei: 4000, gold: 15000, blurb: '比叡山。天台の総本山で、僧兵を抱え、京の金貸し（土倉）を握る。朝廷とも深い。', boon: '天台の濃い城の治安' },
  koyasan: { name: '高野山', sect: 'shingon', sohei: 3000, gold: 6000, blurb: '真言の聖地、金剛峯寺。諸大名の菩提所が並び、攻める者は少ない。', boon: '真言の濃い城の治安' },
  negoro: { name: '根来寺', sect: 'shingon', sohei: 2500, gold: 5000, guns: 500, blurb: '紀伊の真言の大寺。根来衆は鉄砲に長け、傭兵として諸家に雇われる。', boon: '真言の濃い城の治安・根来衆を雇える' },
};
export const TERA_IDS = Object.keys(TERA) as TeraId[];
// シナリオの始めにもう焼かれている寺: [寺, 焼いた年, 焼いた家の名]
export const TERA_BURNED: Record<string, [TeraId, number, string][]> = {
  '1572': [['hieizan', 1571, '織田']],
  '1582': [['hieizan', 1571, '織田']],
  '1600': [['hieizan', 1571, '織田'], ['negoro', 1585, '羽柴']],
};
