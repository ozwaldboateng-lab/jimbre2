// 武将として遊ぶの画面: 城下の一枚絵・行ける所・人の一覧・言葉の窓・日記。旅は日本地図の上を部隊の移動と同じように進む
import * as GK from '../engine/gekoku';
import * as ZU from '../engine/zessenUse';
import * as ZSN from '../engine/zessen';
import * as IKK from '../engine/ikikata';
import * as ONK from '../engine/ongaeshi';
import * as KSH from '../engine/kishitsu';
import { govCastle, isGov } from '../engine/joshu';
import { SCENE_ART } from '../data/sceneArt';
import { MINATO_ART } from '../data/scenes';
import { runClanAI } from '../engine/ai';
import { endTurn } from '../engine/game';
import * as H from '../engine/hero';
import * as IC from '../engine/ichidai';
import { HEXES, PROVINCES } from '../engine/map';
import { MapView } from './render';
import { carryHero, nextStory, storyDue, storyJump } from '../engine/story2';
import { calendarStep, frozen } from '../engine/story5';
import * as M from '../engine/maeda';
import * as T from '../engine/trade';
import * as CR from '../engine/career';
import * as SN from '../engine/shunin';
import * as FKS from '../engine/fukushin';
import * as HS from '../engine/homenshin';
import * as HJ from '../engine/homenjin';
import * as HY from '../engine/hhyojo';
import * as YKM from '../engine/yakume';
import * as KC from '../engine/kachu';
import * as KB from '../engine/kubi';
import * as RHN from '../engine/rihan';
import * as TRI from '../engine/toritsugi';
import * as KN from '../engine/kuni';
import * as HT from '../engine/hitto';
import * as ATM from '../engine/atome';
import * as RHY from '../engine/ryohyojo';
import * as SH from '../engine/ryoshin';
import { onLabel } from '../engine/on';
import * as RP from '../engine/roninplay';
import * as KS from '../engine/kashin';
import * as HC from '../engine/heroCastle';
import * as KOU from '../engine/kouryaku';
import * as HA from '../engine/heroArmy';
import * as FR from '../engine/fronts';
import * as MB from '../engine/meibutsu';
import * as PL from '../engine/plot';
import * as FA from '../engine/family';
import * as SK from '../engine/skill';
import * as MH from '../engine/myhyojo';
import * as YR from '../engine/yari';
import * as RY from '../engine/ryoshu';
import * as YO from '../engine/yorioya';
import * as BP from '../engine/banplay';
import * as BN from '../engine/ban';
import * as MS from '../engine/meisei';
import * as SA from '../engine/sasoi';
import * as GG from '../engine/gungi';
import { openBan } from './ban';
import * as SB from '../engine/storyBan';
import { attackTargets, reachable } from '../engine/move';
import type { Beat } from '../data/story_toshiie';
import * as NQ from './notice';
import * as AZ from '../engine/azukari';
import * as SP from '../engine/shinpuku';
import * as RK from '../engine/roninkake';
import * as KK from '../engine/kumikake';
import * as TK from '../engine/tosyukake';
import { PORTRAITS } from '../data/portraits';
import { STORY_PORTRAITS } from '../data/portraits_story';
import * as R from '../engine/rules';
import { rankName, bugyoOf, bugyoSlots, bugyoCoef, canBugyo, domainCastles, lordKey, roleOf, isBugyo, setBugyo } from '../engine/ranks';
import * as LD from '../engine/ladder';
import * as TB from '../engine/taba';
import * as RAI from '../engine/raikyaku';
import * as RYK from '../engine/ryo';
import { newGame } from '../engine/setup';
import { SCENARIOS } from '../data/scenarios';
import { castleAt, castleKoku, clanCastles, clanName, garrisonMax } from '../engine/state';
import type { GameState, General } from '../engine/types';
import * as MC from './machi';
import * as EN from './entry';
import type { Cat } from './entry';
import * as TH from '../engine/tehodoki';
import { castleCom } from '../engine/money';
import * as SY from '../engine/shikumi'; // 物語の開ける表（第10段）
import * as NJ from '../engine/najimi'; // 親しみやすさ（第23段）

const KEY = 'sengoku-hero-auto';
const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const ART = (k: string) => SCENE_ART[k] ?? (k === 'minato' ? MINATO_ART : undefined);
const BG: Record<string, string> = { town: 'ichi', tojo: 'zashiki_day', yashiki: 'zashiki_night', chaya: 'chashitsu', ichi: 'ichi', dojo: 'jinmaku', tera: 'hondo', tabi: 'yukimichi', nanban: 'minato', fushin: 'ishigaki', teisatsu: 'tsukiyo', choryaku: 'zashiki_night', kenkin: 'zashiki_day', kenjo: 'zashiki_day', tsukaiban: 'yukimichi', monomi: 'tsukiyo', toyo: 'zashiki_night', joban: 'ishigaki', negaeri: 'zashiki_night', month: 'tsukiyo' };

type Face = (id: string | null | undefined, w: number) => string;
let s: GameState | null = null;
try { Object.defineProperty(window, "__hero", { get: () => s, configurable: true }); } catch { /* 試験用。なくても動く */ }
try { (window as unknown as { __heroRender?: () => void }).__heroRender = () => { save(); render(); }; } catch { /* 試験用 */ }
let face: Face = () => '';
let onQuit: () => void = () => {};
let root: HTMLElement | null = null;
let pane: 'spots' | 'yashiki' | 'tabi' | 'diary' | 'akinai' | 'shiro' | 'homen' = 'spots';
let bg = 'town';
let say: { who?: string; line?: string; text: string; hold?: boolean; offer?: boolean; kake?: RK.Kake } | null = null; // hold: セリフの窓（押すと閉じる）。offer: 主命を承るか断るか
let ryoMsg = ''; // 領の窓に出す、さっきの指図の首尾
let tabaMsg = '';
let pMsg = ''; // 人の札の窓の中に出す結果（方面の人事）
let hySel: string | null = null; // 方面の評定: 役目を命じる与力を選んだところ（第26段）
let jinMsg = ''; // 方面の陣立て: 下知する部隊を選んだところ・さっきの結果
let kachuSel: string | null = null, kachuMsg = ''; // 家中の窓: 推す者を選んだところ・さっきの結果
let tabaDraft: Record<number, string> | null = null; // 割り当ての評定で選びかけの担当（決定まで） // 割り当ての評定の窓に出す、さっきの割り振りの首尾
let offerMsg = ''; // 誘いの窓に出す、さっきの返事の首尾
let gekoSeen = -1; // 訴えの窓を開いた月
let dlg: { kind: 'person'; id: string } | { kind: 'bld'; id: MC.Bld } | { kind: 'cat'; id: Cat } | { kind: 'ryo'; id?: number } | { kind: 'dojo' | 'tera' | 'offers' | 'ronko' | 'gungi' | 'taba' | 'shutsujin' | 'negai' | 'rihan' | 'fk' | 'jin' | 'ken' | 'kachu' | 'atome' | 'gekoku' | 'yaku' | 'wagami' | 'hhyo' } | { kind: 'fkjo'; id: string } | null = null;
let leadOpt: HA.LeadOpt = {}; // 出陣の窓で選んでいる中身
let machiB: Record<MC.Bld, string[]> | null = null;
let tehKey: string | null = null, tehNew: string[] = []; // 手ほどき: いま押した行いの印・新しく済んだ目標の知らせ // 城下の町: 建物ごとの行動（描くたびに作り直す）
let ronkoAlloc: Record<string, number> = {}; // 論功行賞で配る手柄 // 画面に立ち上げる窓（会う相手・道場・寺）
// 知らせを閉じるまで待たせる、月の報告・場面・次の誘いは、一つの列（ui/notice.ts）に積む
 // セリフの窓を閉じるまで待たせる、月の報告と出世の場面
let busy = false;
let report: string[] | null = null;
let mapCanvas: HTMLCanvasElement | null = null;
let view: MapView | null = null;
let heroImg: HTMLImageElement | null = null;
let recenter = true; // 地図を主人公のマスへ寄せ直すか（旅を始めたとき・進んだとき）
// 物語の利家は、家督のあと壮年の顔に
const midAge = (st: GameState) => SY.inStory(st) && (st.hero!.storyDone ?? []).includes('katoku') && !!STORY_PORTRAITS.toshiie_mid;
const oldAge = (st: GameState) => midAge(st) && (st.hero!.storyDone ?? []).includes('ryo4') && !!STORY_PORTRAITS.toshiie_old;
const myFace = (st: GameState, w: number) => oldAge(st) ? `<img class="face" src="${STORY_PORTRAITS.toshiie_old}" width="${w}" height="${Math.round(w * 1.25)}" alt="">` : midAge(st) ? `<img class="face" src="${STORY_PORTRAITS.toshiie_mid}" width="${w}" height="${Math.round(w * 1.25)}" alt="">` : face(st.hero!.id, w);
const mapMode = (st: GameState) => pane === 'tabi' || (!!st.hero!.field && !H.inArmy(st));

export function heroSaved(): boolean { try { return !!localStorage.getItem(KEY); } catch { return false; } }
// 合戦の采配の既定: 自ら（自動テストの間は任せる）
function cmdDefault(st: GameState) { YKM.migrateYakume(st); KC.migrateKachu(st); RYK.migrateKura(st); if (st.hero && st.hero.selfCommand === undefined) { let ask = true; try { ask = !navigator.webdriver || localStorage.getItem('sengoku-herobattle') === 'ask'; } catch { /* 続ける */ } st.hero.selfCommand = ask; } }
function save() { try { if (s) { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem('sengoku-last', 'hero'); } } catch { /* 保存できなくても続ける */ } }

// 入り口: 主人公を選ぶ画面から
// 武将として遊ぶ: タイトルの時代選び（大名と同じ画面）で時代を選んだあと、仕える家と武将を選ぶ画面から。戻るとタイトルの時代選びへ
let eraBack: (() => void) | null = null;
export function openHeroAt(f: Face, quit: () => void, scen: string, back: () => void) { openHero(f, quit); eraBack = back; pickScen = scen; pickClan = null; renderPick(); }
export function openHero(f: Face, quit: () => void) {
  face = withStory(f); onQuit = quit;
  mount();
  s = null; pane = 'spots'; say = null; report = null; NQ.clearPend();
  renderPick();
}
// 続きから（タイトルの「続きから」からも）
function contHero() { try { s = JSON.parse(localStorage.getItem(KEY)!); } catch { s = null; } if (s) { cmdDefault(s); s.hero!.hex ??= s.castles[s.hero!.town].hex; bg = 'town'; pane = 'spots'; recenter = true; say = { text: `${s.castles[s.hero!.town].name}の城下に戻った。` }; if (SY.opens(s, 'ryoshuStay') && !s.hero!.over && s.hero!.mode === 'ryoshu' && maybeRyoshu(s)) return; render(); runStory(); }}
export function resumeHero(f: Face, quit: () => void) { openHero(f, quit); contHero(); }
// タイトルの「続きから」に出す名: 武将・木下藤吉郎（織田家・侍大将） 1562年3月。利家の物語の中なら「物語」
export function heroSaveLabel(): string | null {
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GameState | null; if (!x?.hero) return null; const g = x.generals[x.hero.id]; return `${SY.inStory(x) ? '物語「残り火」' : '武将'}・${g.name}（${g.clan ? `${clanName(x, g.clan)}家・${R.RANK_NAME[g.rank]}` : '浪人'}） ${x.year}年${x.month}月`; } catch { return null; }
}
let storyLink: (() => void) | null = null; // 時代選びの「はじめての方は利家の物語から」（app.ts が渡す）
export function setStoryLink(f: () => void) { storyLink = f; }
function mount() {
  if (!document.getElementById('hero-style')) { const st = document.createElement('style'); st.id = 'hero-style'; st.textContent = CSS + MC.MACHI_CSS; document.head.appendChild(st); }
  root = document.getElementById('hero');
  if (!root) { root = document.createElement('div'); root.id = 'hero'; document.body.appendChild(root); root.addEventListener('click', onClick); root.addEventListener('change', (e) => { const el = e.target as HTMLSelectElement; if (el?.dataset?.h === 'sho-sel' && tabaDraft) { tabaDraft[+el.dataset.id!] = el.value; tabaMsg = ''; render(); } }); window.matchMedia('(max-width:820px)').addEventListener('change', () => { if (root && !root.hidden && s) render(); }); } // 町の並び（横長・縦長）を画面の幅で切り替える
  root.hidden = false;
}
function close() { if (root) root.hidden = true; onQuit(); }

// ───────── 主人公を選ぶ: 年代 → 家（または浪人） → 武将 ─────────
let pickState: GameState | null = null, pickScen = '', pickClan: string | null = null; // pickClan: 家の id か 'ronin'
const pickReady = () => { if (!pickState || pickState.scenario !== pickScen) { let st = newGame('oda', 'normal', undefined, pickScen); if (!st.clans.oda?.alive) { const big = Object.values(st.clans).filter((c) => c.alive && clanCastles(st, c.id).length).sort((a, b) => clanCastles(st, b.id).length - clanCastles(st, a.id).length)[0]; st = newGame(big.id, 'normal', undefined, pickScen); } pickState = st; } return pickState; };
const candOf = (st: GameState, clan: string) => Object.values(st.generals).filter((g) => (clan === 'ronin' ? !g.clan && g.status === 'ronin' : g.clan === clan && st.clans[clan].leader !== g.id) && g.status !== 'young' && g.status !== 'dead' && g.status !== 'captive' && !g.ikki)
  .sort((a, b) => a.rank - b.rank || (b.bra + b.int + b.lea + b.cha) - (a.bra + a.int + a.lea + a.cha));
function renderPick() {
  const top = `<div class="hr-top"><button class="hr-btn ghost" data-h="${pickScen ? 'pback' : 'quit'}">${pickScen ? '← 戻る' : '← タイトルへ'}</button><span class="hr-tag">武将として遊ぶ</span></div>`;
  const cont = heroSaved() ? '<div class="hr-cont"><button class="hr-btn primary" data-h="continue">続きから</button></div>' : '';
  if (!pickScen) { // 年代
    const guide = storyLink ? '<button class="hr-card hr-guide" data-h="tostory"><b>はじめての方は、物語「前田利家 ― 残り火」から</b><span class="hr-st">荒子の浪人から加賀百万石まで、利家の一生を追いながら、町・主命・槍働き・家・城・領主の遊び方を章ごとに覚える。</span></button>' : '';
    root!.innerHTML = `<div class="hr-pick">${top}${guide}<h2>どの時代に生きるか</h2><p class="hr-lede">大名の家は大名（AI）が動かす。あなたは家臣の一人（または浪人）として城下を歩き、主命を果たし、人と交わって出世を目指す。謀反・出奔・仕官・旗揚げもできる。1か月は上旬・中旬・下旬の3旬。1旬に一つ行う。</p>${cont}
      <div class="hr-grid">${[...SCENARIOS].sort((a, b) => a.year - b.year).map((x) => `<button class="hr-card hr-era" data-h="pscen" data-id="${x.id}"><b>${esc(x.title)}</b><span>${x.year}年${x.month}月</span><span class="hr-st">${esc(x.lede)}</span></button>`).join('')}</div></div>`;
    return;
  }
  const st = pickReady(), sc = SCENARIOS.find((x) => x.id === pickScen)!;
  if (!pickClan) { // 家
    const cs = Object.values(st.clans).filter((c) => c.alive && clanCastles(st, c.id).length && candOf(st, c.id).length).sort((a, b) => clanCastles(st, b.id).length - clanCastles(st, a.id).length);
    const ronin = candOf(st, 'ronin').length;
    root!.innerHTML = `<div class="hr-pick">${top}<h2>${esc(sc.title)} ― どの家に仕えるか</h2><p class="hr-lede">${esc(sc.lede)}</p>
      <div class="hr-grid hr-clans">${cs.map((c) => { const L = c.leader ? st.generals[c.leader] : null; return `<button class="hr-card hr-clan" data-h="pclan" data-id="${c.id}"><span class="hr-cbar" style="background:${c.color}"></span>${L ? face(L.id, 64) : ''}<b>${esc(c.name)}家</b><span>当主 ${esc(L?.name ?? '―')}</span><span class="hr-st">${clanCastles(st, c.id).length}城・家臣${candOf(st, c.id).length}人</span></button>`; }).join('')}
      ${ronin ? `<button class="hr-card hr-clan" data-h="pclan" data-id="ronin"><span class="hr-cbar" style="background:#777"></span><b>浪人として</b><span>主を持たない</span><span class="hr-st">陣借り・仕官・旗揚げから（${ronin}人）</span></button>` : ''}</div></div>`;
    return;
  }
  const gs = candOf(st, pickClan);
  root!.innerHTML = `<div class="hr-pick">${top}<h2>${esc(sc.title)} ― ${pickClan === 'ronin' ? '浪人' : `${esc(clanName(st, pickClan))}家の家臣`}</h2><p class="hr-lede">${pickClan === 'ronin' ? '主を持たない身から始める。陣借りで名を上げて仕官するか、配下を集めて国衆の城で旗揚げする。' : '始めの身分によって、家を構えた所・城を預かった所から始まる（宿老は城持ちから）。'}</p>
    <div class="hr-grid">${gs.map((g) => { const mk = SK.masterSkill(g); return `<button class="hr-card" data-h="pick" data-id="${g.id}">${face(g.id, 96) || `<span class="hr-noface">${esc(g.name.slice(0, 2))}</span>`}
      <b>${esc(g.name)}</b><span>${g.clan ? R.RANK_NAME[g.rank] : '浪人'}・${st.year - (g.born ?? st.year - 30)}歳${mk ? `・${SK.SKILL_NAME[mk]}の名人` : ''}</span><span class="hr-st">武${g.bra} 知${g.int} 統${g.lea} 魅${g.cha}</span></button>`; }).join('')}</div></div>`;
}

// 物語（前田利家 ― 残り火）の第一幕から、1560年の世界の武将で遊ぶへ引き継ぐ
export function openHeroWith(f: Face, quit: () => void, st: GameState, first: { who?: string; line?: string; text: string }) {
  face = withStory(f); onQuit = quit;
  mount();
  s = st; pane = 'spots'; bg = 'town'; report = null; NQ.clearPend(); recenter = true; say = first; cmdDefault(st);
  save(); render();
  runStory();
}
// ───────── 本体 ─────────
function begin(id: string) {
  s = pickState ?? newGame('oda', 'normal', undefined, '1560');
  pickState = null; pickScen = ''; pickClan = null;
  const gov = s.castles.find((c) => c.governor === id)?.i ?? null; // 城主だった城（startHero で外す前に）
  const ronin = !s.generals[id].clan;
  H.startHero(s, id); cmdDefault(s);
  if (ronin) { s.hero!.career = { steps: [], ronin: s.turn }; s.hero!.title = '浪人'; s.hero!.favor = 0; } // 浪人から始める
  const start = CR.startCareer(s, gov);
  for (const x of start) H.note(s, x);
  if (!ronin) for (const x of SN.shuninStart(s, s.hero!.fuchu)) H.note(s, x); // 城を持って始めた: 始まりの場面（主君・同輩・入城）と一年の目当て
  bg = 'town'; pane = 'spots';
  const me = H.heroOf(s)!, L = H.lordOf(s), town = s.castles[s.hero!.town].name;
  const line = !L ? '' : me.rank === 0 ? `${me.name}。そなたを頼りにしておる。主命は登城して受けよ。` : me.rank === 1 ? `${me.name}か。${town}の城下で励め。主命は登城して受けよ。` : `${me.name}か。この${town}の城下で励め。主命は登城して受けよ。`;
  if (!ronin && CR.hasStep(s, 'shiro')) { save(); if (maybeRyoshu(s)) return; }
  say = ronin ? { text: `${me.name}は浪人として、${town}の城下に立った。陣借りや用心棒で名を上げ、大名の城下で仕官を願うか、配下を集めて旗揚げする。` } : { who: L?.id, line, text: `${me.name}（${R.RANK_NAME[me.rank]}）として、${town}の城下に立った。${start.length ? start.join('。') + '。' : ''}` };
  save(); render();
}
function render() {
  if (!s || !root) return;
  TH.storyKit(s); // 利家の物語の支度（一度だけ）
  { const v = RAI.visitOf(s); if (v && (!say || (!say.hold && !say.offer)) && !dlg && !report && !NQ.pendHas('report')) say = { who: v.gid, line: RAI.visitLine(s, v), text: RAI.visitText(s, v), hold: true, offer: true }; } // 来客は答えるまで待っている（場面のあとも窓を出し直す）
  const st = s, Hh = st.hero!, me = H.heroOf(st)!, c = st.castles[Hh.town];
  if (Hh.merc && me.clan) Hh.merc = undefined; // 古い保存: 陣借りの印が仕官のあとも残っていた（町の地図に戻れない）
  const townArt = !H.inArmy(st) && bg === 'town' && !Hh.field ? ({ ichijodani: SCENE_ART.story_fuchu, nanao: SCENE_ART.story_nanao, kanazawa: SCENE_ART.story_kanazawa, toyama_c: SCENE_ART.story_moriyama } as Record<string, string | undefined>)[c.id] : undefined; // 物語で治める城（府中・七尾）は、その城の絵
  const spotsOut = pane === 'spots' || machiable(st) ? spotsHtml(st) : '';
  machiB = machiable(st) ? MC.split(spotsOut) : null;
  // 町の表示で、場面のある行動（主命の普請・偵察・献上など）の結果は、その場面の絵を添えて町の上に出す（町の絵が場面の代わりになったので）
  const sayArt = machiB && say && !dlg && bg !== 'town' && BG[bg] ? ART(BG[bg]) : undefined;
  const art = townArt && (Hh.fuchu === Hh.town || (Hh.ryo ?? []).includes(Hh.town)) ? townArt : ART(H.inArmy(st) ? 'jinmaku' : BG[bg] ?? 'ichi');
  root.innerHTML = `<div class="hr-main">
    ${headHtml(st)}${machiB ? '' : stripsHtml(st)}
    <div class="hr-body">
      <section class="hr-scene${mapMode(st) ? ' map' : ''}${machiB ? ' machi' : ''}" style="${art && !mapMode(st) && !machiB ? `background-image:url(${art})` : ''}">
        ${mapMode(st) ? '<div id="hr-mapslot"></div>' : ''}
        <div class="hr-town">${H.inArmy(st) ? (() => { const a = H.inArmy(st)!; return `<b>${esc(st.generals[a.main]?.name ?? '')}の陣中</b><span>${esc(castleAt(st, a.hex)?.name ?? PROVINCES[HEXES[a.hex].p].name + 'の野')}・兵${a.troops.toLocaleString('ja-JP')}・士気${a.morale.toFixed(2)}</span>`; })() : Hh.field ? `<b>${esc(PROVINCES[HEXES[Hh.hex].p].name)}の野</b><span>旅の途中</span>` : `<b>${esc(c.name)}の城下</b><span>${c.owner ? `${esc(clanName(st, c.owner))}家の城` : '国人の城'}${c.owner && c.owner !== me.clan ? '（他国）' : ''}</span>`}</div>
        ${machiB ? MC.machiHtml(machiB, machiView(st), RP.isRonin(st), !!say?.hold || !!dlg || !!report, tehMarks(st).bld) : ''}
        ${dlg && !report ? dlgHtml(st) : ''}
        ${say && !dlg ? `<div class="hr-say${mapMode(st) ? ' mini' : ''}${sayArt ? ' scene' : machiB && !say.hold ? ' machi' : ''}${say.hold && !say.offer ? ' hold' : ''}"${sayArt && !say.offer ? ' data-h="scene-close"' : say.hold && !say.offer ? ' data-h="say-close"' : ''}>${sayArt ? `<div class="hr-sayart" style="background-image:url(${sayArt})"></div>` : ''}${say.kake?.length ? kakeHtml(st, say.kake) : ''}${say.who && say.line ? `<div class="hr-who">${face(say.who, 128) || ''}<div><b>${esc(st.generals[say.who]?.name ?? '')}</b><p>「${esc(say.line)}」</p></div></div>` : ''}<p class="hr-text">${esc(say.text)}</p>${say.offer ? hyojoHtml(st) : say.hold || sayArt ? '<span class="hr-close">▼ 押して閉じる</span>' : ''}</div>` : ''}
      </section>
      <aside class="hr-side">
        <nav class="hr-tabs">${(['spots', 'yashiki', 'tabi'] as const).filter((k) => !(machiB && k === 'yashiki')).map((k) => `<button class="${pane === k ? 'on' : ''}" data-h="pane" data-id="${k}">${{ spots: '城下', yashiki: '屋敷', tabi: '旅' }[k]}</button>`).join('')}</nav>
        <div class="hr-pane">${pane === 'spots' ? (machiB ? MC.sideHtml(machiB, meInfo(st) + kuniInfo(st), asobiHtml(st) + tehHtml(st) + stripsHtml(st)) : asobiHtml(st) + tehHtml(st) + listHtml(st, spotsOut)) : pane === 'yashiki' ? peopleHtml(st) : pane === 'tabi' ? travelHtml(st) : pane === 'akinai' ? tradeHtml(st) : pane === 'shiro' ? castleHtml(st) : pane === 'homen' ? homenHtml(st) : diaryHtml(st)}</div>
      </aside>
    </div>
    ${report ? `<div class="hr-modal"><div class="hr-report"><h3>${Hh.over && SY.opens(st, 'lifesum') ? '一生の締め' : `${st.year}年${st.month}月を迎えた`}</h3><ul>${report.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${Hh.over && SY.opens(st, 'family') && FA.heirSon(st) ? `<button class="hr-btn primary" data-h="succeed">${esc(FA.heirSon(st)!.name)}が家を継いで続ける</button> ` : ''}<button class="hr-btn${Hh.over && FA.heirSon(st) ? '' : ' primary'}" data-h="report-ok">${Hh.over ? '閉じる' : '城下へ'}</button></div></div>` : ''}
    ${busy ? '<div class="hr-modal"><div class="hr-busy">諸国の動き……</div></div>' : ''}
  </div>`;
  if (mapMode(st)) attachMap(st);
}
// 地図: 一度作ったキャンバスを使い回し、描き直すたびに差し込む
function attachMap(st: GameState) {
  const slot = document.getElementById('hr-mapslot');
  if (!slot) return;
  if (!mapCanvas) { mapCanvas = document.createElement('canvas'); mapCanvas.className = 'hr-map'; }
  slot.appendChild(mapCanvas);
  if (!view) { view = new MapView(mapCanvas); view.onHexClick = (hex) => onHex(hex); }
  view.state = st;
  view.resize();
  const Hh = st.hero!;
  const ld = HA.leading(st);
  view.sel = ld ? { army: ld.id, hex: ld.hex, reach: busy ? null : reachable(st, ld), targets: busy ? [] : attackTargets(st, ld) } : { army: null, hex: null, reach: busy ? null : H.heroReach(st), targets: [] };
  const dest = Hh.dest !== null && Hh.dest !== undefined ? Hh.dest : null;
  view.marks = dest !== null ? { hexes: [dest], arrows: [[Hh.hex, dest]] } : null; // 点滅する輪は行き先に
  const src = oldAge(st) ? STORY_PORTRAITS.toshiie_old : midAge(st) ? STORY_PORTRAITS.toshiie_mid : PORTRAITS[Hh.id];
  if (src) { if (!heroImg || heroImg.dataset.id !== src.slice(-24)) { heroImg = new Image(); heroImg.dataset.id = src.slice(-24); heroImg.src = src; } view.heroMark = { hex: Hh.hex, img: heroImg }; }
  else { view.heroMark = null; view.marks = { hexes: [Hh.hex, ...(dest !== null ? [dest] : [])], arrows: view.marks?.arrows ?? [] }; } // 顔がなければ輪で
  if (recenter) { view.centerOn(Hh.hex, Math.min(2.2, Math.max(1.3, view.w / 520))); recenter = false; }
  view.redraw();
}
function onHex(hex: number) {
  if (!s || busy || report) return;
  if (hex === s.hero!.hex) { const c = castleAt(s, hex); say = { text: c ? `ここは${c.name}の城下。` : 'ここで足を止めている。' }; render(); return; }
  recenter = true;
  if (HA.leading(s)) { void act(() => HA.commandHex(s!, hex), 'tabi'); return; }
  void act(() => H.moveTo(s!, hex), 'tabi').then(() => { if (root && window.innerWidth <= 820) root.scrollTo({ top: 0 }); }); // 狭い画面では地図へ戻す
}
// 城下の町（建物）で見せる時: 町にいて、陣中・旅の途中・総大将・陣借りでない時
const townish = (st: GameState) => !st.hero!.over && !st.hero!.field && !H.inArmy(st) && !HA.leading(st) && !st.hero!.merc && !mapMode(st);
const machiable = (st: GameState) => MC.machiOn() && townish(st);
// 右の欄（町の表示）: 自分のこと。顔・名・家と身分・歳・主君・寄親/寄子・家臣、功績（次の身分まで）・体力・主君との親しさ・名声のつまみ
const bar = (v: number, max: number, cls = '') => `<span class="hr-bar${cls}"><i style="width:${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100)).toFixed(0)}%"></i></span>`;
function meInfo(st: GameState) {
  const Hh = st.hero!, me = H.heroOf(st)!, L = H.lordOf(st), ronin = RP.isRonin(st);
  const age = me.born ? `${st.year - me.born}歳` : '';
  const next = me.clan && me.rank > 0 ? R.MERIT_AT[me.rank - 1] : null;
  const yo = YO.needsYori(st) ? YO.yoriOf(st) : null, yoLost = YO.needsYori(st) && !yo && Hh.yorioya ? st.generals[Hh.yorioya] : null, yk = YO.yorikoOf(st), rs = KS.retainersOf(st), cap = KS.capOf(st);
  const sks = (Object.keys(SK.SKILL_NAME) as SK.SkillKey[]).filter((k) => SK.expOf(st, k) > 0).map((k) => `${SK.SKILL_NAME[k]}${SK.lv(st, k)}`).join('・');
  const fd = ronin ? MS.fudaOf(st) : [];
  const hp = SK.hpOf(st), hpm = SK.hpMax(st);
  const rows: [string, string][] = [
    ...(L && L.id !== me.id ? [['主君', `${esc(L.name)}${KSH.lordKishitsu(st) ? `（${KSH.KISHI_NAME[KSH.lordKishitsu(st)!]}）` : ''}`] as [string, string]] : []),
    ...(L && L.id !== me.id && KSH.kishitsuLine(st) ? [['気質', esc(KSH.kishitsuLine(st))] as [string, string]] : []), // 評定の役目の向き・取り立ての物差し・疑い（kishitsu.ts）
    ...(yo ? [['寄親', `${esc(yo.name)}（親しさ${Hh.rel[yo.id] ?? 0}）`] as [string, string]] : yoLost ? [['寄親', `${esc(yoLost.name)}を失った（月が変わると新しい寄親が付く）`] as [string, string]] : []),
    ...(yk.length ? [['寄子', yk.map((g) => esc(g.name)).join('・')] as [string, string]] : []),
    ...(cap || rs.length ? [['家臣', `${rs.length}／${cap}人`] as [string, string]] : []),
    ...(next !== null ? [['功績', `${Math.round(me.merit)}／${next}（${R.RANK_NAME[me.rank - 1]}まで）${bar(me.merit, next)}`] as [string, string]] : me.clan ? [['功績', `${Math.round(me.merit)}`] as [string, string]] : []),
    ['体力', `${SK.isSick(st) ? '<b style="color:#d26a5c">病</b> ' : ''}${hp}／${hpm}${bar(hp, hpm, hp <= SK.HP.TIRED ? ' low' : ' hp')}`],
    ...(L && L.id !== me.id ? [['主君との親しさ', `${Hh.favor}${bar(Hh.favor, 100)}`] as [string, string]] : []),
    ...(SY.opens(st, 'ikikata') ? [['生き方', esc(IKK.ikiLine(st))] as [string, string]] : []), // 生き方の名（ikikata.ts）
    ...([['名声', `${Hh.fame ?? 0}${fd.length ? `・札${fd.map((x) => `「${esc(x.name)}」`).join('')}` : ''}`] as [string, string]]),
    ...(sks ? [['技能', sks] as [string, string]] : []),
    ...(KB.kubichoOf(st).length ? [['首帳', KB.kubichoOf(st).slice(-4).reverse().map((k) => `${esc(k.name)}（${KB.KUBI_NAME[k.grade]}）`).join('・') + (KB.kubichoOf(st).length > 4 ? `ほか${KB.kubichoOf(st).length - 4}` : '')] as [string, string]] : []), // 討ち取った名のある将
  ];
  return `<h4 class="hr-sub">わが身</h4><div class="hr-me">${myFace(st, 72)}<div><b>${esc(me.name)}</b><span>${me.clan ? `${esc(clanName(st, me.clan))}家・${SY.opens(st, 'ladder') ? LD.tierName(st) : R.RANK_NAME[me.rank]}` : '浪人'}${Hh.title ? `・${esc(Hh.title)}` : ''}${age ? `・${age}` : ''}</span><span>武${me.bra}・知${me.int}・統${me.lea}・魅${me.cha}</span><span>家の蔵${Hh.gold.toLocaleString('ja-JP')}貫・進物${Hh.goods}</span></div></div><dl class="hr-kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
// 右の欄（町の表示）: いる国のこと。この城（持ち主・城主・石高・城兵・治安・商業・城の種類）と、同じ国の城の持ち主
function kuniInfo(st: GameState) {
  const c = st.castles[st.hero!.town], pv = PROVINCES[HEXES[c.hex].p];
  const gov = c.governor ? st.generals[c.governor] : null;
  const owner = (x: typeof c) => (x.owner ? `${esc(clanName(st, x.owner))}家` : '国衆');
  const rows: [string, string][] = [
    ['持ち主', owner(c)], ...(gov ? [['城主', esc(gov.name)] as [string, string]] : []),
    ['石高', `${castleKoku(c).toFixed(1)}万石`], ['城兵', `${Math.round(c.garrison).toLocaleString('ja-JP')}`],
    ['治安', `${Math.round(c.chian)}${bar(c.chian, 100)}`], ['商業', `月${Math.round(castleCom(c)).toLocaleString('ja-JP')}貫`],
    ['城', `${R.CASTLE_KIND[c.kind ?? 'hira'].name}`],
  ];
  const cs = st.castles.filter((x) => PROVINCES[HEXES[x.hex].p] === pv);
  return `<h4 class="hr-sub">${esc(pv.name)}・${esc(c.name)}</h4><dl class="hr-kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${cs.length > 1 ? `<ul class="hr-kuni">${cs.map((x) => `<li class="${x.i === c.i ? 'here' : ''}"><span>${esc(x.name)}</span><em>${owner(x)}・${castleKoku(x).toFixed(1)}万石</em></li>`).join('')}</ul>` : ''}`;
}
// ───────── 画面上部（大名プレイと同じ作り）: 印・名と日付・数字・札（政・戦・人・暮らし）・休む ─────────
// 札は四つ（PLAN_v3 第9段・SPEC 9章）。中身は行いの置き場所の表（ui/entry.ts）から拾う。使えない札は暗くし、押すと理由を一行で出す
const CAT_NAME: Record<Cat, string> = { sei: '政', sen: '戦', hito: '人', kurashi: '暮らし' };
const CAT_SUB: Record<Cat, string> = { sei: '役目と領の窓', sen: '出陣・論功行賞・地図', hito: '家中・人材・調略', kurashi: '商い・技能・家族・名物と茶会・記録' };
function catWhy(st: GameState, k: Cat): string | null {
  const me = H.heroOf(st)!, Hh = st.hero!, ronin = RP.isRonin(st) || !me.clan;
  if (Hh.over) return k === 'kurashi' ? null : 'この一生は終わった。';
  if (k === 'sei') return RYK.domainCastles(st).length || YKM.yakumeOf(st).length || TB.tabaOn(st) ? null : ronin ? '浪人には役目がない（仕えると、主家の評定で役目を受ける）。' : '役目を受けるか、城を預かると使える。';
  if (k === 'sen') return ronin ? '浪人には率いる軍勢がない（陣借りは城下・旅の一覧から）。' : null;
  return null; // 人（家中・人材・調略）と暮らしはいつでも開ける
}
// 大名の画面（領・方面）へ戻れるか: 城下の「領へ戻る」と、上部の帯の札で同じ条件
const ryoBackOk = (st: GameState) => !!(SY.opens(st, 'ryoshu') && (SY.inStory(st) || CR.hasStep(st, 'shiro')) && toRyoshuUI && !H.inArmy(st) && !HA.leading(st) && H.heroOf(st)!.clan && !st.hero!.over);
function headHtml(st: GameState) {
  const Hh = st.hero!, me = H.heroOf(st)!;
  const stat = (k: string, v: string) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const hp = SK.hpOf(st);
  const stats = [
    `<div class="clan-chip">${me.clan ? `<span class="swatch" style="background:${st.clans[me.clan]?.color ?? '#888'}"></span>${esc(clanName(st, me.clan))}家` : '浪人'}</div>`,
    stat('金', `${Hh.gold.toLocaleString('ja-JP')}貫`),
    stat('名声', `${Hh.fame ?? 0}`), stat('体力', `${SK.isSick(st) ? '<b style="color:#d26a5c">病</b> ' : ''}${hp}／${SK.hpMax(st)}`),
    ...(me.clan ? [stat('率いる兵', `${H.heiCap(st).toLocaleString('ja-JP')}まで`)] : []),
    ...(Hh.ie ? [stat(SY.inStory(st) ? '荒子衆' : '手勢', `${Hh.ie.shu}`)] : []),
  ].join('');
  const tm = tehMarks(st);
  const cats = (Object.keys(CAT_NAME) as Cat[]).map((k) => { const w = catWhy(st, k); return `<button type="button" class="plaque${w ? ' off' : ''}${!w && tm.cat.has(k) ? ' teh' : ''}" data-h="cat" data-id="${k}" title="${esc(w ?? CAT_NAME[k])}">${CAT_NAME[k]}</button>`; }).join('');
  const camp = H.inArmy(st) && !HA.leading(st);
  return `<header class="bar hr-head"><div class="brand"><button type="button" class="seal" data-h="quit" title="保存してタイトルへ">陣</button><div class="brand-text hr-id"><div class="title"><b>${esc(me.name)}</b><span>${me.clan ? `${clanName(st, me.clan)}家・${SY.opens(st, 'ladder') ? LD.tierName(st) : R.RANK_NAME[me.rank]}` : '浪人'}${Hh.title ? `・${esc(Hh.title)}` : ''}</span></div><div class="date hr-date">${H.JUN_NAME[Math.min(2, Hh.jun)]}<small>${st.year}年${st.month}月</small></div></div></div>
    <dl class="stats hr-stats">${stats}</dl>
    <nav class="cmds">${cats}${ryoBackOk(st) && st.hero!.mode === 'ryoshu' ? `<button type="button" class="plaque hr-ryoback" data-h="ryo-back" title="大名の画面へ戻る">${CR.hasStep(st, 'homen') ? '方面へ' : '領へ'}<span class="hr-rb-l">戻る</span></button>` : ''}<button type="button" class="seal-btn" data-h="${camp ? 'campwait' : 'rest'}" ${Hh.over ? 'disabled' : ''} title="1旬を過ごす">${camp ? '陣中で過ごす' : '休む'}</button></nav></header>`;
}
// 小役（命の束）の行: 誰が何に当たっているか。自分で当たる小役には「自ら当たる」
function tabaLine(st: GameState) {
  const T = TB.tabaOf(st), me = st.hero!.id;
  const items = (T?.items ?? []).filter((x) => x.ok === undefined);
  const rows = items.map((x) => { const self = x.who === me, w = self ? '自分' : esc(st.generals[x.who ?? '']?.name ?? '（未定）'); return `${esc(TB.shoText(st, x))}→${w}${x.halt ? '（中断）' : ''}${self ? ` <button class="hr-btn sm" data-h="sho-self" data-id="${x.id}" ${x.selfAt === st.turn ? 'disabled title="今月の分は当たった"' : ''}>自ら当たる</button>` : ''}`; });
  return `<div class="hr-quest"><b>小役</b> ${rows.length ? rows.join('・') : 'なし'}${rows.length ? ` <button class="hr-btn sm" data-h="taba-open">割り振る</button> <em>${T?.fixed !== undefined && T.fixed >= T.turn ? '決定済み' : '未決定'}</em>` : LD.tierOf(st) >= 4 || (!MH.canHold(st) && MH.orderable(st).length) ? ' <button class="hr-btn sm" data-h="taba-open">割り振る</button>' : ''}${YKM.yakumeOf(st).length ? ' <button class="hr-btn sm ghost" data-h="yaku-open">役目の一覧</button>' : ''}<span>${T?.rep.length ? `首尾${T.rep.length}件を次の評定で申し上げる。` : ''}上旬の評定で受ける（よそにいれば代参）。首尾は月の終わりに届く</span></div>`;
}
// 目標・寄親/寄子・主命・領地の帯（町の表示では右の欄の上に）
function stripsHtml(st: GameState) {
  const Hh = st.hero!, q = Hh.quest, L = H.lordOf(st);
  return `${Hh.fuchu !== undefined ? `<div class="hr-quest"><b>${!SY.inStory(st) ? '領地' : (Hh.storyDone ?? []).includes('ryo') ? '領国' : '府中'}</b> ${esc(M.fuchuText(st))}</div>` : ''}
    ${SY.opens(st, 'ladder') && !Hh.over ? `<div class="hr-quest"><b>目標</b> ${esc(CR.goalText(st))}</div>` : TH.chapOf(st) && !Hh.over ? (() => { const n = nextStory(st); return `<div class="hr-quest"><b>物語</b> ${TH.CHAP_NAME[TH.chapOf(st)!]}${n ? `<span>次の場面は${esc(n.when)}</span>` : ''}</div>`; })() : ''}
    ${YO.needsYori(st) && !Hh.over ? yoriLine(st) : ''}${YO.needsYoriko(st) && !Hh.over ? yorikoLine(st) : ''}${TB.tabaOn(st) && !Hh.over ? tabaLine(st) : ''}
    <div class="hr-quest">${q ? `<b>主命</b> ${esc(H.QUEST_NAME[q.kind])}：${esc(H.questText(st, q))} <span>${q.done >= q.need ? `<em>果たした。${H.viaYori(st) ? `寄親の${esc(YO.yoriOf(st)!.name)}に報告せよ` : '登城して報告せよ'}</em>` : `期日まで${Math.max(0, q.until - st.turn)}か月`}</span>` : `<b>主命</b> なし。${H.viaYori(st) ? `寄親の${esc(YO.yoriOf(st)!.name)}から受ける（屋敷の一覧の先頭の寄親から「命を仰ぐ」。よそにいれば使いを出して。月に一度）。` : L ? `主君${esc(L.name)}は${esc(st.castles[L.loc].name)}にいる。登城すれば主命を受けられる。` : ''}`}</div>`;
}
// 札を押した: 窓を開く。政は城を預かっていれば領の窓（役目の帯を上に）
function onCat(st: GameState, k: Cat) {
  const w = catWhy(st, k);
  if (w) { say = { text: `${CAT_NAME[k]}: ${w}` }; dlg = null; render(); return; }
  if (k === 'sei' && RYK.domainCastles(st).length) { dlg = { kind: 'ryo' }; ryoMsg = ''; say = null; render(); showDlg(); return; } // どこにいても領の窓（城の政はここ一本）
  dlg = { kind: 'cat', id: k }; say = null; render(); showDlg();
}
// 一覧のボタン（札の窓は、行いの置き場所の表で札の行いを拾う）
const pieces = (st: GameState) => [...spotsHtml(st).matchAll(/<button[\s\S]*?<\/button>/g)].map((m) => m[0]);
// 一覧の表示（町を使わない時）: 町の建物と同じ段に分けて並べる（今月の用件が先）
const LIST_ORDER: MC.Bld[] = ['youken', 'shiro', 'ie', 'buke', 'dojo', 'tera', 'chaya', 'ichi', 'nanban', 'kaido', 'mura'];
function listHtml(st: GameState, html: string) {
  if (!townish(st) || RP.isRonin(st)) return html;
  const b = MC.split(html);
  return LIST_ORDER.filter((k) => b[k].length).map((k) => `<h4 class="hr-sub hr-lsub">${k === 'youken' ? '今月の用件' : esc(k === 'ie' ? MC.ieName(false) : MC.BLD_NAME[k])}</h4>${b[k].join('')}`).join('');
}
// 役目の帯（政の窓と領の窓の上）: 役目の一覧・割り振り・自分の評定
function yakuStrip(st: GameState) {
  const n = YKM.yakumeOf(st).length, taba = TB.tabaOn(st) && (LD.tierOf(st) >= 4 || !!TB.tabaOf(st)?.items.length || (!MH.canHold(st) && MH.orderable(st).length > 0));
  if (!n && !taba) return '';
  return `<div class="hr-dacts hr-yakustrip"><b>役目</b>${n ? `<button class="hr-btn sm" data-h="yaku-open">役目の一覧（${n}）</button>` : ''}${taba ? '<button class="hr-btn sm" data-h="taba-open"><i class="hr-mk sashi">指図</i>割り振る</button>' : ''}</div>`;
}
const spot = (h: string, id: string, b: string, sp: string, why: string | null = null, main = false) => `<button class="hr-spot${main ? ' main' : ''}" data-h="${h}"${id ? ` data-id="${id}"` : ''} ${why ? `disabled title="${esc(why)}"` : ''}><b>${b}</b><span>${sp}</span></button>`;
// 段ごとの主な遊び（SPEC 12章）: 一覧の真ん中の札。段の遊びと、いまできる一番の行いへの入口
const ASOBI: { name: string; sub: string; keys: string[]; cat?: Cat }[] = [
  { name: '腕と名を売る', sub: '旅・道場破り・野盗退治・陣借りで名を上げ、仕える家を自分で選ぶ', keys: ['jingari', 'shikan', 'offers', 'dojoyaburi', 'nobushi', 'nozoku', 'yojinbo', 'pane:tabi'] },
  { name: '槍働き', sub: '持ち場を守り、首級を挙げる。寄親の目と同輩との張り合い', keys: ['work', 'join', 'proxy'], cat: 'sen' },
  { name: '小勢を率いる', sub: '組を動かし、配下を抱える。扶持の払いと推挙待ち', keys: ['work', 'join', 'kakae', 'fk-open'], cat: 'hito' },
  { name: '合戦で一手を率いる', sub: '主君に直に仕え、寄子を率いる。評定での立場', keys: ['gungi-open', 'jin-open', 'lead', 'negai-open', 'join', 'work'], cat: 'sen' },
  { name: '自分の城と評定', sub: '役目を振る側に回る。守りと内政の釣り合い', keys: ['ryo-open', 'pane:shiro', 'taba-open'], cat: 'sei' },
  { name: '国を固め、評定で物を言う', sub: '国衆の仕置きと献策。宿老の席次', keys: ['ryo-open', 'ken-open', 'taba-open'], cat: 'sei' },
  { name: '任された戦線を戦う', sub: '預かり物で戦い、取次で降らせる。与力が動かない悩み', keys: ['pane:homen', 'jin-open', 'lead', 'ryo-open'], cat: 'sen' },
  { name: '家中を動かす', sub: '評定を仕切り、人事に口を出し、跡目に立ち会う', keys: ['kachu-open', 'taba-open', 'ryo-open'], cat: 'hito' },
];
function asobiHtml(st: GameState) {
  if (st.hero!.over || !SY.opens(st, 'ladder')) return ''; // 利家の物語では手ほどきの欄が真ん中
  const tier = RP.isRonin(st) || !H.heroOf(st)!.clan ? 0 : Math.min(7, LD.tierOf(st)), A = ASOBI[tier];
  const ps = pieces(st), hit = A.keys.map((k) => ps.find((x) => EN.keyOf(x) === k && !/\sdisabled\b/.test(x))).find((x) => x);
  const go = hit ? hit.replace(/class="hr-spot[^"]*"/, 'class="hr-spot main"') : A.cat ? `<button class="hr-spot" data-h="cat" data-id="${A.cat}"><b>${CAT_NAME[A.cat]}の札を開く</b><span>${CAT_SUB[A.cat]}</span></button>` : '';
  return `<div class="hr-asobi"><h4>${esc(LD.TIER_NAME[tier])}の主な遊び ― ${A.name}</h4><p>${A.sub}</p>${go}</div>`;
}
// 札の窓（政・戦・人・暮らし）
function catWin(st: GameState, k: Cat) {
  const me = H.heroOf(st)!, Hh = st.hero!, ronin = RP.isRonin(st) || !me.clan, ps = pieces(st);
  let body = '';
  if (k === 'sei') {
    const xs = EN.ofCat(ps, 'sei').filter((x) => EN.keyOf(x) !== 'taba-open');
    body = yakuStrip(st) + EN.markUp(spot('ryo-open', '', '領の窓', '城ごとの指図（開発・商業・見回り）。方面軍団長は方面の城すべて', RYK.domainCastles(st).length ? null : '城を預かると使える。', true)) + EN.markUp(xs.join(''));
  } else if (k === 'sen') {
    const xs = EN.ofCat(ps, 'sen');
    body = (CR.homenOf(st) ? spot('pane', 'homen', '方面', '方面の目標・陣立て・与力', null, true) : '') + (xs.join('') || '<p class="hr-none">いま軍勢についてできることはない。攻略の主命を受けると、軍勢を率いて出陣できる。</p>') + spot('pane', 'tabi', '地図', '日本地図で軍勢と城を見る。旅の行き先もここで選ぶ');
  } else if (k === 'hito') {
    const rows = KC.kachuOf(st), fk = FKS.fkOn(st) ? FKS.fukushinOf(st).filter((g) => !rows.some((r) => r.g.id === g.id)) : [];
    const nK = rows.filter((r) => r.origin === 'kakae').length, nT = rows.length - nK;
    const fkW = st.hero!.field || H.inArmy(st) ? '陣中・旅の間は人を召し抱えられない' : null;
    const fkB = `<button class="hr-spot main" data-h="fk-open" ${fkW ? `disabled title="${esc(fkW)}"` : ''}><b>人材</b><span>${esc(fkW ?? '召し抱え・登用・引き抜き・推挙を一つの窓で。一人に札一つ')}</span></button>`;
    const more = EN.ofCat(ps, 'hito').filter((x) => EN.keyOf(x) !== 'fk-open');
    const person = (g: General, sub: string) => `<button class="hr-person hr-meet" data-h="meet" data-id="${g.id}">${face(g.id, 44) || `<span class="hr-noface sm">${esc(g.name.slice(0, 1))}</span>`}<div class="hr-pi"><b>${esc(g.name)}</b><span>${sub}</span></div></button>`;
    const nt = (g: General) => { const x = KC.netamiName(g); return x ? `・${x}` : ''; };
    const meibo = rows.length || fk.length ? `<h4 class="hr-sub">家中の名簿 ― 抱えた${nK}人（家臣の枠${KS.capOf(st)}）・付けられた${nT}人</h4><p class="hr-dsub">抱えた者は自分が扶持を出し、親しさだけで動く。付けられた者（寄子・与力・国衆）は主家が扶持を出し、心服（親しさと主家への恩。国衆は国の治め方）で動く。心服が低いと小役を渋る。城や恩賞を一人に与えると、同じ由来の者が妬む（茶会で戻る）。親しさが友（${KC.KACHU.FRIEND}）からは腹心。</p>` + rows.map((r) => person(r.g, `${r.yobi}（${KC.ORIGIN_NAME[r.origin]}）・${esc(r.tachiba)}・${r.origin === 'tsuke' ? `心服${r.shin}・` : ''}親しさ${r.rel}${r.fukushin ? '・腹心' : ''}${nt(r.g)}・武${r.g.bra} 知${r.g.int} 統${r.g.lea} 魅${r.g.cha}`)).join('') + fk.map((g) => person(g, `腹心（主家の直参）・${esc(KC.tachibaOf(st, g))}・親しさ${st.hero!.rel[g.id] ?? 0}・恩${Math.round(g.on ?? 50)}`)).join('') : '';
    const chorW = ronin ? '浪人には主家がない。' : !SY.opens(st, 'plot') ? '物語の中では使えない。' : me.rank > 2 ? '足軽大将になると使える（主家との縁・謀反の支度）。' : null;
    const chor = EN.ofCat(ps, 'hito').filter((x) => ['secret', 'rihan-open', 'pane:homen'].includes(EN.keyOf(x) ?? ''));
    const homenB = chor.some((x) => EN.keyOf(x) === 'pane:homen') ? '' : spot('pane', 'homen', '主家との縁', '方面の目標・謀反の備え・出奔', chorW);
    const chorH = `<h4 class="hr-sub">調略の窓 ― 離反工作・取次・謀反の備え・密告</h4>${chor.join('')}${homenB}`;
    body = fkB + more.filter((x) => !chor.includes(x)).join('') + chorH + meibo;
  } else {
    const trW = Hh.field || H.inArmy(st) ? '旅や陣中では商えない。' : T.canTrade(st, st.castles[Hh.town]) ? null : 'この町では商えない（商いのできる町で）。';
    const xs = EN.ofCat(ps, 'kurashi').filter((x) => EN.keyOf(x) !== 'pane:akinai');
    body = spot('pane', 'akinai', '商い', '特産を仕入れ、荷を売る。儲けは家の蔵に', trW, !trW) + spot('me', '', '技能と身の上', '技能・体力・気質・生き方の名を見る') + spot('pane', 'yashiki', '家族と人', '妻子・跡継ぎ・知り人に会う', Hh.field || H.inArmy(st) ? '旅や陣中では会えない。' : null) + EN.markUp(xs.join('')) + spot('pane', 'diary', '記録', 'これまでの日記');
  }
  return `<div class="hr-dlg hr-bldwin"><div class="hr-bldart" style="background-image:url(${ART(k === 'sen' ? 'jinmaku' : k === 'kurashi' ? 'ichi' : 'zashiki_day') ?? ''})"><h4>${CAT_NAME[k]}<small>${CAT_SUB[k]}</small></h4></div><div class="hr-bldbody">${EN.markUp(body)}</div><div class="hr-bldfoot"><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`;
}
// ───────── 手ほどき（前田利家の物語の中だけ） ─────────
const TEH_KEY = 'sengoku-teh';
const tehOn = () => { try { return localStorage.getItem(TEH_KEY) !== 'off'; } catch { return true; } };
function tehSet(on: boolean) { try { localStorage.setItem(TEH_KEY, on ? 'on' : 'off'); } catch { /* 続ける */ } }
const TEH_NOW = new Set(['q-pick', 'q-accept', 'gungi-open', 'ryo-back', 'myhyo', 'meet', 'taba-open', 'sho-sel', 'ken-open', 'negai-open', 'visit-ans']); // 窓を開くだけの行い（act を通らない）は押した時に記録
function tehRecord(st: GameState) { if (!tehKey) return; TH.did(st, tehKey); tehKey = null; const n = TH.sync(st); if (n.length) { tehNew = n; for (const x of n) H.note(st, x); } }
function tehHtml(st: GameState) {
  const gs = TH.goalsOf(st); if (!gs) return '';
  if (!tehOn()) return '<p class="hr-note"><button class="hr-btn ghost sm" data-h="teh-on">手ほどきを出す</button></p>';
  const left = gs.list.filter((x) => !x.done).length;
  return `<div class="hr-teh"><h4 class="hr-sub">手ほどき ― ${TH.CHAP_NAME[gs.chap]}<span>${left ? `あと${left}` : 'すべて済んだ'}</span></h4>${tehNew.length ? `<p class="hr-tehnew">${tehNew.map(esc).join('<br>')}</p>` : ''}<ul>${gs.list.map(({ g, done }) => `<li class="${done ? 'done' : ''}"><b>${done ? '✓' : '・'} ${esc(g.label)}</b>${done ? '' : `<span>${esc(g.hint)}</span>`}</li>`).join('')}</ul><button class="hr-btn ghost sm" data-h="teh-off">手ほどきを消す</button></div>`;
}
const tehMarks = (st: GameState) => (tehOn() ? TH.marks(st) : { bld: new Set<string>(), cat: new Set<string>() });
// 顔: 武将の顔がなければ、物語の人物の顔（奥村永福・村井長頼など、利家の物語で家臣になる人）
const withStory = (f: Face): Face => (id, w) => f(id, w) || (id && STORY_PORTRAITS[id] ? `<img class="face" src="${STORY_PORTRAITS[id]}" width="${w}" height="${Math.round(w * 1.25)}" alt="">` : '');
// 町の見た目: スマホか・城の大きさ（15万石以上は天守の城）・自分の屋敷（家の格。浪人は長屋）・冬（十二月〜二月は雪）
const narrow = () => window.matchMedia('(max-width:820px)').matches;
function machiView(st: GameState): MC.MachiView {
  const c = st.castles[st.hero!.town], k = st.hero!.ie ? MB.kakuOf(st) : 1;
  return { sp: narrow(), castle: castleKoku(c) >= 15 ? 'l' : 's', ie: RP.isRonin(st) ? 'nagaya' : k >= 4 ? 'l' : k >= 2 ? 'm' : 's', snow: st.month === 12 || st.month <= 2 };
}
// 建物の窓: 一覧から振り分けたボタンに、道場・寺の稽古、武家屋敷の顔ぶれ、自分の屋敷の家のことを添える
function bldWin(st: GameState, id: MC.Bld) {
  const b = machiB ?? MC.split(spotsHtml(st)), ronin = RP.isRonin(st);
  let xs = [...(b[id] ?? [])];
  const strip = (h: string) => h.replace(/^<div class="hr-dlg">/, '').replace(/<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる<\/button><\/div>$/, '');
  if ((id === 'dojo' || id === 'tera') && CR.heroPlay(st) && !ronin) { const keep = dlg; dlg = { kind: id }; const inner = strip(dlgHtml0(st)); dlg = keep; xs = xs.map((x) => (x.includes(`data-h="spot" data-id="${id}"`) ? inner.replace(/^<h4[\s\S]*?<\/h4>/, '') : x)); }
  if (id === 'buke') xs = xs.map((x) => (x.includes('data-h="spot" data-id="yashiki"') ? peopleHtml(st, true) : x));
  const VERB: Record<string, string> = { chaya: '旅人の話を聞く', ichi: '進物を買う', dojo: '稽古する', tera: '学問する', nanban: '南蛮の品を見る', tabi: '旅に出る' }; // 窓の中では、場所の名でなく、することを書く
  xs = xs.map((x) => x.replace(/(data-h="spot" data-id="(\w+)"[^>]*><b>)[^<]*(<\/b>)/, (m, a, k, b) => (VERB[k] ? a + VERB[k] + b : m)));
  const house = houseHtml(st); // 茶会は屋敷の一つだけ（整理 6）
  if (id === 'ie') xs.push(house || skillNote(st), ...(peopleHtml(st).match(/<p class="hr-note"><b>(?:配下|家臣)[\s\S]*?<\/p>/g) ?? [])); // 家のこと・配下・家臣
  const name = id === 'ie' ? MC.ieName(ronin) : MC.BLD_NAME[id];
  const art = ART(MC.bldArt(id, st.month, ronin)) ?? '';
  const res = say && !say.hold ? `<div class="hr-bldres">${say.text.split('\n').map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : '';
  return `<div class="hr-dlg hr-bldwin"><div class="hr-bldart" style="${art ? `background-image:url(${art})` : ''}"><h4>${id === 'shiro' ? esc(st.castles[st.hero!.town].name) : name}<small>${esc(st.castles[st.hero!.town].name.replace(/城$/, ''))}の城下</small></h4></div>${res}<div class="hr-bldbody">${xs.join('') || '<p class="hr-none">いまここでできることはない。</p>'}</div><div class="hr-bldfoot"><button class="hr-btn hr-dclose" data-h="dlg-close">町へ戻る</button></div></div>`;
}
// 出陣の道（整理 7）: 自分で率いる・主君に願い出る・城下の軍勢に加わる。できないものは理由つき
function jinOpts(st: GameState): { key: 'lead' | 'negai' | 'join'; label: string; why: string | null }[] {
  const me = H.heroOf(st)!;
  const lead = me.rank > 1 ? '侍大将になってから' : HA.canLead(st, HA.leadFrom(st)[0]?.i);
  const negai = !SY.opens(st, 'negai') ? '物語の中では願い出られない' : HA.negaiBlock(st);
  const join = st.hero!.field ? '城下にいる時だけ' : H.armiesHere(st).length ? null : 'この城下に味方の軍勢がいない';
  return [{ key: 'lead', label: '率いる', why: lead }, { key: 'negai', label: '願い出る', why: negai }, { key: 'join', label: '陣に加わる', why: join }];
}
// 一覧のかけら（印と理由は markUp で足す）
const spotsHtml = (st: GameState) => EN.markUp(spotsRaw(st));
// 槍の名手の名乗り（陣中・率いている間）: 旬は使わない
const nanoriBtn = (st: GameState) => YR.nanoriBlock(st) ? '' : `<button class="hr-spot${YR.nanoriOf(st) ? '' : ' main'}" data-h="nanori"><b>${YR.nanoriOf(st) ? '名乗りを取り下げる' : '名乗りを上げる'}</b><span>${YR.nanoriOf(st) ? '名乗りを上げている。次の合戦で名のある敵将に一騎討ちを申し込む' : `槍の名手として、次の合戦で名のある敵将に一騎討ちを申し込む（勝てば名声+${YR.NANORI.FAME}、退けば名声−${YR.NANORI.BACK}）`}</span></button>`;
function spotsRaw(st: GameState) {
  if (st.hero!.over) return `<p class="hr-note">${esc(st.hero!.over)}</p>${ichidaiHtml(st)}<button class="hr-spot main" data-h="quit"><b>タイトルへ</b><span>この遊びは終わった</span></button>`;
  const rn = roninSpots(st); if (rn !== null) return rn;
  const ld = HA.leading(st);
  const cmdBtn = H.heroOf(st)!.rank > 2 && !HA.leading(st) ? '<p class="hr-note">足軽組頭は一兵として戦う（自分の部隊を率いる立場ではないので、合戦は任せる）。</p>' : `<button class="hr-spot" data-h="selfcmd"><b>合戦の采配: ${st.hero!.selfCommand ? '自ら' : '任せる'}</b><span>${st.hero!.selfCommand ? '合戦の画面で自分の隊（総大将なら軍勢の全部隊）を動かす。押すと任せる' : '合戦はAIに任せる。押すと自ら采配する'}</span></button>`;
  if (ld) return `${nanoriBtn(st)}${YO.ronkoOf(st) ? `<button class="hr-spot main" data-h="ronko"><b>論功行賞を行う</b><span>${esc(YO.ronkoOf(st)!.foe)}との合戦の手柄${YO.ronkoOf(st)!.pool}を、寄子・家臣に配る（来月まで）</span></button>` : ''}<p class="hr-note">総大将として軍勢（兵${ld.troops.toLocaleString('ja-JP')}・士気${ld.morale.toFixed(2)}・残りの足${ld.mp}）を率いている。地図で行き先を押せば進み、敵の城か軍勢を押せば出陣を命じる（月の終わりに合戦）。${st.hero!.order !== undefined ? `出陣先: ${esc(castleAt(st, st.hero!.order)?.name ?? '敵の軍勢')}` : ''}</p>${(() => { const m = (st.hero as unknown as { march?: HA.March }).march; const tg = HA.leadTargets(st); if (!m) return tg.length ? `<p class="hr-note"><b>目当てがない。</b>${tg.map((x) => `<button class="hr-btn sm" data-h="march" data-id="to:${x.hex}">${esc(x.label)}へ</button>`).join('')}</p>` : ''; const name = m.castle !== undefined ? st.castles[m.castle].name : 'その軍勢'; return `<p class="hr-note"><b>目当て: ${esc(name)}</b>（${m.auto ? (m.stop ? '進軍を止めている' : '月の終わりごとに自動で進み、着けば攻めかかる') : '地図で動かす'}）　${m.auto && !m.stop ? '<button class="hr-btn sm" data-h="march" data-id="stop:">止める</button>' : '<button class="hr-btn sm" data-h="march" data-id="go:">自動で進む</button>'}${m.auto ? '<button class="hr-btn sm" data-h="march" data-id="manual:">地図で動かす</button>' : ''}${tg.filter((x) => x.castle !== m.castle || x.army !== m.army).map((x) => `<button class="hr-btn sm" data-h="march" data-id="to:${x.hex}">目当てを${esc(x.label)}に</button>`).join('')}</p>`; })()}
    ${st.hero!.order !== undefined ? `<p class="hr-note"><b>出陣を命じてある</b>（${esc(castleAt(st, st.hero!.order)?.name ?? '敵の軍勢')}）。陣中で過ごせば、月の終わりに合戦となる。</p>` : st.hero!.quest?.kind === 'kouryaku' && st.hero!.quest.done >= st.hero!.quest.need ? `<p class="hr-note"><b>主命を果たした</b>（${esc(st.castles[st.hero!.quest.castle].name)}は落ちた）。軍勢を解き、主君の城へ登城して報告すれば褒美が出る。</p><button class="hr-spot main" data-h="disband"><b>軍勢を解いて報告へ</b><span>兵は近くの城へ、手勢は家へ戻す（1旬）。そのあと主君の城へ</span></button>` : ld.routed ? (() => { const hc = HA.homeCastle(st); return `<p class="hr-note"><b>軍勢が崩れている</b>（士気${ld.morale.toFixed(2)}）。合戦に敗れ、士気が0.5に戻るまで攻めかかれない。自家の城では月に0.15ずつ戻るが、敵地では下がる。</p>${hc && hc.hex !== ld.hex ? `<button class="hr-spot main" data-h="retreat"><b>${esc(hc.name)}へ引き上げる</b><span>いちばん近い自家の城へ退いて立て直す（1旬）</span></button>` : ''}`; })() : st.hero!.quest?.kind === 'kouryaku' ? (() => { const qc = st.castles[st.hero!.quest!.castle], adj = attackTargets(st, ld).some((x) => x.hex === qc.hex); return `<button class="hr-spot main" data-h="advance" data-id="${qc.i}"><b>${adj ? `${esc(qc.name)}を攻める` : `${esc(qc.name)}へ進む`}</b><span>${adj ? '隣まで来た。出陣を命じる（月の終わりに合戦）' : '攻略の城へ、今月の足の分だけ近づく'}</span></button>`; })() : ''}
    ${GG.targetCastle(st) ? (() => { const w = GG.gungiBlock(st); return `<button class="hr-spot main" data-h="gungi-open" ${w ? 'disabled' : ''}><b>軍議を開く</b><span>${w ? esc(w) : `${esc(GG.targetCastle(st)!.name)}の攻め方を決める（力攻め・兵糧攻め・調略・夜討ち。1旬・月に一度）${st.hero!.hyoro ? '。いま兵糧攻めで囲んでいる' : ''}`}</span></button>`; })() : ''}
    <button class="hr-spot" data-h="pane" data-id="tabi"><b>地図で軍勢を動かす</b><span>行き先・出陣先を選ぶ</span></button>${cmdBtn}
    ${(() => { const w = HA.heroAshiBlock(st); return `<button class="hr-spot" data-h="lead-ashi" ${w ? 'disabled' : ''}><b>足軽を雇う</b><span>${w ? esc(w) : `${HA.heroAshiRoom(st).toLocaleString('ja-JP')}人・${(HA.heroAshiRoom(st) * R.ASHI_HIRE).toLocaleString('ja-JP')}貫（自分の金から。1旬）`}</span></button>`; })()}
    ${(() => { const w = HA.heroWariBlock(st); return `<button class="hr-spot" data-h="lead-wari" ${w ? 'disabled' : ''}><b>城兵を割いて加える</b><span>${w ? esc(w) : `${HA.heroWariRoom(st).toLocaleString('ja-JP')}人（自分の城の城兵。半分は残す。1旬）`}</span></button>`; })()}
    <button class="hr-spot" data-h="rest"><b>陣中で過ごす</b><span>1旬。月の終わりに軍勢が動き、合戦が起きる</span></button>
    <button class="hr-spot dim" data-h="disband"><b>軍勢を解く</b><span>兵は近くの城へ、手勢は家へ戻す</span></button>`;
  const a = H.inArmy(st);
  if (a) return `${cmdBtn}${nanoriBtn(st)}<p class="hr-note">${esc(st.generals[a.main]?.name ?? '')}の軍勢にいる。軍勢は大名（AI）の采配で動き、合戦もこの軍勢とともに戦う（勝てば功績が入る）。</p>
    <button class="hr-spot" data-h="campwait"><b>陣中で過ごす</b><span>1旬。体を休めつつ戦を待つ（体力+${SK.HP.CAMP_REST}。いま${SK.hpOf(st)}／${SK.hpMax(st)}）</span></button>
    <button class="hr-spot" data-h="visit" data-id="${a.main}"><b>軍議に出る</b><span>主将${esc(st.generals[a.main]?.name ?? '')}を訪ねる（1旬）</span></button>
    <button class="hr-spot" data-h="pane" data-id="yashiki"><b>陣中の武将を訪ねる</b><span>同じ軍勢の顔ぶれ</span></button>
    ${SK.isSick(st) ? `<p class="hr-note" style="color:#d26a5c">病に伏している。陣中で過ごすか、陣を離れて近くの城へ下がり養生する。</p>` : ""}<button class="hr-spot${SK.isSick(st) || SK.hpOf(st) <= SK.HP.TIRED || (st.hero!.quest && st.hero!.quest.done >= st.hero!.quest.need) ? " main" : " dim"}" data-h="leavecamp"><b>陣を離れる</b><span>${esc(H.leaveCampNote(st))}</span></button>`;
  const join = H.armiesHere(st).map((x) => `<button class="hr-spot main" data-h="join" data-id="${x.id}"><b>陣に加わる</b><span>${esc(st.generals[x.main]?.name ?? '')}の軍勢（兵${x.troops.toLocaleString('ja-JP')}）${st.hero!.quest?.kind === 'shutsujin' && st.hero!.quest.army === x.id ? '・主命の軍勢' : ''}</span></button>`).join('');
  if (st.hero!.field) return join +  `<p class="hr-note">城下ではない野にいる。旅を続けるか、休むことしかできない。</p><button class="hr-spot" data-h="pane" data-id="tabi"><b>旅を続ける</b><span>地図で行き先を選ぶ</span></button><button class="hr-spot dim" data-h="rest"><b>休む</b><span>1旬を過ごす</span></button>`;
  const c = st.castles[st.hero!.town];
  const spots = H.spotsOf(st, c);
  const sick = SK.isSick(st) ? `<p class="hr-note" style="color:#d26a5c">病に伏している（あと${H.heroOf(st)!.sick}か月ほど）。休むことしかできない。</p>` : '';
  const work = H.canWork(st) ? `<button class="hr-spot main" data-h="work"><b>主命を果たす</b><span>${esc(H.QUEST_NAME[st.hero!.quest!.kind])}（1旬）</span></button>` : '';
  const desc: Record<H.Spot, string> = { tojo: `上旬の評定で主命を選ぶ・報告する${st.hero!.jun === 0 ? '（いま評定の時）' : ''}`, yashiki: '武将を訪ねて親しくなる', chaya: '噂を聞く。他国なら城の様子も', ichi: `進物を買う（${H.HERO.GOODS_COST}貫）`, dojo: SY.opens(st, 'master') ? '稽古で武勇・統率を磨く。武芸・築城・忍術の独学（一段まで）' : `稽古で武勇・統率を磨く（${H.HERO.TRAIN_COST}貫）`, tera: SY.opens(st, 'master') ? '学問で知略・魅力を磨く。弁舌・算術・茶道の独学（一段まで）' : `学問で知略・魅力を磨く（${H.HERO.TRAIN_COST}貫）`, tabi: 'ほかの城下へ', nanban: '南蛮の品と噂（試作では茶屋と同じ）' };
  const gov = M.canGovern(st) ? `<button class="hr-spot main" data-h="ryo-open" data-id="${c.i}"><b>城の政</b><span>${esc(M.fuchuText(st))}。この城に絞った領の窓（開発・商業・新田・普請・見回りなど）</span></button>` : '';
  const prx = KS.canProxy(st) ? `<button class="hr-spot" data-h="proxy"><b>家臣を遣わす</b><span>この主命（${esc(H.QUEST_NAME[st.hero!.quest!.kind])}）を家臣に任せる。来月に首尾が分かる（1旬）</span></button>` : '';
  const adv = M.canAdvice(st) ? `<button class="hr-spot" data-h="advice"><b>家中の進言</b><span>${SY.inStory(st) ? '奥村・村井' : '家老・家臣'}の話を聞いて、${SY.inStory(st) ? '前田家' : esc(CR.houseName(st))}のことを決める（月に一度・1旬）</span></button>` : '';
  const trade = T.canTrade(st, c) ? `<button class="hr-spot" data-h="pane" data-id="akinai"><b>商い</b><span>${T.buyOffer(st, c) ? `特産「${esc(T.buyOffer(st, c)!.name)}」を仕入れる。` : ''}荷を売る（荷駄 ${T.loadOf(st)}/${T.capOf(st)}）</span></button>` : '';
  const shikan = CR.lordHere(st) ? `<button class="hr-spot main" data-h="shikan"><b>仕官を願う</b><span>${esc(clanName(st, CR.lordHere(st)!))}家の当主に目通りを願う（1旬）</span></button>` : '';
  const ask = CR.canAskCastle(st) && !H.questBlock(st) ? `<button class="hr-spot main" data-h="askshiro"><b>城を願い出る</b><span>主君に城を預けてほしいと願い出る（1旬）</span></button>` : '';
  const ret = CR.canRetire(st) ? `<button class="hr-spot dim" data-h="retire"><b>${retireArm ? 'まことに隠居する' : '隠居する'}</b><span>${retireArm ? 'もう一度押すと家督を譲り、一生を締める' : '家督を譲って一生を締める（評価が出る）'}</span></button>` : '';
  const ldb = CR.heroPlay(st) && H.heroOf(st)!.clan && !HA.leading(st) ? (() => { const n = jinOpts(st).filter((o) => !o.why).length; return `<button class="hr-spot${n ? ' main' : ''}" data-h="jin-open"><b>出陣</b><span>${n ? `${jinOpts(st).filter((o) => !o.why).map((o) => o.label).join('・')}ができる` : '率いる・願い出る・陣に加わる（いまはどれもできない。窓で理由を見る）'}</span></button>`; })() : ''; // 出陣の道は一つの窓に（整理 7）
  const mo = CR.heroPlay(st) && !st.hero!.field ? MB.offerAt(st, c.id) : null;
  const mei = mo ? `<button class="hr-spot" data-h="buymei" data-id="${mo.id}" ${st.hero!.gold < mo.price ? 'disabled' : ''}><b>名物を求める: ${esc(mo.name)}（${mo.price.toLocaleString('ja-JP')}貫）</b><span>${mo.kind}の名物が売りに出ている。名声+${mo.fame}。茶会に使え、主君への献上は覚えと功績に大きく効く</span></button>` : '';
  const sc = SY.opens(st, 'plot') ? PL.secretHere(st) : null;
  const ryo = ryoBackOk(st) ? `<button class="hr-spot main" data-h="ryo-back"><b>${st.hero!.mode === 'ryoshu' ? (CR.hasStep(st, 'homen') ? '方面へ戻る' : '領へ戻る') : CR.hasStep(st, 'homen') ? '方面を治める' : '領主として治める'}</b><span>${st.hero!.mode === 'ryoshu' ? '大名の画面へ（陣立て・月を進める）。城の政は、ここの領の窓と同じ蔵・同じ手数' : '大名の画面で自分の領（城・軍勢・家臣）を治める（月刻み）。主家のことは主君が決める'}</span></button>` : '';
  const hf = CR.homenOf(st);
  const hyB = hyBtn(st);
  const homen = hf ? `<button class="hr-spot main" data-h="pane" data-id="homen"><b>方面と主家との縁</b><span>${hf.castles.length}城・${FR.frontArmies(st, hf).length}軍勢。方面の目標を見る。謀反・出奔もここで</span></button>` : SY.opens(st, 'plot') && H.heroOf(st)!.clan && !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot dim" data-h="pane" data-id="homen"><b>主家との縁</b><span>${CR.canRebel(st) === null ? '謀反を起こす・' : ''}出奔して浪人になる（他家に仕官し直せる）</span></button>` : '';
  const rk = YO.ronkoOf(st) ? `<button class="hr-spot main" data-h="ronko"><b>論功行賞を行う</b><span>${esc(YO.ronkoOf(st)!.foe)}との合戦の手柄${YO.ronkoOf(st)!.pool}を、寄子・家臣に配る（来月まで）</span></button>` : '';
  const tob = SY.opens(st, 'tobatsu') && H.heroOf(st)!.clan ? tobatsuBtns(st) : '';
  const fkB = !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot" data-h="fk-open"><b>人材（召し抱え・登用・引き抜き・推挙）</b><span>城下の浪人を召し抱え、${FKS.fkOn(st) ? '主家の城の浪人・捕虜を登用し、' : ''}他家の者を引き抜く。寄子・家臣・腹心を推挙する</span></button>` : '';
  const rihanB = SY.opens(st, 'plot') && H.heroOf(st)!.clan && H.heroOf(st)!.rank <= 2 && !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot${sc && !PL.secretBlock(st, sc) ? ' main' : ''}" data-h="rihan-open"><b>調略</b><span>${LD.tierOf(st) >= 4 ? '離反工作（敵の武将の心を主家から離す）と、' : ''}謀反の備え（家中の味方・他家との密約${sc ? `。いま${esc(clanName(st, sc))}家の当主がこの城下にいる` : ''}）</span></button>` : ''; // 調略の窓（整理 5）

  const kenB = SY.opens(st, 'kensaku') && !RHY.heroKensakuBlock(st) && !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot" data-h="ken-open"><b>評定で献策する</b><span>宿老として主家の評定で、次に攻める家・家の構えを述べる（月に一度・同輩が異を唱えることがある。通れば席次が上がる）</span></button>` : '';
  const gekoB = GK.gekokuOf(st) ? `<button class="hr-spot main" data-h="geko-open"><b>重臣たちの訴え</b><span>重臣たちが、当主に隠居を迫るよう訴え出ている（下剋上）</span></button>` : '';
  const atomeB = ATM.atomeOf(st) ? `<button class="hr-spot main" data-h="atome-open"><b>跡目の評定</b><span>主君が世を去った。家中第一の臣として、跡目の評定に臨む</span></button>` : '';
  const jo = KSH.jitaiOffer(st), jitaiB = jo ? `<button class="hr-spot dim" data-h="jitai"><b>${R.RANK_NAME[jo.rank]}への取り立てを辞退する</b><span>今月のうちなら辞退できる。身分は戻るが、慎み深いと評判になる（主君との親しさ+${KSH.JITAI.FAVOR}・名声+${KSH.JITAI.FAME}）。一年は取り立ての話が来ない</span></button>` : '';
  const henjoB = !st.hero!.field && !H.inArmy(st) && !SH.henjoBlock(st) ? SH.henjoCands(st).map((c) => `<button class="hr-spot dim" data-h="henjo" data-id="${c.i}"><b>${esc(c.name)}を主家へ返上する</b><span>加増された城を自ら返す。欲のない者と見られる（主君との親しさ+${SH.HENJO.FAVOR}・疑い−${SH.HENJO.UTAGAI}。半年に一度）</span></button>`).join('') : '';
  const kachuB = HT.isHitto(st) && !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot" data-h="kachu-open"><b>家中（第一の臣）</b><span>重臣の派閥・人事に口を出す・密告${HT.shikiru(st) ? `（${esc(HT.shikiruWhy(st)!)}、いま評定を仕切っている）` : ''}</span></button>` : '';
  return `${rk}${jitaiB}${ryo}${shikan}${work}${prx}${ldb}${hyB}${homen}${gov}${ask}${join}${adv}${sick}${trade}${mei}${tob}${rihanB}${gekoB}${atomeB}${kenB}${kachuB}${fkB}${henjoB}${spots.map((k) => `<button class="hr-spot" data-h="spot" data-id="${k}"><b>${H.SPOT_NAME[k]}</b><span>${desc[k]}</span></button>`).join('')}
    <button class="hr-spot dim" data-h="rest"><b>休む</b><span>1旬を過ごす</span></button>${ret}${(() => { const n = nextStory(st); return n ? `<button class="hr-spot" data-h="skip"><b>月日を送る</b><span>次の物語（${esc(n.when)}）まで時を跳ぶ。世の中の動きはそのまま、俸禄はまとめて</span></button>` : ''; })()}`;
}
// 浪人の城下: 陣借り・用心棒・指南・牢人衆・国衆の城（探る・旗揚げ）・仕官
// 離反工作の担い手: 自分と家臣（病・役目のない者）のうち、知略の最も高い者
// 領の窓の「国」の欄（国持ち・段5〜7）: 国衆の心服と、国の仕置き（kuni.ts）
function kuniHtml(st: GameState): string {
  if (!KN.hasKuni(st)) return '';
  const ks = KN.kunishuOf(st), btn = (k: KN.KuniAct, g: General | null, label: string) => { const b = KN.kuniBlock(st, k, g); return `<button class="hr-btn sm" data-h="kuni" data-id="${k}:${g?.id ?? ''}" ${b ? `disabled title="${esc(b)}"` : ''}>${label}</button>`; };
  const rows = ks.map((g) => { const n = Math.round(KN.kshinOf(g)), c = KN.kuniCastles(st).find((x) => x.governor === g.id); return `<div class="hr-sho"><b>${esc(g.name)}</b><span>${c ? `${esc(c.name)}の城主` : '与力'}・${KN.kshinLabel(n)}（心服${n}）${(g as General & { hitojichi?: boolean }).hitojichi ? '・人質' : ''}${(g as General & { ando?: boolean }).ando ? '・本領安堵' : ''}</span><div class="hr-pa" style="flex-wrap:wrap">${btn('wari', g, `城割り（${KN.KUNI.WARI.cost}貫）`)}${btn('hito', g, '人質を取る')}${btn('ando', g, '本領安堵')}</div></div>`; }).join('');
  return `<h4 class="hr-sub">国 ― 国衆${ks.length}人</h4><p class="hr-dsub">国衆の心服が30を割ると、その城に一揆の火種（残り火）が積もり、隣国の調略に乗りやすくなる。検地は石高を上げるが国衆の心服を下げる。城割りは治安を上げるがその国衆に恨まれる。人質・本領安堵・茶会で心服を上げる。</p>${rows || '<p class="hr-none">国衆はいない。</p>'}<div class="hr-dacts">${btn('kenchi', null, `検地（${KN.KUNI.KENCHI.cost}貫・年に一度）`)}${btn('cha', null, `国衆を茶会に招く（${KN.KUNI.CHA.cost}貫・1旬）`)}</div>`;
}
const rihanWorker = (st: GameState) => [H.heroOf(st)!, ...KS.retainersOf(st).filter((g) => !g.sick && ['free', 'kashin'].includes(g.status))].sort((a, b) => b.int - a.int)[0];
// 野盗退治・野武士退治の札（浪人はどこでも、仕官した後は主家の城下だけ）
function tobatsuBtns(st: GameState): string {
  const ronin = !H.heroOf(st)!.clan, out: string[] = [];
  const c = st.castles[st.hero!.town];
  if (MS.nozokuHere(st)) { const w = MS.nozokuBlock(st); out.push(`<button class="hr-spot" data-h="nozoku" ${w ? 'disabled' : ''}><b>野盗退治</b><span>${esc(w ?? `治安の悪い村から頼まれる。${ronin ? '配下と牢人衆' : MS.tobatsuYoriko(st).length ? '家臣・寄子と兵' : '家臣と兵'}を連れ、槍働きの盤で野盗を討ち払う（${ronin ? `礼金${MS.MEI.NOZOKU_GOLD}貫・治安の名` : `治安+5・功績+${MS.MEI.NOZOKU_MERIT}・主君との親しさ+${MS.MEI.NOZOKU_FAVOR}`}・1旬）`)}</span></button>`); }
  if (MS.nobushiHere(st)) { const w = MS.nobushiBlock(st); out.push(`<button class="hr-spot" data-h="nobushi" ${w ? 'disabled' : ''}><b>野武士退治</b><span>${esc(w ?? `残り火${Math.round(c.ember ?? 0)}。${MS.nobushiName(st)}が野武士になって村を荒らしている。討ち払えば残り火−${MS.MEI.NOBUSHI_EMBER}・治安+${MS.MEI.NOBUSHI_CHIAN}（${ronin ? `礼金${MS.MEI.NOBUSHI_GOLD}貫・名声+${MS.MEI.NOBUSHI_FAME}` : `功績+${MS.MEI.NOBUSHI_MERIT}・主君との親しさ+${MS.MEI.NOBUSHI_FAVOR}`}・1旬）。負ければ残り火+${MS.MEI.NOBUSHI_LOSE}。残り火が高いほど手強い`)}</span></button>`); }
  return out.join('');
}
function roninSpots(st: GameState): string | null {
  if (!RP.isRonin(st)) return null;
  const Hh = st.hero!;
  if (Hh.merc) { const a = st.armies[Hh.merc.army]; const kb = MS.kensakuBlock(st); return `<button class="hr-spot" data-h="kensaku" ${kb ? 'disabled' : ''}><b>軍議で献策する</b><span>${kb ? esc(kb) : `知略で策を述べる。用いられれば名声と軍略の評判（1旬・月に一度）`}</span></button><p class="hr-note">${esc(clanName(st, Hh.merc.clan))}家の${esc(st.generals[a?.main ?? '']?.name ?? '')}の軍勢に陣借りしている。軍勢とともに動き、合戦があれば雇い賃と名声が入る。</p><button class="hr-spot main" data-h="rest"><b>陣中で過ごす</b><span>1旬</span></button><button class="hr-spot dim" data-h="leavemerc"><b>陣を離れる</b><span>雇われの身をやめる</span></button>`; }
  const btn = (h: string, b: string, sp: string, cls = '', id = '', dis = false) => `<button class="hr-spot${cls}" data-h="${h}"${id ? ` data-id="${id}"` : ''} ${dis ? 'disabled' : ''}><b>${b}</b><span>${sp}</span></button>`;
  const out: string[] = [];
  const lh = CR.lordHere(st);
  { const os = SA.offersOf(st); if (os.length) out.push(btn('offers', `誘い（${os.length}）`, os.map((o) => `${esc(clanName(st, o.clan))}家・${R.RANK_NAME[o.rank]}`).join('／') + '。条件を比べて返事をする', ' main')); }
  if (lh) out.push(btn('shikan', '仕官を願う', `${esc(clanName(st, lh))}家の当主に目通りを願う（見込み${Math.round(RP.serviceChance(st, lh) * 100)}%・1旬）。名声・口添え・首級・配下が効く`, ' main'));
  if (Hh.field) { out.push(...RP.mercArmies(st).map((a) => btn('jingari', '陣借りする', `${esc(clanName(st, a.clan))}家・${esc(st.generals[a.main]?.name ?? '')}の軍勢（兵${a.troops.toLocaleString('ja-JP')}${a.hex === Hh.hex ? '' : '・近く'}）に一戦だけ雇われる`, ' main', String(a.id)))); return out.join('') + btn('pane', '旅を続ける', '地図で行き先を選ぶ', '', 'tabi') + btn('rest', '休む', '1旬を過ごす', ' dim'); }
  out.push(...RP.mercArmies(st).map((a) => btn('jingari', '陣借りする', `${esc(clanName(st, a.clan))}家・${esc(st.generals[a.main]?.name ?? '')}の軍勢（兵${a.troops.toLocaleString('ja-JP')}${a.hex === st.hero!.hex ? '' : '・近く'}）に一戦だけ雇われる。どの家でも構わない`, ' main', String(a.id))));
  const k = RP.kunishuHere(st);
  if (k) {
    const need = RP.riseNeeds(st);
    out.push(btn('scout', '国衆の城を探る', `${esc(k.name)}の城兵・治安を調べる（内応の下ごしらえ・1旬）`));
    out.push(btn('rise', '旗揚げ（夜討ち）', need.length ? `足りない: ${need.join('・')}` : `手勢と配下で${esc(k.name)}を乗っ取る（見込み${Math.round(RP.riseChance(st, 'youchi') * 100)}%）`, ' main', 'youchi', !!need.length));
    const pn = RP.riseChance(st, 'naio');
    out.push(btn('rise', '旗揚げ（内応）', need.length ? `足りない: ${need.join('・')}` : pn ? `金500貫で城の中の者に門を開けさせる（見込み${Math.round(pn * 100)}%）` : '先に城を探っておく', '', 'naio', !!need.length || !pn));
  }
  const c0 = st.castles[Hh.town], sp0 = H.spotsOf(st, c0);
  if (sp0.includes('dojo')) { const w = MS.dojoBlock(st), f = MS.dojoFoe(st); out.push(btn('dojoyaburi', '道場破り', w ?? `道場の師範（武勇${f.bra}）に他流試合を挑む。板の間で木刀の一本勝負、勝てば看板料${MS.MEI.DOJO_GOLD}貫と武の名（1旬）`, '', '', !!w)); }
  { const tb = tobatsuBtns(st); if (tb) out.push(tb); }
  if (MS.fushinHere(st)) { const w = MS.fushinBlock(st); out.push(btn('fuuke', '普請を請け負う', w ?? `国衆の城の石垣と堀を差配する（築城の段で稼ぎと名が増える・1旬）`, '', '', !!w)); }
  if (MS.rengaHere(st)) { const w = MS.rengaBlock(st); out.push(btn('renga', `連歌会に出る（${MS.MEI.RENGA_COST}貫）`, w ?? '魅力・茶道・弁舌で句を競い、文の名を上げる。城下の武将とも親しくなる（1旬・月に一度）', '', '', !!w)); }
  if (lh) { const w = MS.infoBlock(st); out.push(btn('info', '報せを売る', w ?? `探った敵の城の兵と守りの報せを、${esc(clanName(st, lh))}家に売る（金${MS.MEI.INFO_GOLD}貫・当主と親しく・諜報の名・1旬）`, '', '', !!w)); }
  out.push(btn('yojinbo', '用心棒', '商人の荷を護って稼ぐ（1旬）'));
  { const w = RP.ryakuBlock(st); if (w !== '「侠の者」と呼ばれる身でなければ、手下が付いてこない' && w !== '浪人の間だけ') out.push(`<button class="hr-spot dim" data-h="ryaku" ${w ? `disabled title="${esc(w)}"` : ''}><b>村を荒らす</b><span>${IKK.isBurai(st) ? '無頼の一党で' : '侠の名を捨て、無頼に転んで'}近くの村を略奪する（${RP.RYAKU.GOLD}貫＋配下一人${RP.RYAKU.GOLD_FOL}貫・治安−${RP.RYAKU.CHIAN}・名声−${RP.RYAKU.FAME}・誘いが来にくくなる。1旬）</span></button>`); } // 侠の者・無頼だけに見せる
  if (RP.canTeach(st)) out.push(btn('teach', '武芸の指南', '道場で槍を教えて稼ぐ（1旬）'));
  if (!Hh.field) out.push(btn('fk-open', '人材（誘う・牢人衆）', '親しくなった浪人を配下に誘う。名のない牢人衆を雇う'));
  const c = st.castles[Hh.town];
  out.push(...H.spotsOf(st, c).filter((x) => x !== 'tojo').map((x) => btn('spot', H.SPOT_NAME[x], x === 'yashiki' ? '武将を訪ねる・浪人を配下に誘う' : x === 'tabi' ? 'ほかの城下へ' : ({ chaya: '噂を聞く。他国なら城の様子も', ichi: `進物を買う（${H.HERO.GOODS_COST}貫）`, dojo: '稽古で武勇・統率を磨く', tera: '学問で知略・魅力を磨く', nanban: '南蛮の品と噂' } as Record<string, string>)[x] ?? '', '', x)));
  if (T.canTrade(st, c)) out.push(btn('pane', '商い', '特産を仕入れ、荷を売る', '', 'akinai'));
  out.push(btn('rest', '休む', '1旬を過ごす', ' dim'));
  const fd = MS.fudaOf(st);
  return `<p class="hr-note"><button class="hr-btn ghost sm" data-h="kake" style="float:right">${kakeOn() ? '掛け合いを省く' : '掛け合いを見る'}</button><b>名声${Hh.fame ?? 0}</b>${fd.length ? `・評判の札: ${fd.map((x) => `「${x.name}」`).join('')}` : '・評判の札はまだない（同じ系統で名を8上げると付く）'}</p><p class="hr-note">浪人の身。主命も俸禄もない。毎月、自分と配下・牢人衆の扶持がかかる。近くの国衆の城: ${RP.nearKunishu(st).map((x) => esc(x.name)).join('・')}</p>` + out.join('');
}
function peopleHtml(st: GameState, only = false) {
  const me = H.heroOf(st)!;
  if (st.hero!.field && !H.inArmy(st)) return '<p class="hr-none">野にいて、訪ねられる屋敷はない。</p>';
  const ps = (H.inArmy(st) ? H.comrades(st) : H.townsfolk(st, st.hero!.town)).sort((a, b) => (st.hero!.rel[b.id] ?? 0) - (st.hero!.rel[a.id] ?? 0) || Number(b.clan === me.clan) - Number(a.clan === me.clan) || a.rank - b.rank);
  { const y = YO.needsYori(st) ? YO.yoriOf(st) : null; if (y && !ps.includes(y)) ps.unshift(y); } // 寄親は、よそにいても先頭に（文を送れる）
  if (!ps.length) return '<p class="hr-none">この町に訪ねられる武将はいない。</p>';
  const fol = RP.followersOf(st), rs = KS.retainersOf(st);
  const house = only ? '' : (houseHtml(st) || skillNote(st));
  const role = (g: General) => { return st.hero!.quest?.proxy === g.id ? '遣わし中' : '近侍'; };
  return `${house}${!only && fol.length ? `<p class="hr-note"><b>配下</b> ${fol.map((g) => esc(g.name)).join('・')}</p>` : ''}${!only && (rs.length || KS.capOf(st)) ? `<p class="hr-note"><b>家臣 ${rs.length}／${KS.capOf(st)}人</b> ${rs.map((g) => `${esc(g.name)}（${role(g)}・統${g.lea}）`).join('・') || 'まだいない。城下の浪人を召し抱えられる'}。扶持は一人月${KS.KASHIN.FUCHI}貫。</p>` : ''}<p class="hr-note">訪ねる・進物を贈ると親しくなる（1旬）。親しさ${H.HERO.FRIEND}で「友」の縁を結ぶ。${RP.isRonin(st) ? `浪人の武将は、親しさ${RP.RONIN.FOLLOW_REL}で配下に誘える。` : ''}</p>${ps.map((g) => {
    const v = st.hero!.rel[g.id] ?? 0, mk = SK.masterSkill(g);
    return `<button class="hr-person hr-meet" data-h="meet" data-id="${g.id}">${face(g.id, 44) || `<span class="hr-noface sm">${esc(g.name.slice(0, 1))}</span>`}<div class="hr-pi"><b>${esc(g.name)}</b><span>${g.clan ? `${esc(clanName(st, g.clan))}・${rankName(st, g)}` : '浪人'}${isGov(st, g) ? '・城主' : ''}${mk ? `・${SK.SKILL_NAME[mk]}の名人` : ''}${g.id === st.hero!.yorioya ? `・寄親${YO.yoriAway(st, g) ? `（いま${g.status === 'army' ? '出陣中' : esc(st.castles[g.loc].name)}）` : ''}` : ''}</span><span class="hr-rel">${H.RELNAME(v)} ${v}</span></div><i class="hr-go">会う ▸</i></button>`;
  }).join('')}`;
}
// 窓を開いたら見える所まで送る（スマホでは一覧の下の方から押すと、窓が画面の外に出る）
function showDlg() { const e = root?.querySelector('.hr-dlg') as HTMLElement | null; if (e && e.getBoundingClientRect().top < 0) e.scrollIntoView({ block: 'center' }); }
// 窓の中のボタン: 押せない時は理由を小さく添える（title はスマホで見えない）
const why = (html: string) => html.replace(/<button ([^>]*?)disabled title="([^"]*)"([^>]*)>([^<]*)<\/button>/g, '<button $1disabled$3>$4<small>$2</small></button>');
// 画面の窓: 会う相手（顔・縁・できること）か、道場・寺（稽古と独学）
function dlgHtml(st: GameState) {
  return why(dlgHtml0(st));
}
function dlgHtml0(st: GameState) {
  const d = dlg!;
  if (d.kind === 'bld') return bldWin(st, d.id);
  if (d.kind === 'cat') return catWin(st, d.id);
  if (d.kind === 'wagami') return `<div class="hr-dlg">${meInfo(st)}<div class="hr-dacts"><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`; // 暮らしの札の「技能と身の上」
  if (d.kind === 'gungi') { // 攻略の軍議: 家臣・寄子の進言を聞き、攻め方を決める
    const c = GG.targetCastle(st), why = GG.gungiBlock(st);
    const adv = GG.advisers(st).map((a) => `<div class="hr-who">${face(a.g.id, 48) || ''}<div><b>${esc(a.g.name)}</b>（${GG.SAKU_NAME[a.saku]}）<p class="hr-dsub">「${esc(a.line)}」</p></div></div>`).join('') || '<p class="hr-dsub">進言する家臣・寄子がいない。</p>';
    const opts = (['chikara', 'hyoro', 'choryaku', 'youchi'] as GG.Saku[]).map((k) => `<button class="hr-btn sm" data-h="gg" data-id="${k}" ${why ? 'disabled' : ''}>${GG.SAKU_NAME[k]}${k === 'choryaku' ? `（見込み${Math.round(GG.choryakuChance(st) * 100)}%）` : ''}<small>${esc(GG.SAKU_DESC[k])}</small></button>`).join('');
    return `<div class="hr-dlg"><h4 class="hr-sub">軍議 ― ${esc(c?.name ?? '')}をいかに攻めるか</h4><p class="hr-dsub">${c ? `城兵およそ${Math.round(c.garrison / 100) * 100}・城の士気${c.gMorale.toFixed(2)}` : ''}${why ? `（${esc(why)}）` : ''}</p>${adv}<div class="hr-dacts">${opts}</div><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'shutsujin') { // 出陣の窓: 出す城・兵の割合・兵糧・副将・目当て・自動の進軍
    const o = leadOpt, fs = HA.leadFrom(st), tg = HA.leadTargets(st), cap = H.heiCap(st), shu = Math.min(st.hero!.ie?.shu ?? 0, cap);
    const from = st.castles[o.from ?? fs[0]?.i ?? st.hero!.town], take = Math.min(Math.round(Math.min(from.garrison, garrisonMax(from)) * (o.share ?? 0.6)), cap - shu), tgo = tg.find((x) => x.hex === o.target) ?? tg[0], kasei = tgo?.why === 'mei' ? KOU.kaseiOf(st, st.generals[st.hero!.id].clan!, cap) : 0, tot = take + shu + kasei;
    const food = RYK.hasKura(st) ? Math.round((take + shu) * (o.food ?? 3) * HA.LEAD.FOOD_COST) : 0, why = HA.canLead(st, from.i, o.share);
    const chip = (k: string, v: string | number, label: string, on: boolean, dis = '') => `<button class="hr-btn sm${on ? ' primary' : ''}" data-h="lo" data-id="${k}:${v}" ${dis ? `disabled title="${esc(dis)}"` : ''}>${esc(label)}</button>`;
    const deps = [...KS.retainersOf(st), ...YO.yorikoOf(st)].filter((g, i, a) => a.indexOf(g) === i && !['army', 'camp', 'dead', 'captive'].includes(g.status) && !(g.sick ?? 0));
    const row = (h: string, body: string) => `<div class="hr-sho"><b>${h}</b><div class="hr-dacts">${body}</div></div>`;
    return `<div class="hr-dlg"><h4 class="hr-sub">出陣 ― ${tot.toLocaleString('ja-JP')}の軍勢（城兵${take}・手勢${shu}${kasei ? `・主君の加勢${kasei}` : ''}・上限${cap.toLocaleString('ja-JP')}）</h4>${tgo?.why === 'mei' ? `<p class="hr-dsub">${kasei ? '攻略の命なので、主君が家の兵から加勢を付けてくれる（身分の兵の上限の6割まで、家の動員の余りから）。' : '家の兵はみな出払っていて、主君の加勢は付かない。'}</p>` : ''}
      ${row('目当て', tg.map((x) => chip('target', x.hex, x.label, o.target === x.hex)).join(''))}
      ${row('出す城', fs.map((c) => chip('from', c.i, `${c.name}（城兵${c.garrison}）${c.i === st.hero!.town ? '' : '・早馬'}`, from.i === c.i)).join(''))}
      ${row('兵の割合', HA.LEAD.SHARES.map((v) => chip('share', v, `${Math.round(v * 100)}%`, (o.share ?? 0.6) === v)).join(''))}
      ${row(`兵糧${food ? `（領の蔵から${food}貫・蔵${RYK.kuraGold(st)}）` : ''}`, [1, 2, 3, 4].map((v) => chip('food', v, `${v}か月`, (o.food ?? 3) === v)).join(''))}
      ${row('副将', chip('deputy', '', 'なし', !o.deputy) + deps.map((g) => chip('deputy', g.id, `${g.name}（統${g.lea}）`, o.deputy === g.id)).join(''))}
      ${row('進軍', chip('auto', 1, '自動で進み、着けば攻めかかる', o.auto !== false) + chip('auto', 0, '地図で一マスずつ動かす', o.auto === false) + (o.auto !== false ? chip('stop', 0, '阻まれたら攻めかかる', !o.stopOnArmy) + chip('stop', 1, '阻まれたら止まる', !!o.stopOnArmy) : ''))}
      ${why ? `<p class="hr-bldres">${esc(why)}</p>` : ''}<div class="hr-dacts"><button class="hr-btn primary" data-h="lead-go" ${why ? 'disabled' : ''}>出陣する（1旬）</button><button class="hr-btn hr-dclose" data-h="dlg-close">やめる</button></div></div>`;
  }
  if (d.kind === 'jin') { // 出陣の窓（整理 7）: 率いる・願い出る・加わるを一つに
    const o = Object.fromEntries(jinOpts(st).map((x) => [x.key, x]));
    const why = (w: string | null) => w ? `<p class="hr-bldres">${esc(w)}</p>` : '';
    const lead = `<h4 class="hr-sub">自分で率いる</h4>${why(o.lead.why)}<button class="hr-spot${o.lead.why ? ' dim' : ' main'}" data-h="lead" ${o.lead.why ? 'disabled' : ''}><b>軍勢を率いて出陣</b><span>${HA.leadTargets(st).length ? `目当て: ${esc(HA.leadTargets(st).map((x) => x.label).join('・'))}。` : ''}出す城・兵の割合・兵糧・副将を選ぶ（身分の兵の上限${H.heiCap(st).toLocaleString('ja-JP')}まで）</span></button>`;
    const negai = `<h4 class="hr-sub">主君に願い出る</h4>${why(o.negai.why)}<button class="hr-spot${o.negai.why ? ' dim' : ''}" data-h="negai-open" ${o.negai.why ? 'disabled' : ''}><b>出陣を願い出る</b><span>自分の領から6里ほどの敵の城を選んで願い出る（月に一度・1旬）。許されればその城の攻略が大役になり、そのまま率いて出られる</span></button>`;
    const joins = H.armiesHere(st).map((x) => `<button class="hr-spot main" data-h="join" data-id="${x.id}"><b>陣に加わる</b><span>${esc(st.generals[x.main]?.name ?? '')}の軍勢（兵${x.troops.toLocaleString('ja-JP')}）${st.hero!.quest?.kind === 'shutsujin' && st.hero!.quest.army === x.id ? '・主命の軍勢' : ''}</span></button>`).join('');
    const join = `<h4 class="hr-sub">城下の軍勢に加わる</h4>${why(o.join.why)}${joins}`;
    return `<div class="hr-dlg"><h4 class="hr-sub">出陣</h4><p class="hr-dsub">出陣の道は三つ。侍大将からは自分で率い、城を預かれば主君に願い出られる。城下にいる味方の軍勢には、身分を問わず加われる（大名の采配で動く）。</p>${lead}${negai}${join}<div class="hr-dacts"><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`;
  }
  if (d.kind === 'negai') { // 出陣を願い出る: 目当ての城と許しの見込み
    const cs = HA.negaiTargets(st), why = HA.negaiBlock(st);
    return `<div class="hr-dlg"><h4 class="hr-sub">出陣を願い出る</h4><p class="hr-dsub">許されればその城の攻略が大役（${HA.NEGAI.MONTHS}か月＋道のり）になり、そのまま率いて出られる。断られても失うものはない（月に一度・1旬）。見込みは主君との親しさ・家の狙い・家が攻勢か・出せる兵で決まる。</p>${why ? `<p class="hr-bldres">${esc(why)}</p>` : ''}${cs.map((c) => `<button class="hr-spot" data-h="negai" data-id="${c.i}" ${why ? 'disabled' : ''}><b>${esc(c.name)}（${esc(clanName(st, c.owner))}家・城兵${c.garrison}）</b><span>許しの見込み${Math.round(HA.negaiChance(st, c) * 100)}%</span></button>`).join('')}<div class="hr-dacts"><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`;
  }
  if (d.kind === 'fk') { // 人材の窓（整理 3・4）: 人を召し抱える道（召し抱え・登用・引き抜き・誘う・牢人衆）と推挙（寄子・家臣・腹心）を一つに。一人に札一つ
    const Hh = st.hero!, me = H.heroOf(st)!, rel = (g: General) => Hh.rel[g.id] ?? 0, ronin = RP.isRonin(st) || !me.clan, fk = FKS.fkOn(st);
    const btn = (h: string, id: string, label: string, why: string | null) => `<button class="hr-btn sm" data-h="${h}" data-id="${id}" ${why ? `disabled title="${esc(why)}"` : ''}>${label}</button>`;
    const st4 = (g: General) => `武${g.bra} 知${g.int} 統${g.lea} 魅${g.cha}`;
    const row = (g: General, sub: string, b: string) => `<div class="hr-sho"><b>${esc(g.name)}</b><span>${sub}</span>${b}</div>`;
    const full = KS.retainersOf(st).length >= KS.capOf(st) ? `家臣の枠（${KS.capOf(st)}人）が埋まっている` : null;
    const town = Hh.field || H.inArmy(st) ? [] : Object.values(st.generals).filter((g) => g.status === 'ronin' && g.loc === Hh.town && g.id !== me.id && !RP.isFollower(st, g) && !g.ikki);
    // この城下の浪人: 浪人の身なら配下に誘う。仕えていれば、宿老からは確率で登用、それまでは親しさで召し抱える
    const townB = (g: General) => ronin ? btn('invite', g.id, '配下に誘う', rel(g) < RP.RONIN.FOLLOW_REL ? `親しさ${RP.RONIN.FOLLOW_REL}から（いま${rel(g)}）` : null)
      : fk ? btn('fk-toyo', g.id, `登用 ${Math.round(FKS.roninP(st, g) * 100)}%（${FKS.FK.RONIN_GOLD}貫）`, FKS.toyoBlock(st, g))
      : btn('kakae', g.id, '家臣に召し抱える', full ?? (rel(g) < KS.needRel(st) ? `親しさ${KS.needRel(st)}から（いま${rel(g)}。主家の威信が高いほど低い）` : null));
    const tRows = town.map((g) => row(g, `浪人・${st4(g)}・親しさ${rel(g)}`, townB(g))).join('') || '<p class="hr-dsub">この城下に浪人はいない。</p>';
    const far = fk ? [...FKS.toyoCaptives(st).map((g) => row(g, `捕虜（もと${esc(clanName(st, g.formerClan))}家）・${st4(g)}`, btn('fk-toyo', g.id, `登用 ${Math.round(FKS.captiveP(st, g) * 100)}%`, FKS.toyoBlock(st, g)))),
      ...FKS.toyoRonins(st).filter((g) => !town.includes(g)).sort((a, b) => b.lea + b.bra + b.int - a.lea - a.bra - a.int).slice(0, 12).map((g) => row(g, `浪人・${esc(st.castles[g.loc].name)}・${st4(g)}`, btn('fk-toyo', g.id, `登用 ${Math.round(FKS.roninP(st, g) * 100)}%（${FKS.FK.RONIN_GOLD}貫）`, FKS.toyoBlock(st, g))))].join('') || '<p class="hr-dsub">主家のほかの城に浪人も、主家の捕虜もいない。</p>' : '';
    const poach = Hh.field ? [] : Object.values(st.generals).filter((g) => KS.canPoach(st, g));
    const pRows = poach.map((g) => row(g, `${esc(clanName(st, g.clan))}家・${esc(rankName(st, g))}・${st4(g)}・親しさ${rel(g)}`, btn('hikinuki', g.id, `引き抜く（見込み${Math.round(KS.poachChance(st, g) * 100)}%）`, full))).join('');
    const hire = ronin ? `<h4 class="hr-sub">牢人衆</h4>${`<div class="hr-sho"><b>名のない牢人衆</b><span>手勢+${RP.RONIN.HIRE_N}。毎月扶持がかかる（1旬）</span>${btn('hire', '', `雇う（${RP.RONIN.HIRE_COST}貫）`, Hh.gold < RP.RONIN.HIRE_COST ? `金${RP.RONIN.HIRE_COST}貫が要る` : null)}</div>`}` : '';
    // 推挙: 寄子を推す・家臣を直参に推す・腹心を城主に推す
    const yk = YO.yorikoOf(st).map((g) => row(g, `寄子・${esc(rankName(st, g))}・${st4(g)}・親しさ${rel(g)}`, btn('yk-sui', g.id, '主君に推挙する', YO.yorikoSuisenBlock(st, g)))).join('');
    const rs = ronin ? '' : KS.retainersOf(st).map((g) => row(g, `家臣・${st4(g)}・親しさ${rel(g)}`, btn('fk-sui', g.id, '直参に推す', FKS.suiBlock(st, g)))).join('');
    const post = (g: General) => isGov(st, g) ? `${govCastle(st, g.id)?.name ?? ''}の城主` : g.status === 'army' ? '部隊' : g.bugyo || g.status === 'bugyo' ? '奉行' : '待機';
    const fs = FKS.fukushinOf(st).map((g) => row(g, `腹心・${esc(rankName(st, g))}・${post(g)}・親しさ${rel(g)}・恩${Math.round(g.on ?? 50)}・謀反の時ついて来る見込み${Math.round(FKS.followP(st, g) * 100)}%`, btn('fk-jo-open', g.id, '城主に推す', FKS.joBlock(st, g)))).join('');
    const sui = yk + rs + fs;
    const n = FKS.postsOf(st).length;
    const head = ronin ? `人材 ― 配下${RP.followersOf(st).length}人` : `人材 ― 家臣${KS.retainersOf(st).length}／${KS.capOf(st)}人${FKS.fukushinOf(st).length ? `・腹心${FKS.fukushinOf(st).length}人` : ''}`;
    const note = ronin ? '浪人の身では、親しくなった浪人を配下に誘い、名のない牢人衆を雇う。' : `召し抱えた者・登用した者は自分の家臣になる（家臣の枠まで）。${fk ? '宿老になった今は、主家の城の浪人・主家の捕虜を確率で登用できる。' : 'この城下の浪人は親しさで召し抱える（宿老からは、主家の城の浪人・捕虜を確率で登用できる）。'}直参に推せば主家の直臣になり、家臣の枠が空く（主君との親しさ+${FKS.FK.SUI_FAVOR}）。腹心が主家で取り立てられ、城主になれば、目利きの功が自分にも返る。要職（城主・部隊の将・奉行）に就いた腹心が${FKS.FK.POSTS_FREE}人を超えると、主君の疑いが積もる（いま${n}人）。`;
    return `<div class="hr-dlg"><h4 class="hr-sub">${head}</h4><p class="hr-dsub">${note}</p><h4 class="hr-sub">この城下の浪人</h4>${tRows}${fk ? `<h4 class="hr-sub">主家の城の浪人・捕虜（登用）</h4>${far}` : ''}${pRows ? `<h4 class="hr-sub">他家の者（引き抜き）</h4><p class="hr-dsub">他家の足軽大将以下で、主家への恩が薄い者。支度金200貫・親しさ${KS.needRel(st) + 10}から。</p>${pRows}` : ''}${hire}${sui ? `<h4 class="hr-sub">推挙</h4>${sui}` : ''}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'fkjo') { // 腹心を城主に推す城を選ぶ
    const g = st.generals[d.id];
    const rows = g ? FKS.joTargets(st, g).map((c) => `<div class="hr-sho"><b>${esc(c.name)}</b><span>${c.governor ? `城主 ${esc(st.generals[c.governor].name)}（統${st.generals[c.governor].lea}）` : '城主なし'}・石高${castleKoku(c).toFixed(1)}万</span><button class="hr-btn sm" data-h="fk-jo" data-id="${g.id}:${c.i}">推す ${Math.round(FKS.joP(st, g, c.i) * 100)}%</button></div>`).join('') : '';
    return `<div class="hr-dlg"><h4 class="hr-sub">${esc(g?.name ?? '')}を城主に推す（統${g?.lea ?? 0}）</h4><p class="hr-dsub">空いた城か、統率の劣る城主の城に推せる（主君の居城・自分の領は除く）。退けられれば主君との親しさ−${FKS.FK.JO_FAIL_FAVOR}。主君に願い出るのは月に一度。</p>${rows || '<p class="hr-dsub">推せる城がない。</p>'}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'hhyo') return hhyoHtml(st);
  if (d.kind === 'gekoku') { // 下剋上: 重臣たちの訴え（第13段）
    const st2 = GK.gekokuState(st), g = GK.gekokuOf(st);
    if (!st2 || !g) return `<div class="hr-dlg"><p class="hr-none">訴えはもう出ていない。</p><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
    const nm = (xs: General[]) => xs.map((x) => esc(x.name)).join('・') || 'なし';
    return `<div class="hr-dlg"><h4 class="hr-sub">重臣たちの訴え ― 下剋上</h4><p class="hr-dsub">${nm(st2.mikata)}ら重臣${st2.mikata.length}人が密かに訪ねてきた。「${esc(st2.lord.name)}様では家は保てませぬ。御身こそ当主にふさわしい」</p>
      <p class="hr-note">家中の重臣${st2.all.length}人のうち、味方${st2.mikata.length}人（${nm(st2.mikata)}）・敵${st2.teki.length}人（${nm(st2.teki)}）。名声${st2.fame}・功績${st2.merit}・主君との親しさ${st.hero!.favor}。</p>
      <button class="hr-spot main" data-h="geko-do"><b>受ける ― 当主に隠居を迫る（見込み${Math.round(GK.oshikomeP(st) * 100)}%）</b><span>重臣を背に押込に及ぶ。舌戦で決まり、味方の重臣が助けになる。成れば${esc(st2.lord.name)}は隠居して一門に下がり、自ら家を継ぐ（大名の画面へ）。敵方の重臣は恩が薄れ、出奔する者も出る。しくじれば主君との親しさ−${GK.GEKO.LOSE_FAVOR}・疑い+${GK.GEKO.LOSE_UTA}</span></button>
      <button class="hr-spot dim" data-h="geko-no"><b>退ける</b><span>訴えた重臣との親しさ−${GK.GEKO.REFUSE_REL}。主君は何も知らない（${GK.GEKO.COOL}か月は訴えが出ない）。応えずに3か月たっても、機運はしぼむ</span></button>
      <button class="hr-btn hr-dclose" data-h="dlg-close">あとで決める</button></div>`;
  }
  if (d.kind === 'atome') { // 跡目の評定（PLAN_v3 2-9）
    const a = ATM.atomeOf(st); if (!a) return `<div class="hr-dlg"><p class="hr-none">跡目の評定は済んだ。</p><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
    const heir = st.generals[a.heir], old = a.old ? st.generals[a.old] : null, sup = ATM.atomeSupport(st);
    const desc: Record<ATM.AtomeWay, string> = { kouken: `${heir.name}の後見として家を預かる（大名の画面へ。家の名は主家のまま）`, tsugu: '自ら家督を継ぐと名乗り出る（大名の画面へ）', waru: `味方の重臣（${sup.mikata.map((g) => g.name).join('・') || 'なし'}）を城ごと連れて家を割る（謀反。府中で旗を揚げる）`, hiku: `${heir.name}を新たな主と仰ぐ（覚えは${ATM.ATOME.HIKU_FAVOR}から）` };
    const ws = ATM.atomeWays(st).map((w) => `<button class="hr-spot${w.way === 'hiku' ? ' dim' : ''}" data-h="atome-do" data-id="${w.way}" ${w.block ? 'disabled' : ''}><b>${ATM.ATOME_NAME[w.way]}${w.way === 'kouken' || w.way === 'tsugu' ? `（見込み${Math.round(w.p * 100)}%）` : ''}</b><span>${esc(w.block ?? desc[w.way])}</span></button>`).join('');
    return `<div class="hr-dlg"><h4 class="hr-sub">跡目の評定</h4><p class="hr-dsub">${old ? `${esc(old.name)}が世を去り、` : ''}家督は${esc(heir.name)}（${heir.born ? `${st.year - heir.born}歳` : ''}）に渡ろうとしている。家中の重臣は${sup.all.length}人、うち味方${sup.mikata.length}人・敵${sup.teki.length}人。後見・継ぐが通らなければ、${(() => { const rv = ATM.rivalOf(st); return rv ? `${esc(rv.name)}が跡目を制して新しい主君になり` : `${esc(heir.name)}が継ぎ`; })()}、${esc(st.generals[st.hero!.id].name)}は家中第一の臣のまま、新しい主君に疎まれて仕える（覚えは${ATM.ATOME.LOSE_FAVOR}から）。</p>${ws}<button class="hr-btn hr-dclose" data-h="dlg-close">あとで</button></div>`;
  }
  if (d.kind === 'yaku') { // 役目の一覧（PLAN_v3 第3段・engine/yakume.ts）: 主命・小役・自領の役目・指図・取次を一つの列に
    const ys = YKM.yakumeOf(st), by = (src: YKM.YakuSrc) => ys.filter((y) => y.src === src);
    const sec = (src: YKM.YakuSrc, note: string) => { const xs = by(src); return `<h4 class="hr-sub">${YKM.SRC_NAME[src]}</h4><p class="hr-dsub">${note}</p>${xs.length ? xs.map((y) => `<p class="hr-note">${esc(YKM.yakumeText(st, y))}</p>`).join('') : '<p class="hr-none">なし</p>'}`; };
    return `<div class="hr-dlg"><h4 class="hr-sub">役目の一覧</h4><p class="hr-dsub">役目は「種類・命じる者・担う者・的・期日」。見込みは一つの式で決まる: 種類の基本＋担う者の向いた能力÷250＋技能＋命じた者との親しさ÷500（与力は心服も）、自ら直に当たれば+15%。長丁場は毎月「0.7＋能力÷300」で一か月分進む。</p>${sec('shuke', '主君・寄親から受けた大役と小役。首尾は次の評定でまとめて申し上げる')}${sec('jibun', '自分が家中に申し付けた役目。首尾は月の終わりに')}${sec('jiki', '今月、自ら直に当たったこと（領の指図・取次）')}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'kachu') { // 家中第一の臣の窓（PLAN_v3 2-8）: 派閥・人事・密告
    const js = HT.jushinOf(st), jb = HT.jinjiBlock(st), mb = HT.mikBlock(st), w = HT.shikiruWhy(st);
    if (kachuSel) { // 推す者を選んだあと: 座を選ぶ
      const g = st.generals[kachuSel], seats = HT.jinjiSeats(st);
      const cs = seats.castles.map((c) => { const cur = c.governor ? st.generals[c.governor] : null; return `<button class="hr-btn sm" data-h="kachu-seat" data-id="c:${c.i}" ${jb ? 'disabled' : ''}>${esc(c.name)}（今${cur ? esc(cur.name) : 'なし'}・${Math.round(HT.jinjiP(st, g, cur, false) * 100)}%）</button>`; }).join('');
      const fs = seats.fronts.map((f) => { const cur = st.generals[f.leader]; return `<button class="hr-btn sm" data-h="kachu-seat" data-id="f:${f.id}" ${jb ? 'disabled' : ''}>${esc(cur?.name ?? '')}の方面（${Math.round(HT.jinjiP(st, g, cur, true) * 100)}%）</button>`; }).join('');
      return `<div class="hr-dlg"><h4 class="hr-sub">${esc(g.name)}を推す先${jb ? `（${esc(jb)}）` : ''}</h4><p class="hr-dsub">替えた者は味方に、外された者は敵になる。</p><div class="hr-pa" style="flex-wrap:wrap">${cs}</div>${fs ? `<h4 class="hr-sub">方面軍団長の替え</h4><div class="hr-pa" style="flex-wrap:wrap">${fs}</div>` : ''}<div class="hr-dacts"><button class="hr-btn" data-h="kachu-back">戻る</button><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`;
    }
    const rows = js.map((g) => { const ha = HT.haOf(st, g), c = st.castles.find((x) => x.governor === g.id), f = HT.frontOfLeader(st, g); return `<div class="hr-sho"><b>${esc(g.name)}</b><span>${HT.HA_NAME[ha]}・親しさ${st.hero!.rel[g.id] ?? 0}・${[c ? `${esc(c.name)}の城主` : '', f ? '方面軍団長' : ''].filter(Boolean).join('・')}・主家への恩${st.revealed.includes(g.id) ? Math.round(g.on ?? 60) : onLabel(g.on ?? 60)}</span><div class="hr-pa"><button class="hr-btn sm" data-h="kachu-mik" data-id="${g.id}" ${mb ? `disabled title="${esc(mb)}"` : ''}>密告する</button></div></div>`; }).join('');
    const cands = HT.jinjiCands(st).slice(0, 12).map((g) => `<button class="hr-btn sm" data-h="kachu-pick" data-id="${g.id}" ${jb ? 'disabled' : ''}>${esc(g.name)}（統率${g.lea}・${HT.HA_NAME[HT.haOf(st, g)]}）</button>`).join('');
    return `<div class="hr-dlg"><h4 class="hr-sub">家中 ― 第一の臣</h4>${w ? `<p class="hr-note">${esc(w)}、いまは主人公が主家の評定を仕切っている（献策はそのまま通り、割り振りに重臣も加わる）。</p>` : ''}${kachuMsg ? `<p class="hr-bldres">${esc(kachuMsg)}</p>` : ''}<h4 class="hr-sub">重臣と派閥</h4>${(() => { const gl = GK.gekokuLine(st); return gl ? `<p class="hr-note"><b>${esc(gl)}</b></p>` : ''; })()}<p class="hr-dsub">親しさ40からは味方、0未満は敵。密告: 他家に寝返りを約した者・主家への恩の低い者なら当たり、その者は座を解かれる（主君との親しさ+8）。外れれば讒言と見られる（主君との親しさ−6・親しさ−20）。月に一度。</p>${rows || '<p class="hr-none">重臣はいない。</p>'}<h4 class="hr-sub">人事に口を出す${jb ? `（${esc(jb)}）` : ''}</h4><p class="hr-dsub">家中の者を主家の城の城主や方面軍団長に推す（主君の居城・自分の領を除く。月に一度）。</p><div class="hr-pa" style="flex-wrap:wrap">${cands}</div><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'ken') { // 武将の画面の献策（PLAN_v3 2-7）
    const tp = RHY.heroKensakuTopic(st, SH.kenObjector), k = SH.sekiOf(st);
    const head = `<h4 class="hr-sub">評定で献策する ― 席次 ${k.seki}／${k.of}人</h4>`;
    if (!tp) return `<div class="hr-dlg">${head}<p class="hr-none">今月の評定では、献策を求められなかった（通った献策が生きている間は、同じことを重ねて問われない）。</p><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
    const o = tp.obj ? st.generals[tp.obj] : null, p = Math.round(RHY.heroKensakuChance(st, tp.obj) * 100);
    const ch = tp.k.topic === 'target' ? tp.k.choices.map((c) => `<button class="hr-spot" data-h="ken-do" data-id="${c ?? 'none'}"><b>${c ? `次は${esc(clanName(st, c))}家を攻めるべき` : '今は攻めず、守りを固めるべき'}</b><span>見込み${p}%</span></button>`).join('') : tp.k.choices.map((c) => `<button class="hr-spot" data-h="ken-do" data-id="${c}"><b>主家は${esc(c)}に構えるべき</b><span>見込み${p}%</span></button>`).join('');
    return `<div class="hr-dlg">${head}<p class="hr-dsub">主君が${tp.k.topic === 'target' ? '次に攻める家' : '家の構え'}について意見を求めている。${o ? `${esc(o.name)}（知略${o.int}・親しさ${st.hero!.rel[o.id] ?? 0}）が異を唱えそうだ。` : ''}通れば主家の方針が半年そのとおりになり、主君との親しさ+3・席次の点+2。退けられれば席次の点−2（席次は正月に改まる）。</p>${ch}<button class="hr-spot dim" data-h="ken-pass"><b>意見を控える</b><span>今月は述べない</span></button><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'rihan') { // 調略の窓（整理 5）: 上は離反工作（城主から・担い手は自分か家臣のうち知略の最も高い者）、下は謀反の備え（家中の味方・他家との密約）
    const me = H.heroOf(st)!, clan = me.clan!, w = rihanWorker(st), canRh = LD.tierOf(st) >= 4, ts = canRh ? RHN.rihanTargets(st, clan).sort((a, b) => Number(RHN.ripe(b, clan)) - Number(RHN.ripe(a, clan)) || (a.on ?? 60) - (b.on ?? 60)).slice(0, 15) : [];
    const rows = ts.map((t) => `<div class="hr-sho"><b>${esc(t.name)}</b><span>${esc(clanName(st, t.clan))}家・${isGov(st, t) ? `${esc(govCastle(st, t.id)?.name ?? '')}の城主` : t.army !== null ? '部隊' : esc(st.castles[t.loc]?.name ?? '')}・知略${t.int}・恩${st.revealed.includes(t.id) ? Math.round(t.on ?? 60) : onLabel(t.on ?? 60)}・誼${RHN.yoshimiOf(t, clan)}${RHN.ripe(t, clan) ? '（熟）' : ''}</span><div class="hr-pa" style="flex-wrap:wrap">${RHN.ripe(t, clan) ? `<button class="hr-btn sm" data-h="rh-tempt" data-id="${t.id}">寝返りを持ちかける（${Math.round(RHN.temptChance(t, clan) * 100)}%）</button>` : (['ryugen', 'okuri', 'kyuen'] as RHN.RihanHow[]).map((h) => `<button class="hr-btn sm" data-h="rh-do" data-id="${t.id}:${h}" ${st.hero!.gold < RHN.RIHAN.COST[h] ? 'disabled' : ''}>${RHN.RIHAN_NAME[h]}（${RHN.RIHAN.COST[h]}貫・${Math.round(RHN.rihanChance(st, w, t, h, clan) * 100)}%）</button>`).join('')}</div></div>`).join('');
    const pl = PL.plotSummary(st), sc = PL.secretHere(st), sb = sc ? PL.secretBlock(st, sc) : null;
    const rh = canRh ? `<h4 class="hr-sub">離反工作 ― 担い手 ${esc(w.name)}（知略${w.int}）</h4><p class="hr-dsub">近くの敵の武将に、流言（恩を下げる）・贈り物（誼を上げる）・旧縁（縁か同じ旧主のある相手に両方）を仕掛ける。1旬・家の蔵の金。恩30未満・誼50以上で熟し、寝返りを持ちかけられる（城主なら城ごと主家へ・成れば功績と覚え）。外れれば一割で露見する。</p>${rows || '<p class="hr-none">近くに狙える敵の武将がいない。</p>'}` : '<h4 class="hr-sub">離反工作</h4><p class="hr-bldres">城を預かってから（敵の武将の心を主家から離す）</p>';
    const pact = `<p class="hr-note"><b>家中の味方</b> ${pl.pact.length ? pl.pact.map((g) => esc(g.name)).join('・') : 'まだいない'}（親しさ${PL.EN.PACT_REL}からの家中の者を、人の窓で「内々に誘う」）</p>`;
    const sec = `<p class="hr-note"><b>他家との密約</b> ${pl.secret ? `${esc(clanName(st, pl.secret))}家と結んである` : 'まだない'}</p>${sc && !pl.secret ? `<button class="hr-spot" data-h="secret" ${sb ? 'disabled' : ''}><b>密約を持ちかける（${esc(clanName(st, sc))}家）</b><span>${sb ? esc(sb) : `この城下にいる当主に、謀反の折の盟を内々に持ちかける（礼物${PL.EN.SECRET_GOLD}貫・見込み${Math.round(PL.secretChance(st, sc) * 100)}%・しくじると主君の耳に入ることがある・1旬）`}</span></button>` : !pl.secret ? '<p class="hr-dsub">他家の当主のいる城下で持ちかけられる。</p>' : ''}`;
    const tb = TRI.toriBlock(st), tts = tb && !tb.includes('月に一度') ? [] : TRI.toriTargets(st).slice(0, 10);
    const trRows = tts.map((t) => `<div class="hr-sho"><b>${esc(t.name)}家</b><span>${t.castles}城</span><div class="hr-pa" style="flex-wrap:wrap"><button class="hr-btn sm" data-h="tr-do" data-id="${t.clan}:kosan" ${!t.kosan.ok || tb ? `disabled title="${esc(tb ?? t.kosan.reason)}"` : ''}>降伏を勧める（${TRI.TORI.COST.kosan}貫・${t.kosan.ok ? `${Math.round(t.kosan.p * 100)}%` : esc(t.kosan.reason)}）</button><button class="hr-btn sm" data-h="tr-do" data-id="${t.clan}:waboku" ${!t.waboku.ok || tb ? `disabled title="${esc(tb ?? t.waboku.reason)}"` : ''}>和睦を取り次ぐ（${TRI.TORI.COST.waboku}貫・許し${Math.round(t.waboku.lord * 100)}%・${t.waboku.ok ? `${Math.round(t.waboku.p * 100)}%` : esc(t.waboku.reason)}）</button></div></div>`).join('');
    const tori = tb && !tb.includes('月に一度') ? '' : `<h4 class="hr-sub">取次${tb ? `（${esc(tb)}）` : ''}</h4><p class="hr-dsub">${(st.hero!.career?.steps ?? []).includes('hitto') ? '主家の敵の家' : '方面の敵の家'}に、降伏を勧め、和睦を取り次ぐ。費えは${RYK.azuFront(st) ? '方面の蔵' : '蔵'}から・1旬・月に一度。降れば城は戦わずに${RYK.azuFront(st) ? '方面' : '主家'}に入る。和睦は主君の許しが要る（方面の目標の家は許されにくい）。同盟・婚姻・手切れは主君の決めること。</p>${trRows || '<p class="hr-none">取次の相手がいない。</p>'}`;
    return `<div class="hr-dlg"><h4 class="hr-sub">調略</h4>${rh}${tori}<h4 class="hr-sub">謀反の備え</h4>${pact}${sec}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'ryo') { // 領の窓: 自分の領の城に、どこからでも内政の指図（城ごとに月の手数）
    const only = 'id' in d ? d.id : undefined, cs = RYK.domainCastles(st).filter((c) => only === undefined || c.i === only), Hh = st.hero!, kura = RYK.hasKura(st);
    const v = only !== undefined && cs[0] ? HC.castleView(st, cs[0]) : null;
    const tiles = v ? `<div class="hr-ctiles">${v.tiles.map(([l, val, sub]) => `<div><span>${l}</span><b>${esc(val)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`).join('')}</div>${v.pills.length ? `<p class="hr-note">${v.pills.map(esc).join('・')}</p>` : ''}` : '';
    const rows = cs.map((c) => {
      const gv = c.governor ? st.generals[c.governor] : null, te = RYK.teLeft(st, c), teAll = RYK.teOf(st, c);
      const acts = RYK.sashiView(st, c).map((a) => `<button class="hr-btn sm" data-h="sashi" data-id="${c.i}:${a.k}" ${a.block ? `disabled title="${esc(a.block)}"` : ''} title="${esc(a.sub)}">${esc(a.label)}</button>`).join('');
      return `<div class="hr-sho"><b>${esc(c.name)}${Hh.town === c.i && !Hh.field ? '（いまここ）' : ''}</b><span>城主 ${gv ? esc(gv.id === Hh.id ? '自分' : gv.name) : 'なし'}・手数 ${RYK.teFree(st) ? '—' : `${te}／${teAll}`}・石高${castleKoku(c).toFixed(1)}万・治安${Math.round(c.chian)}${c.ember && c.ember >= 1 ? `・残り火${Math.round(c.ember)}` : ''}・開発${Math.round(c.dev * 100)}%・城兵${c.garrison}${c.shinden ? `・新田あと${c.shinden.until - st.turn}か月` : ''}${c.fortBuild ? `・普請あと${c.fortBuild.until - st.turn}か月` : ''}</span><div class="hr-dacts">${acts}</div></div>`;
    }).join('');
    const azu = RYK.azuFront(st);
    const purse = azu ? `方面の蔵（預かり） ${RYK.kuraGold(st).toLocaleString('ja-JP')}貫・家の蔵 ${RYK.ieKura(st).toLocaleString('ja-JP')}貫` : `家の蔵 ${RYK.ieKura(st).toLocaleString('ja-JP')}貫`;
    const mv = azu ? `<button class="hr-btn sm" data-h="azu-add" ${RYK.ieKura(st) < AZ.AZU.ADD ? 'disabled title="家の蔵に足りない"' : ''}>家の蔵から方面へ${AZ.AZU.ADD}貫</button><span class="hr-note">方面の蔵は主家からの預かり（月々の送り${AZ.okuriOf(st).toLocaleString('ja-JP')}貫）。私には取れず、使いぶりを正月の評で見られる</span>`
      : '';
    const all = only !== undefined && RYK.domainCastles(st).length > 1 ? `<button class="hr-btn sm" data-h="ryo-open" data-id="">領の城すべて</button>` : '';
    return `<div class="hr-dlg"><h4 class="hr-sub">${only !== undefined && cs[0] ? `城の政 ― ${esc(cs[0].name)}` : '領の窓'} ― ${purse}</h4>${only === undefined ? yakuStrip(st) : ''}<p class="hr-dsub">どこにいても指図できる（旬は使わない）。${RYK.teFree(st) ? '方面軍団長は手数の縛りがない（見回り・締める・火元を探るは城ごとに月一度）。費えは方面の蔵（主家からの預かり）から。' : `城ごとに月の手数があり、自分が城主の城は${RYK.TE.OWN}・与力が城主の城は${RYK.TE.YORIKI}・ほかは${RYK.TE.NONE}、自分の奉行がいればどの城も+${RYK.TE.BUGYO}。費えは家の蔵から（俸禄・知行・商いの儲けもみな家の蔵に入る${kura ? '。城主の知行は多めに入る' : ''}）。`}召し抱え・施しは家を立ててから。</p>${ryoMsg ? `<p class="hr-bldres">${esc(ryoMsg)}</p>` : ''}${tiles}${rows}${only === undefined ? kuniHtml(st) : ''}<div class="hr-dacts">${all}${mv}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div></div>`;
  }
  if (d.kind === 'taba') { // 割り振り（小役・城主と奉行・自領の役目）: 小役ごとに、寄子・家臣か自分を選ぶ（志願に★）
    const T = TB.tabaOf(st), me = st.hero!.id, crew = TB.crewOf(st), yk = YO.yorikoOf(st);
    const items = (T?.items ?? []).filter((x) => x.ok === undefined);
    const dr = tabaDraft ?? Object.fromEntries(items.map((it) => [it.id, it.who ?? me])); tabaDraft = dr;
    const picked = items.map((it) => dr[it.id]).filter((g) => g && g !== me), dup = new Set(picked.filter((g, i) => picked.indexOf(g) !== i));
    const kindOf = (gid: string) => (yk.some((g) => g.id === gid) ? '寄子' : st.generals[gid]?.yoriki === me ? '与力' : '家臣');
    const rows = items.map((it) => {
      const vs = TB.volunteers(st, it), vols = vs.map((g) => g.id), busy = (gid: string) => { const b = TB.busyOf(st, gid); return b && b !== it && b.done > 0 ? b : null; };
      const opts = [`<option value="${me}" ${dr[it.id] === me ? 'selected' : ''}>自分で当たる</option>`, ...crew.map((g) => { const b = busy(g.id); return `<option value="${g.id}" ${dr[it.id] === g.id ? 'selected' : ''} ${b ? 'disabled' : ''}>${vols.includes(g.id) ? '★' : ''}${esc(g.name)}（${kindOf(g.id)}・能${Math.round(TB.fitOf(it.kind, g))}・親${st.hero!.rel[g.id] ?? 0}）${b ? '・務め中' : ''}</option>`; })].join('');
      const due = it.long ? `長丁場 ${it.done}／${it.need}か月（${Math.max(0, it.until - st.turn - 1)}か月のうちに）` : '単発（今月の終わり）';
      const ch = dr[it.id] !== it.who;
      return `<tr class="${dup.has(dr[it.id]) ? 'bad' : ''}"><td><b>${esc(TB.SHO_NAME[it.kind])}</b><small>${esc(st.castles[it.castle].name)}${it.kind === 'toyo' && it.target ? `・${esc(st.generals[it.target]?.name ?? '')}` : ''}</small></td><td><small>${due}${it.halt ? '・陣触れで中断' : ''}</small></td><td>${vs.length ? vs.map((g) => `★${esc(g.name)}`).join('<br>') + `<small>「${esc(TB.volLine(vs[0], it))}」</small>` : '<small>なし</small>'}</td><td><select data-h="sho-sel" data-id="${it.id}">${opts}</select>${dup.has(dr[it.id]) ? '<small class="warn">同じ者に二つは振れない</small>' : ch ? '<small>（変更あり）</small>' : ''}</td></tr>`;
    }).join('');
    const fixed = T?.fixed !== undefined && T.fixed >= (T.turn ?? 0), changed = items.some((it) => dr[it.id] !== it.who);
    const t = LD.tierOf(st), dom = t >= 4 ? KS.govCastles(st) : [];
    const jo = dom.length ? `<h4 class="hr-sub">城主と奉行 ― 自分の城の城主</h4><p class="hr-dsub">府中のほかの城の城主は、自分の与力（推挙した腹心・主君が付けた与力）から置く。城主は部隊・奉行・小役と兼ねる。押すたびに次の与力へ替わる（一人一城）。陪臣（家臣）を城主にしたければ、直参に推挙して与力にする。</p>${dom.map((ci) => { const gid = st.castles[ci].governor, n = KS.govCands(st, ci).length; return `<button class="hr-spot" data-h="jogov" data-id="${ci}" ${n > 1 || (n === 1 && KS.govCands(st, ci)[0].id !== gid) ? '' : 'disabled'}><b>${esc(st.castles[ci].name)}の城主: ${gid ? esc(st.generals[gid]?.name ?? '') : 'なし'}${gid && st.generals[gid]?.yoriki === st.hero!.id ? '（与力）' : ''}</b><span>${n ? '押すと替える' : '城主に置ける与力がいない'}</span></button>`; }).join('')}` : '';
    const bg = bugyoHtml(st);
    const ryo = t >= 4 || !MH.canHold(st) ? (myHyojoHtml(st) ? `<h4 class="hr-sub">自領の役目</h4>${myHyojoHtml(st).replace(/<h4 class="hr-sub">[^<]*<\/h4>/, '')}` : `<h4 class="hr-sub">自領の役目</h4><p class="hr-dsub">小役に当たっていない家臣に、開発・商業・普請・徴兵・調略・鍛錬を申し付けられる（どこからでも。いま自分の城にいればその城、でなければ府中で。費えは領の窓と同じ財布）。いま申し付けられる家臣がいない。</p>`) : '';
    return `<div class="hr-dlg"><h4 class="hr-sub">割り振り ― 小役${items.length}つ　<span class="${fixed && !changed ? 'ok' : 'warn'}">${fixed && !changed ? '決定済み' : '未決定'}</span></h4><p class="hr-dsub">命ごとに担当を選び、「決定」で決める（★は志願した者。志願を採れば親しさ+3、気の進まない者に押しつければ−2、退けた志願者は−1。能は向いた能力。長丁場の途中で替えると一か月分遅れる）。決めなくても、今の担当のまま月の終わりに首尾が出る。</p>${tabaMsg ? `<p class="hr-bldres">${esc(tabaMsg)}</p>` : ''}${items.length ? `<div class="tbl-wrap"><table class="hr-taba"><thead><tr><th>命</th><th>種類・期日</th><th>志願</th><th>担当</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="hr-none">いま振る小役はない。上旬の評定で受ける。</p>'}<div class="hr-dacts"><button class="hr-btn" data-h="sho-vol">志願のとおりに埋める</button><button class="hr-btn primary" data-h="sho-fix" ${dup.size || !items.length ? 'disabled' : ''}>決定</button><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>${jo}${bg}${ryo}</div>`;
  }
  if (d.kind === 'ronko') { // 論功行賞: 手柄を自分・寄子・家臣に配る
    const r = YO.ronkoOf(st); if (!r) return '<div class="hr-dlg"><p class="hr-none">論功行賞は済んだ。</p><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>';
    const used = Object.values(ronkoAlloc).reduce((a, b) => a + b, 0), meId = st.hero!.id;
    const rows = YO.ronkoCands(st).map((g) => { const n = ronkoAlloc[g.id] ?? 0, kind = g.id === meId ? '自分' : YO.yorikoOf(st).includes(g) ? '寄子' : '家臣'; return `<div class="hr-person">${face(g.id, 44) || ''}<div class="hr-pi"><b>${esc(g.name)}</b><span>${kind}・${rankName(st, g)}${g.id === meId ? '' : `・親しさ${st.hero!.rel[g.id] ?? 0}`}</span></div><div class="hr-pa"><button class="hr-btn sm" data-h="rk-minus" data-id="${g.id}" ${n ? '' : 'disabled'}>−</button><b class="hr-rk">${n}</b><button class="hr-btn sm" data-h="rk-plus" data-id="${g.id}" ${used < r.pool ? '' : 'disabled'}>＋</button></div></div>`; }).join('');
    return `<div class="hr-dlg"><h4 class="hr-sub">論功行賞 ― ${esc(r.foe)}との合戦（手柄${r.pool}・あと${r.pool - used}）</h4><p class="hr-dsub">手柄一つで功績+5・親しさ+3。配られなかった寄子・家臣は不満を抱く（親しさ−3）。自分に半分を超えて取ると、名声−1。</p>${rows}<div class="hr-dacts"><button class="hr-btn primary" data-h="rk-done">沙汰を下す</button></div></div>`;
  }
  if (d.kind === 'offers') { // 誘い: 条件を並べて比べ、受ける・吊り上げる（一度だけ）・断る
    const os = SA.offersOf(st);
    const rows = os.map((o) => { const L = st.clans[o.clan].leader!; return `<div class="hr-offerc"><div class="hr-who">${face(L, 64) || ''}<div><b>${esc(clanName(st, o.clan))}家</b>${o.match ? '<span class="hr-rel">札が合う</span>' : ''}<p class="hr-dsub">${R.RANK_NAME[o.rank]}・俸禄月${o.pay}貫・支度金${o.shitaku}貫</p><p class="hr-dsub">役目: ${esc(o.yaku)}・${esc(o.follow)}・返事は${Math.max(0, o.until - st.turn)}か月のうちに</p></div></div>
      <div class="hr-dacts"><button class="hr-btn sm primary" data-h="of-acc" data-id="${o.clan}">受ける</button><button class="hr-btn sm" data-h="of-raise" data-id="${o.clan}" ${o.raised ? 'disabled title="もう吊り上げた"' : ''}>吊り上げる${o.raised ? '（済）' : `（見込み${Math.round(SA.raiseChance(st, o) * 100)}%）`}</button><button class="hr-btn sm" data-h="of-no" data-id="${o.clan}">断る</button></div></div>`; }).join('');
    return `<div class="hr-dlg"><h4 class="hr-sub">誘い（${os.length}）</h4>${offerMsg ? `<p class="hr-dsub hr-ofmsg">${esc(offerMsg)}</p>` : ''}<p class="hr-dsub">名を上げた土地の近くの家から来た誘い。吊り上げは一度だけ（通れば条件が上がり、通らなければ相手が引く）。歳をとるほど条件は落ちる。</p>${rows || '<p class="hr-none">いまは誘いがない。</p>'}<button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  if (d.kind === 'person') {
    const g = st.generals[d.id]; if (!g) return '';
    const v = st.hero!.rel[g.id] ?? 0, mk = SK.masterSkill(g);
    return `<div class="hr-dlg"><div class="hr-who">${face(g.id, 128) || ''}<div><b>${esc(g.name)}</b><p class="hr-dsub">${g.clan ? `${esc(clanName(st, g.clan))}・${rankName(st, g)}` : '浪人'}${isGov(st, g) ? '・城主' : ''}・武${g.bra} 知${g.int} 統${g.lea} 魅${g.cha}</p><p class="hr-dsub">${H.RELNAME(v)}（親しさ${v}）${g.id !== st.hero!.id ? `・${esc(NJ.najimiText(st, g))}` : ''}${(() => { const me0 = st.generals[st.hero!.id]; return me0.clan && st.clans[me0.clan].leader === g.id && g.id !== me0.id ? `・主君との親しさ${st.hero!.favor}（主君の目に映る自分。取り立て・評定・城を預けるかに効く）` : ''; })()}${mk ? `・${SK.SKILL_NAME[mk]}の名人（${SK.masterCap(g)}段まで教えられる）` : ''}</p></div></div>${pMsg ? `<p class="hr-bldres">${esc(pMsg)}</p>` : ''}<div class="hr-dacts">${personActs(st, g)}</div><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  }
  const at = d.kind, name = at === 'dojo' ? '道場' : '寺';
  const train = `<button class="hr-btn sm" data-h="train" data-id="${at}" ${st.hero!.gold < H.HERO.TRAIN_COST ? 'disabled' : ''} title="${at === 'dojo' ? '武勇か統率' : '知略か魅力'}が上がることがある">稽古する（${at === 'dojo' ? '武勇・統率' : '知略・魅力'}・${H.HERO.TRAIN_COST}貫）</button>`;
  const selfs = CR.heroPlay(st) ? SK.selfList(at).map((k) => { const why = SK.skillBlock(st, k); return `<button class="hr-btn sm" data-h="study" data-id="${k}" ${why ? `disabled title="${esc(why)}"` : `title="${esc(SK.SKILL_DESC[k])}"`}>独学: ${SK.SKILL_NAME[k]}（${SK.lv(st, k)}段・${SK.skillCost(st, k)}貫）</button>`; }).join('') : '';
  const ms = CR.heroPlay(st) ? H.townsfolk(st, st.hero!.town).filter((g) => SK.masterSkill(g) && SK.SKILL_AT[SK.masterSkill(g)!] === at) : [];
  return `<div class="hr-dlg"><h4 class="hr-sub">${esc(st.castles[st.hero!.town].name)}の${name}</h4><p class="hr-dsub">${at === 'dojo' ? '武芸・築城・忍術' : '弁舌・算術・茶道'}は、ここで独学すれば${SK.SK.SELF_MAX}段まで。その先はその道の名人に、屋敷で師事を願う。${ms.length ? `この城下の名人: ${ms.map((g) => `${esc(g.name)}（${SK.SKILL_NAME[SK.masterSkill(g)!]}）`).join('・')}` : ''}</p><div class="hr-dacts">${train}${selfs}${at === 'dojo' && SY.opens(st, 'keiko') ? '<button class="hr-btn sm" data-h="ban-keiko" title="槍働きの盤を試す（手柄も傷も残らず、旬も使わない）">盤で稽古する（試し）</button>' : ''}</div><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
}
// 会った相手にできること（画面の窓に出す）
// 寄親から命を仰ぐ・首尾を報告する札（足軽組頭・足軽大将。よそにいれば使い・文で）
function meiBtn(st: GameState, away: boolean) {
  const q = st.hero!.quest, done = !!q && q.done >= q.need;
  if (q && !done) return '';
  const used = !q && (st.hero!.yoriMeiAt === st.turn || st.hero!.declined === st.turn);
  return `<button class="hr-btn sm${used ? '' : ' primary'}" data-h="yori-mei" ${used ? 'disabled title="寄親から命を仰ぐのは月に一度"' : ''}>${done ? `首尾を報告する${away ? '（文で）' : ''}` : `命を仰ぐ${away ? '（使いを出す）' : ''}`}</button>`;
}
// 贈る（整理 6）: 相手で効き目が変わる一つの札。主君には名物の献上、離反工作の届く敵には誼を結ぶ贈り物、ほかは進物
function giftBtns(st: GameState, g: General): string {
  const me = H.heroOf(st)!, plain = `<button class="hr-btn sm" data-h="gift" data-id="${g.id}" ${st.hero!.goods < 1 && st.hero!.gold < H.HERO.GIFT_COST ? 'disabled' : ''}>贈る（進物）</button>`;
  if (g.id === H.lordOf(st)?.id && MB.owned(st).length) return plain + MB.owned(st).map((m) => `<button class="hr-btn sm" data-h="kenmei" data-id="${m.id}" ${g.loc !== st.hero!.town || st.hero!.field ? 'disabled title="主君の城下で"' : ''}>名物を献上（${esc(m.name)}）</button>`).join('');
  if (me.clan && g.clan && g.clan !== me.clan && SY.opens(st, 'rihan') && LD.tierOf(st) >= 4 && RHN.rihanTargets(st, me.clan).includes(g) && !RHN.ripe(g, me.clan)) {
    const w = rihanWorker(st), c = RHN.RIHAN.COST.okuri;
    return `<button class="hr-btn sm" data-h="rh-do" data-id="${g.id}:okuri" ${st.hero!.gold < c ? 'disabled' : ''} title="離反工作の贈り物: 主家より自分の家との誼を深める">贈る（誼を結ぶ・${c}貫・${Math.round(RHN.rihanChance(st, w, g, 'okuri', me.clan) * 100)}%）</button>`;
  }
  return plain;
}
// 方面の与力の人事（PLAN_v3 2-5・engine/homenjin.ts）: 恩賞と、方面の城の城主に据える
function homenActs(st: GameState, g: General) {
  const ob = HJ.onshoBlock(st, g); if (ob === '方面を任されていない' || ob === '方面の与力だけ') return '';
  const on = `<button class="hr-btn sm" data-h="hj-on" data-id="${g.id}" ${ob ? `disabled title="${esc(ob)}"` : ''}>恩賞（方面の蔵から${HJ.HJIN.ONSHO}貫・心服${SP.shinOf(st, g)}）</button>`;
  const gov = HJ.govSeats(st).filter((c) => c.governor !== g.id).map((c) => { const why = HJ.govBlock(st, g, c), cur = c.governor ? st.generals[c.governor] : null; return `<button class="hr-btn sm" data-h="hj-gov" data-id="${g.id}:${c.i}" ${why ? `disabled title="${esc(why)}"` : ''}>${esc(c.name)}の城主に（今${cur ? esc(cur.name) : 'なし'}）</button>`; }).join('');
  return `<span class="hr-rel">方面の与力</span>${on}${gov}`;
}
function personActs(st: GameState, g: General) {
  if (g.id === st.hero!.yorioya && YO.yoriAway(st, g)) return `${YO.needsYori(st) ? meiBtn(st, true) : ''}<span class="hr-rel">寄親（${g.status === 'army' ? '出陣中' : `${esc(st.castles[g.loc].name)}にいる`}）</span><button class="hr-btn sm" data-h="fumi" ${(st.hero as { fumi?: number }).fumi === st.turn ? 'disabled title="文は月に一度"' : ''}>文を送る（月に一度・親しさが少し上がる）</button>`;
  const me = H.heroOf(st)!, v = st.hero!.rel[g.id] ?? 0;
  return `${homenActs(st, g)}${KS.canRecruit(st, g) || KS.canPoach(st, g) || (RP.isRonin(st) && g.status === 'ronin' && !RP.isFollower(st, g)) || YO.yorikoOf(st).includes(g) ? '<button class="hr-btn sm ghost" data-h="fk-open">人材の窓で（召し抱え・引き抜き・推挙）</button>' : ''}${(() => { if (!SY.opens(st, 'plot') || g.clan !== me.clan || v < PL.EN.PACT_REL || (st.hero!.retainers ?? []).includes(g.id) || g.id === H.lordOf(st)?.id) return ''; const why = PL.pactBlock(st, g); return why === '約束を取りつけてある' ? '<span class="hr-rel">謀反の味方</span>' : `<button class="hr-btn sm" data-h="pact" data-id="${g.id}" ${why ? `disabled title="${esc(why)}"` : ''}>内々に誘う</button>`; })()}${(() => { if (!SY.opens(st, 'family') || st.hero!.wife || !st.hero!.ie || g.clan !== me.clan || g.rank > FA.FAM.WED_RANK || (st.year - (g.born ?? st.year - 30)) < FA.FAM.WED_AGE || v < 30) return ''; const why = FA.wedBlock(st, g); return `<button class="hr-btn sm" data-h="wed" data-id="${g.id}" ${why ? `disabled title="${esc(why)}"` : ''}>縁組を申し込む</button>`; })()}${(() => { const k = SY.opens(st, 'master') ? SK.masterSkill(g) : null; if (!k || g.status === 'young') return ''; const why = SK.skillBlock(st, k, g); return `<button class="hr-btn sm" data-h="mstudy" data-id="${g.id}" ${why ? `disabled title="${esc(why)}"` : `title="${esc(SK.SKILL_DESC[k])}"`}>師事を願う（${SK.SKILL_NAME[k]}・${SK.masterCap(g)}段まで）</button>`; })()}${(() => { if (!YO.needsYori(st) || g.clan !== me.clan || g.rank > 1 || g.id === H.lordOf(st)?.id) return ''; if (g.id === st.hero!.yorioya) return `${meiBtn(st, false)}<span class="hr-rel">寄親</span>`; const why = YO.switchBlock(st, g); return `<button class="hr-btn sm" data-h="yori-sw" data-id="${g.id}" ${why ? `disabled title="${esc(why)}"` : ''}>寄親に願う</button>`; })()}${(() => { const d = ONK.onDebt(st, g); if (!d) return ''; return `<span class="hr-rel">恩がある（${ONK.ONWHY_NAME[d.why]}）</span>` + ONK.TANOMI_KINDS.map((k) => { const why = ONK.tanomiBlock(st, g, k); return `<button class="hr-btn sm" data-h="ongaeshi" data-id="${g.id}:${k}" ${why ? `disabled title="${esc(why)}"` : ''}>${ONK.TANOMI_NAME[k]}</button>`; }).join(''); })()}<button class="hr-btn sm" data-h="visit" data-id="${g.id}">訪ねる</button>${giftBtns(st, g)}`;
}
// 槍働きの盤の駒の色: 味方は自家の色、敵はその合戦の敵将の家の色
const banColors = (st: GameState, foe?: string) => { const me = H.heroOf(st)!, fc = foe ? st.generals[foe]?.clan : null; return { me: me.clan ? st.clans[me.clan]?.color : undefined, foe: fc ? st.clans[fc]?.color : undefined }; };
// 寄親と同輩（足軽組頭・足軽大将）: 寄親との親しさと推挙の見込み、張り合う同輩
function yorikoLine(st: GameState) {
  const ys = YO.yorikoOf(st);
  return `<div class="hr-quest"><b>寄子</b> ${ys.length ? ys.map((g) => `${esc(g.name)}（${rankName(st, g)}・親しさ${st.hero!.rel[g.id] ?? 0}）`).join('・') : 'まだ付いていない（月が変わると付く）'}<span>屋敷で推挙できる。率いた合戦のあとは論功行賞</span></div>`;
}
function yoriLine(st: GameState) {
  const y = YO.yoriOf(st), r = YO.rivalOf(st), need = YO.suisenNeed(st), v = y ? st.hero!.rel[y.id] ?? 0 : 0;
  return `<div class="hr-quest"><b>寄親</b> ${y ? `${esc(y.name)}（${rankName(st, y)}・親しさ${v}）<span>${v >= need ? '<em>推挙を得られる</em>' : `取り立ての推挙は親しさ${need}から`}</span>` : (st.hero!.yorioya && st.generals[st.hero!.yorioya] ? `${esc(st.generals[st.hero!.yorioya].name)}を失った（月が変わると主君が新しい寄親を付ける）` : 'まだ付いていない（月が変わると主君が付ける）')}${r ? `　<b>同輩</b> ${esc(r.name)}（${rankName(st, r)}）` : ''}</div>`;
}
// 預けている者（家臣の枠を超えて主家に預けた配下）: 枠が空けば呼び戻せる
function skillNote(st: GameState) {
  const sks = (Object.keys(SK.SKILL_NAME) as SK.SkillKey[]).filter((k) => SK.expOf(st, k) > 0).map((k) => `${SK.SKILL_NAME[k]}${SK.lv(st, k)}段`).join('・');
  return `<p class="hr-note"><b>技能</b> ${sks || 'まだない'}（大きな城下の道場・寺で独学すれば一段まで。その先は名人に屋敷で師事する。名人の居所は茶屋の噂で）</p>`;
}
// 家の格（屋敷の普請）・名物・茶会（物語の外の、家を立てた主人公）
function houseHtml(st: GameState) {
  if (!st.hero!.ie) return '';
  const k = MB.kakuOf(st), kb = MB.kakuBlock(st), next = MB.KAKU.COST[k];
  const kaku = `<button class="hr-spot" data-h="kaku" ${kb ? 'disabled' : ''}><b>屋敷を普請する${next ? `（${next.toLocaleString('ja-JP')}貫）` : ''}</b><span>いま${MB.KAKU.NAME[k]}（家の格${k}）。${kb ? esc(kb) : `格${k + 1}へ: 手勢+${MB.KAKU.SHU}・名声+${MB.KAKU.FAME}・主君との親しさ+${MB.KAKU.FAVOR}${(k + 1) % 2 === 0 ? '・家臣の枠+1' : ''}。掛かりは月${(k + 1) * MB.KAKU.UPKEEP}貫（1旬）`}</span></button>`;
  const L = H.lordOf(st), atLord = !!L && !st.hero!.field && L.loc === st.hero!.town;
  const ms = MB.owned(st).map((m) => `<div class="hr-person"><div class="hr-pi"><b>${esc(m.name)}</b><span>${m.kind}・${m.price.toLocaleString('ja-JP')}貫の名物</span></div></div>`).join('');
  const cb = MB.chakaiBlock(st);
  const cha = MB.owned(st).length ? `<button class="hr-spot" data-h="chakai" ${cb ? 'disabled' : ''}><b>茶会を開く（${MB.CHAKAI.COST}貫）</b><span>${cb ? esc(cb) : `この城下の武将を招き、みなと親しくなる・名声+${MB.CHAKAI.FAME}（1旬）`}</span></button>` : '';
  const Hx = st.hero!;
  const fam = `<p class="hr-note"><b>家族</b> ${Hx.wife ? `妻（${esc(Hx.wife.name)}）` : '妻はいない（懇意の重臣に縁組を申し込める）'}${(Hx.kids ?? []).length ? `・子 ${(Hx.kids ?? []).map((k) => { const g = k.gid ? st.generals[k.gid] : null; return g ? `${esc(g.name)}（${st.year - k.born}歳・一門の家臣）` : `${esc(k.name)}（${st.year - k.born}歳）`; }).join('・')}` : ''}${FA.heirSon(st) ? `。跡継ぎ: ${esc(FA.heirSon(st)!.name)}${FA.heirIsYoshi(st) ? '（親しい家臣を養子に）' : ''}` : ''}${(Hx.gen ?? 1) > 1 ? `（${Hx.gen}代目）` : ''}</p>`;
  const skl = skillNote(st);
  return `<h4 class="hr-sub">${esc(CR.houseName(st))}（家の蔵${st.hero!.gold.toLocaleString('ja-JP')}貫・手勢${st.hero!.ie.shu}）</h4>${fam}${skl}${kaku}${ms ? `<h4 class="hr-sub">名物（献上は主君を訪ねて「贈る」から${atLord ? '' : '・主君の城下で'}）</h4>${ms}` : ''}${cha}<h4 class="hr-sub">人</h4>`;
}
function travelHtml(st: GameState) {
  const Hh = st.hero!, me = H.heroOf(st)!;
  const cost = H.costMap(st);
  const jun = (hex: number) => { const c = cost.get(hex); return c === undefined ? '—' : `${Math.max(1, Math.ceil(c / H.HERO.MP))}旬`; };
  const ids = new Set<number>();
  for (const c of clanCastles(st, me.clan!)) ids.add(c.i);
  if (Hh.quest) ids.add(Hh.quest.castle);
  const L = H.lordOf(st);
  if (L) ids.add(L.loc);
  for (const c of st.castles) if ((cost.get(c.hex) ?? Infinity) <= H.HERO.MP * 3) ids.add(c.i);
  if (!Hh.field) ids.delete(Hh.town);
  const key = (c: { i: number }) => Number(c.i === L?.loc || Hh.quest?.castle === c.i); // 主君・主命の城を先に
  const list = [...ids].map((i) => st.castles[i]).sort((a, b) => key(b) - key(a) || (cost.get(a.hex) ?? 999) - (cost.get(b.hex) ?? 999)).slice(0, 12);
  const dest = Hh.dest !== null && Hh.dest !== undefined ? Hh.dest : null;
  if (HA.leading(st)) return '<p class="hr-note">総大将として軍勢を率いている。地図の明るいマスを押せば進み（残りの足の分だけ）、赤い枠の敵の城・軍勢を押せば出陣を命じる。合戦は月の終わりに起きる。</p>';
  if (H.inArmy(st)) return '<p class="hr-note">陣中では軍勢とともに動く。地図は見るだけ。離れるなら「城下」の「陣を離れる」。</p>';
  return `<p class="hr-note">地図で行き先のマスを押す。明るいマスは1旬で行ける所（平地1・森と川2・山3、1旬に${H.HERO.MP}まで）。遠い所を選べば、その方へ1旬ぶん進む。城のマスに止まればその城下に入る（他国の城下にも入れる）。</p>
    ${dest !== null ? `<button class="hr-spot main" data-h="goon"><b>続けて進む</b><span>${esc(castleAt(st, dest)?.name ?? PROVINCES[HEXES[dest].p].name + 'の野')}へ（あと${jun(dest)}ほど）</span></button>` : ''}
    ${list.map((c) => {
    const tags = [c.i === L?.loc ? '主君' : '', Hh.quest?.castle === c.i ? '主命' : ''].filter(Boolean);
    return `<button class="hr-town-row" data-h="goto" data-id="${c.hex}"><b>${esc(c.name)}</b><span>${c.owner ? esc(clanName(st, c.owner)) : '国人'}${c.owner === me.clan ? '' : '（他国）'}</span>${tags.map((x) => `<em>${x}</em>`).join('')}<i>${jun(c.hex)}</i></button>`;
  }).join('')}`;
}
// 商い: この城下の特産を仕入れ、持っている荷をここで売る（遠くの町・商いの要所ほど高い）
// 領主（物語の外）が城下に出ている: 城の政・割り振り・方面の差配・主家との縁は領主の画面にある
// 城の政は領の窓（その城に絞る）一本。この面は、窓を開く札だけ
function castleHtml(st: GameState) {
  const c = M.canGovern(st) ? st.castles[st.hero!.town] : null;
  return `${c ? `<button class="hr-spot main" data-h="ryo-open" data-id="${c.i}"><b>城の政 ― ${esc(c.name)}</b><span>開発・商業・新田・普請・見回りなど</span></button>` : '<p class="hr-none">城の政は上の「内政」（領の窓）から。</p>'}<button class="hr-spot dim" data-h="pane" data-id="spots"><b>城下へ戻る</b><span></span></button>`;
}
// 方面の降伏の勧め（第19段・engine/toritsugi.ts）: 担当の家を先に。担当の外の家にも勧められる（血を流さないので願い出は要らない）
function kosanHtml(st: GameState) {
  const tb = TRI.toriBlock(st); if (tb && !tb.includes('月に一度')) return '';
  const g0 = HS.goalOf(st)?.clan;
  const ks = TRI.toriTargets(st).sort((a, b) => Number(b.clan === g0) - Number(a.clan === g0) || Number(b.kosan.ok) - Number(a.kosan.ok) || b.kosan.p - a.kosan.p).slice(0, 6);
  if (!ks.length) return '';
  const btn = (t: TRI.ToriTarget) => { const off = tb ?? (t.kosan.ok ? '' : t.kosan.reason); return `<button class="hr-btn sm" data-h="tr-do" data-id="${t.clan}:kosan" ${off ? `disabled title="${esc(off)}"` : ''}>${esc(t.name)}家${t.clan === g0 ? '（担当）' : ''}（${t.kosan.ok ? `${Math.round(t.kosan.p * 100)}%` : esc(t.kosan.reason)}）</button>`; };
  const why = ks.filter((t) => t.kosan.ok && t.kosan.why.length).map((t) => `${esc(t.name)}家: ${esc(t.kosan.why.join('・'))}`).join('　');
  return `<p class="hr-note">降伏を勧める${tb ? `（${esc(tb)}）` : ''}: ${ks.map(btn).join('')}</p><p class="hr-dsub">費え${TRI.TORI.COST.kosan}貫（${RYK.azuFront(st) ? '方面の蔵' : '蔵'}から）・1旬・月に一度。降れば城は戦わずに方面に入り、当主は与力になる。担当の外の家にも勧められる。方面の軍勢が城を囲めば、兵が多ければ通りやすい。${why ? `<br>${why}` : ''}</p>`;
}
// 方面の評定（第26段・engine/hhyojo.ts）: 方針と目標を決め、与力の申し出を認めるか、与力を指して役目を命じる。降伏の勧めもここで
function hhyoHtml(st: GameState) {
  const f = CR.homenOf(st), why = HY.hhyoBlock(st);
  if (!f || why) return `<div class="hr-dlg"><p class="hr-none">${esc(why ?? '方面を任されていない')}</p><button class="hr-btn hr-dclose" data-h="dlg-close">閉じる</button></div>`;
  const hy = HY.hhyoOpen(st)!, os = HY.ordersOf(st);
  const okC = (o: string | null) => HS.allowedClan(st, o);
  const polB = (['attack', 'defend', 'build'] as const).map((p) => `<button class="hr-btn sm${f.policy === p ? ' on' : ''}" data-h="hj-pol" data-id="${p}">${R.FRONT_POLICY_NAME[p]}</button>`).join('');
  const tgs = f.policy === 'attack' ? [...HJ.jinClans(st).filter((c) => okC(c)).map((c) => [`clan:${c}`, `${clanName(st, c)}家`]), ...HJ.jinCastles(st).filter((c) => okC(c.owner)).slice(0, 6).map((c) => [`castle:${c.i}`, c.name])] : [];
  const tg = f.policy === 'attack' ? `<p class="hr-note">攻略目標: ${tgs.map(([k, n]) => `<button class="hr-btn sm${f.target === k ? ' on' : ''}" data-h="hj-tgt" data-id="${k}">${esc(n)}</button>`).join('') || '<span class="hr-none">攻められる担当の家が届かない</span>'}</p>` : '';
  const others = f.policy === 'attack' && HS.goalOf(st) ? HJ.jinClans(st).filter((c) => !okC(c)) : [];
  const ask = others.length ? `<p class="hr-dsub">担当外の家を攻める願い出（許されれば${HS.YURUSHI.MONTHS}か月。月に一度）: ${others.map((c) => { const w = HS.yurushiBlock(st, c); return `<button class="hr-btn sm ghost" data-h="hj-ask" data-id="${c}" ${w ? `disabled title="${esc(w)}"` : ''}>${esc(clanName(st, c))}家 ${Math.round(HS.yurushiChance(st, c) * 100)}%</button>`; }).join('')}</p>` : '';
  const pol = `<p class="hr-note">方針: ${polB}</p>${tg}${ask}`;
  const ms = HY.members(st);
  const row = (g: General) => {
    const p = hy.props.find((x) => x.who === g.id), o = os[g.id], n = SP.shinOf(st, g), a = HY.armyOf(st, g), c = HY.seatOf(st, g);
    const where = `${a ? `${a.troops.toLocaleString('ja-JP')}人を率いる` : c ? `${c.name}${c.governor === g.id ? '城主' : ''}` : ''}`;
    const pc = p ? HY.propChance(st, g, p.kind) : null;
    const said = p ? `「${esc(HY.propLine(st, p))}」${pc !== null ? `<small>見込み${Math.round(pc * 100)}%</small>` : ''}` : `<span class="hr-none">${n < SP.SHIN.LOW ? '黙っている' : '申し出はない'}</span>`;
    const st0 = o ? `<b class="hy-on">役目: ${HY.HKIND_NAME[o.kind]}${o.kind === 'shutsujin' && o.target !== undefined ? `（${esc(st.castles[o.target].name)}へ）` : ''}${o.forced ? '・命じた' : ''}</b> <button class="hr-btn sm ghost" data-h="hy-cancel" data-id="${g.id}">解く</button>`
      : p?.st === 'ask' ? `<button class="hr-btn sm" data-h="hy-ok" data-id="${g.id}">認める</button><button class="hr-btn sm ghost" data-h="hy-no" data-id="${g.id}">退ける</button>`
      : p?.st === 'no' ? '<span class="hr-none">退けた</span>' : '';
    const cmd = `<button class="hr-btn sm${hySel === g.id ? ' on' : ''}" data-h="hy-cmd" data-id="${g.id}">命じる</button>`;
    const pick = hySel === g.id ? `<div class="hr-pa" style="flex-wrap:wrap">${(['shutsujin', 'choryaku', 'chohei', 'fushin', 'tanren', 'shogyo', 'kaihatsu'] as HY.HKind[]).map((k) => { const w = HY.kindBlock(st, g, k); return `<button class="hr-btn sm${HY.HHYO.KINDS[hy.policy].includes(k) ? '' : ' ghost'}" data-h="hy-do" data-id="${g.id}:${k}" ${w ? `disabled title="${esc(w)}"` : ''}>${HY.HKIND_NAME[k]}</button>`; }).join('')}</div>` : '';
    return `<div class="hy-row">${face(g.id, 44)}<div class="hy-body"><p class="hr-note"><button class="hr-btn sm ghost" data-h="meet" data-id="${g.id}">${esc(g.name)}</button> ${SP.shinLabel(n)}（心服${n}）・${esc(where)}</p><p class="hy-say">${said}</p><p class="hy-acts">${st0}${cmd}</p>${pick}</div></div>`;
  };
  const asks = hy.props.filter((p) => p.st === 'ask').length;
  const purse = `${RYK.purseName(st)} ${RYK.purseGold(st).toLocaleString('ja-JP')}貫`;
  const carry = Object.keys(HY.lastOrders(st)).length;
  return `<div class="hr-dlg hy-dlg"><h4 class="hr-sub">方面の評定（${f.castles.length}城・${purse}）</h4>
    <p class="hr-dsub">方針を決めると、与力が見合った役目を申し出る。認めるか退けるか、与力を指して役目を命じる（方針の外の役目も）。役目は月の終わりに果たされ、出陣は月の初めに動き出す。${carry ? `評定を開かない月は、前の月の役目（${carry}件）を続ける。` : ''}</p>
    ${jinMsg ? `<p class="hr-bldres">${esc(jinMsg)}</p>` : ''}${pol}
    <h4 class="hr-sub">与力の申し出（${ms.length}人）</h4>${ms.length ? ms.map(row).join('') : '<p class="hr-none">方面に与力も城主もいない</p>'}
    ${kosanHtml(st) ? `<h4 class="hr-sub">外交</h4>${kosanHtml(st)}` : ''}
    <div class="hr-pa"><button class="hr-btn" data-h="hy-all" ${asks ? '' : 'disabled'}>申し出をみな認める（${asks}件）</button><button class="hr-btn hr-dclose" data-h="dlg-close">評定を終える</button></div></div>`;
}
function hyBtn(st: GameState) {
  if (HY.hhyoBlock(st)) return '';
  const n = Object.keys(HY.ordersOf(st)).length, held = HY.heldThisMonth(st);
  return `<button class="hr-spot${held ? '' : ' main'}" data-h="hy-open"><b>方面の評定${held ? '（今月は開いた）' : 'を開く'}</b><span>方針 ${esc(HY.policyText(st))}。与力の申し出を聞き、役目を命じる${n ? `（役目${n}件）` : ''}。降伏の勧めも</span></button>`;
}
// 方面の差配（方面軍団長）と、主家との縁（謀反・出奔）
let rebelArm = 0, leaveArm = false;
function homenHtml(st: GameState) {
  const f = CR.homenOf(st), me = H.heroOf(st)!;
  let body = '';
  if (f) {
    const arms = FR.frontArmies(st, f);
    body = `<h4 class="hr-sub">方面（${f.castles.length}城）</h4><p class="hr-note">${f.castles.map((i) => `${esc(st.castles[i].name)}${st.castles[i].owner === me.clan ? '' : '（失）'}`).join('・')}</p>
      ${hyBtn(st)}<p class="hr-note">軍勢: ${arms.length ? arms.map((a) => `${esc(st.generals[a.main]?.name ?? '？')}隊${a.troops.toLocaleString('ja-JP')}人（${esc(HJ.gekoLabel(st, a))}）`).join('・') : 'まだない'}</p>
      <h4 class="hr-sub">与力の心服</h4>${HS.yorikiOf(st).length ? HS.yorikiOf(st).map((g) => { const n = SP.shinOf(st, g); return `<p class="hr-note"><button class="hr-btn sm ghost" data-h="meet" data-id="${g.id}">${esc(g.name)}</button> ― ${SP.shinLabel(n)}（心服${n}・親しさ${st.hero!.rel[g.id] ?? 0}・主家への恩${Math.round(g.on ?? 60)}）</p>`; }).join('') + '<p class="hr-dsub">心服が60を割ると下知を渋ることがあり、30を割ると病と称して陣触に応じないことがある。恩賞・茶会・先鋒の願いを容れて上げる</p>' : '<p class="hr-note">与力はいない</p>'}
      ${(() => { const u = HS.homenUtagaiOf(st); return u.why.length ? `<h4 class="hr-sub">主君の疑いの種（毎月+${u.n}）</h4>${u.why.map((w) => `<p class="hr-note">${esc(w)}</p>`).join('')}` : ''; })()}
      <h4 class="hr-sub">方面の目標</h4><p class="hr-note">${esc(HS.goalText(st) ?? 'まだ言い渡されていない（評定で主君から言い渡される）')}</p><p class="hr-note">方面の政は「内政」（領の窓）で、方面の城すべてを方面の蔵から。攻め先は主君が任せた担当の家（願い出て許された家も）。担当の家から落とした城は方面に、ほかの家の城は主家の直轄に入る。</p>`;
  }
  const rb = CR.canRebel(st);
  const lord = me.clan ? clanName(st, me.clan) : '';
  const rebelB = `<button class="hr-spot${rebelArm ? ' main' : ' dim'}" data-h="rebel" ${rb ? 'disabled' : ''}><b>${rebelArm === 0 ? '謀反を起こす' : rebelArm === 1 ? 'まことに背くか' : '旗を翻す'}</b><span>${rb ? esc(rb) : rebelArm === 0 ? `${esc(lord)}家に背き、${f ? '方面の城と軍勢' : '治める城'}ごと家を立てる。成れば大名として遊ぶ` : rebelArm === 1 ? 'もう一度押すと、主家に弓を引く覚悟を決める' : 'もう一度押すと謀反を起こす。後へは引けない'}</span></button>`;
  const hasCastle = st.hero!.fuchu !== undefined || (st.hero!.ryo ?? []).length > 0;
  const leaveB = `<button class="hr-spot dim" data-h="shuppon"><b>${leaveArm ? 'まことに出奔する' : '出奔する'}</b><span>${leaveArm ? `もう一度押すと${hasCastle ? '城を返し、' : ''}家臣を連れて浪人になる` : `${esc(lord)}家に暇を乞い、家臣を連れて浪人になる${hasCastle ? '（城は返す）' : ''}。浪人になれば、他家の当主の城下で仕官を願える（${esc(lord)}家には2年戻れない）`}</span></button>`;
  const ps = PL.plotSummary(st);
  const prep = `<p class="hr-note"><b>謀反の備え</b> 味方の約束: ${ps.pact.length ? ps.pact.map((g) => `${esc(g.name)}${PL.pactCastles(st).some((i) => st.castles[i].governor === g.id) ? '（城ごと）' : ''}`).join('・') : 'なし（屋敷で「友」の武将を内々に誘う）'}。密約: ${ps.secret ? `${esc(clanName(st, ps.secret))}家（家を立てれば盟を結び、援軍が来る）` : 'なし（他家の当主の城下で持ちかける）'}。</p>`;
  const chB = SY.opens(st, 'plot') && me.clan && !st.hero!.field && !H.inArmy(st) ? `<button class="hr-spot main" data-h="rihan-open"><b>調略</b><span>${LD.tierOf(st) >= 4 ? '離反工作と、' : ''}謀反の備え（家中の味方・他家との密約）</span></button>` : '';
  const gl = GK.gekokuLine(st), gekoL = gl ? `<p class="hr-note"><b>${esc(gl)}</b></p>` : '';
  return `${body}<h4 class="hr-sub">主家との縁</h4>${gekoL}${prep}${chB}${rebelB}${leaveB}<button class="hr-spot dim" data-h="pane" data-id="spots"><b>城下へ戻る</b><span></span></button>`;
}
// 自領の役目（割り振りの窓の段）: 家臣に役目を申し付ける（押すたびに役目が替わる）
// 自分の奉行（城持ちから）: 家臣・与力から置き、自分の領の城すべての開発に効く。城主・部隊と兼ねる
const ROLE_JP: Record<string, string> = { agri: '農政', com: '商業', hyoro: '兵站' };
function bugyoHtml(st: GameState): string {
  const H = st.hero!, me = st.generals[H.id], bk = lordKey(H.id);
  if (!me.clan || !domainCastles(st, bk).length) return '';
  const bs = bugyoOf(st, bk), slots = bugyoSlots(st, bk), c = bugyoCoef(st, bk), cc = bugyoCoef(st, bk, 'com');
  const cands = Object.values(st.generals).filter((g) => g.clan === me.clan && (g.liege === H.id || g.yoriki === H.id) && !isBugyo(g) && [null, '枠がない'].includes(canBugyo(st, g, bk))).sort((a, b) => b.int - a.int).slice(0, 8);
  const row = (g: General, on: boolean) => `<button class="hr-spot" data-h="${on ? 'bugyo-off' : 'bugyo-on'}" data-id="${g.id}" ${!on && bs.length >= slots ? 'disabled' : ''}><b>${esc(g.name)}（知略${g.int}）${on ? `・${ROLE_JP[roleOf(g)]}` : ''}</b><span>${on ? '外す' : bs.length >= slots ? '枠がない' : '奉行に置く'}</span></button>${on ? `<button class="hr-spot" data-h="bugyo-role" data-id="${g.id}"><b>担当を替える</b><span>${ROLE_JP[roleOf(g)]}→${ROLE_JP[roleOf(g) === 'agri' ? 'com' : 'agri']}</span></button>` : ''}`;
  return `<h4 class="hr-sub">奉行（${bs.length}／${slots}人）</h4><p class="hr-dsub">自分の領の城すべて（${domainCastles(st, bk).length}城）の開発を進める。家臣・与力から置き、城主・部隊・小役と兼ねられる。農政の係数${c.coef.toFixed(2)}・商業${cc.coef.toFixed(2)}（奉行がいなければ${R.DEV_NATURAL}）。</p>${bs.map((g) => row(g, true)).join('')}${cands.map((g) => row(g, false)).join('')}`;
}
function myHyojoHtml(st: GameState) {
  if (MH.canHold(st)) return '';
  const os = MH.ordersOf(st), gs = MH.orderable(st);
  if (!gs.length && !Object.keys(os).length) return '';
  const rows = gs.map((g) => { const o = os[g.id]; return `<button class="hr-spot${o ? ' main' : ''}" data-h="yaku" data-id="${g.id}"><b>${esc(g.name)}: ${o ? MH.YAKU_NAME[o.role] : '役目なし'}${o && MH.YAKU_COST[o.role] ? `（${MH.YAKU_COST[o.role]}貫）` : ''}</b><span>${o ? esc(MH.YAKU_DESC[o.role]) : '押すと役目を申し付ける（押すたびに替わる）'}・武${g.bra} 知${g.int} 統${g.lea} 魅${g.cha}</span></button>`; }).join('');
  return `<h4 class="hr-sub">自領の役目（今月）</h4>${rows}`;
}
function tradeHtml(st: GameState) {
  const Hh = st.hero!, c = st.castles[Hh.town];
  if (Hh.field || H.inArmy(st)) return '<p class="hr-none">城下でなければ商いはできない。</p>';
  const o = T.buyOffer(st, c), room = T.capOf(st) - T.loadOf(st);
  const own = c.owner && c.owner !== H.heroOf(st)!.clan ? `（${esc(clanName(st, c.owner))}家の町。関銭一割）` : '';
  const buyRow = o ? `<div class="hr-person"><div class="hr-pi"><b>仕入れ: ${esc(o.name)}</b><span>荷一つ ${o.price}貫${own}</span><span>荷駄 ${T.loadOf(st)}/${T.capOf(st)}・家の蔵${Hh.gold}貫</span></div>
    <div class="hr-pa">${[1, 5].map((n) => `<button class="hr-btn sm" data-h="buy" data-id="${n}" ${room < 1 || Hh.gold < o.price ? 'disabled' : ''}>${n}荷</button>`).join('')}<button class="hr-btn sm" data-h="buy" data-id="999" ${room < 1 || Hh.gold < o.price ? 'disabled' : ''}>買えるだけ</button></div></div>` : '<p class="hr-note">この城下には仕入れられる特産がない。</p>';
  const cargo = Object.entries(Hh.cargo ?? {});
  const sellRows = cargo.length ? cargo.map(([id, cg]) => { const pr = T.sellPrice(st, c, id), avg = Math.round(cg.cost / cg.n); return `<div class="hr-person"><div class="hr-pi"><b>${esc(T.productName(id))} ${cg.n}荷</b><span>ここで荷一つ ${pr}貫（仕入れ ${avg}貫）</span><span class="hr-rel">${pr > avg ? `儲け見込み +${(pr - avg) * cg.n}貫ほど` : '損になる'}</span></div><div class="hr-pa"><button class="hr-btn sm" data-h="sell" data-id="${id}">売る</button></div></div>`; }).join('') : '<p class="hr-none">荷は持っていない。</p>';
  return `<p class="hr-note">特産を仕入れ、遠くの町で売れば儲かる（京・堺・博多などの商いの要所はなお高い）。同じ町で売り続けると値が崩れ、月ごとに戻る。値は月ごとに上下する。荷を持って野を行くと野盗に遭うことがある。仕入れ・売りはそれぞれ1旬。</p>
    ${buyRow}<h4 class="hr-sub">持っている荷</h4>${sellRows}
    <button class="hr-spot dim" data-h="pane" data-id="spots"><b>城下へ戻る</b><span></span></button>`;
}
function diaryHtml(st: GameState) {
  const d = [...st.hero!.diary].reverse().slice(0, 80);
  return `<ol class="hr-diary">${d.map((x) => `<li><small>${dateOf(st, x.turn)}${H.JUN_NAME[Math.min(2, x.jun)]}</small>${esc(x.text)}</li>`).join('')}</ol>`;
}
const dateOf = (st: GameState, turn: number) => { const m0 = (st.startMonth ?? 6) - 1 + turn - 1; return `${(st.startYear ?? 1560) + Math.floor(m0 / 12)}年${(m0 % 12) + 1}月`; };

// ───────── 行い ─────────
// セリフの窓を閉じる: 言葉は消して地の文だけ残し、待たせていた月の報告（と出世の場面）を出す
// 評定の候補（一つを選んで受ける）か、申し付けられた主命（承る／断る）
function hyojoHtml(st: GameState) {
  { const v = RAI.visitOf(st); if (v) return `<div class="hr-offer">${RAI.VISIT_CHOICES[v.kind].map(([k, l], i) => `<button class="hr-btn${i === 0 ? ' primary' : ''}" data-h="visit-ans" data-id="${k}">${esc(l)}</button>`).join('')}</div>`; }
  if (SK.pupilOf(st)) return '<div class="hr-offer"><button class="hr-btn primary" data-h="pupil-teach">教える</button><button class="hr-btn" data-h="pupil-no">断る</button></div>';
  if (YR.duelOf(st)) return '<div class="hr-offer"><button class="hr-btn primary" data-h="duel-yes">受けて立つ</button><button class="hr-btn" data-h="duel-no">退く</button></div>';
  if (YO.ronkoOf(st) && !YR.banPendOf(st)) return '<div class="hr-offer"><button class="hr-btn primary" data-h="ronko">論功行賞を行う</button></div>';
  if (YR.banPendOf(st)) { const P = YR.banPendOf(st)!; const mo = P.mochi ? `<div class="hr-offer hr-mochi"><span class="hr-rel">持ち場: ${BN.MOCHI_NAME[P.mochi]}（寄親の言い渡し）</span>${(['senjin', 'waki', 'teppo', 'gozume'] as const).map((m) => m === P.mochi ? '' : `<button class="hr-btn sm" data-h="ban-mochi" data-id="${m}" ${P.asked ? 'disabled' : ''} title="${esc(BN.MOCHI_DESC[m])}">${BN.MOCHI_NAME[m]}を願う</button>`).join('')}</div>` : ''; return `${mo}<div class="hr-offer"><button class="hr-btn primary" data-h="ban-go">槍を取る（盤で戦う）</button><button class="hr-btn" data-h="ban-auto">任せる（オート）</button></div>`; }
  const hy = st.hero!.hyojo;
  if (!hy || hy.turn !== st.turn) return '<div class="hr-offer"><button class="hr-btn primary" data-h="q-accept">承る</button><button class="hr-btn" data-h="q-decline">断る</button></div>';
  return `<div class="hr-cands">${hy.cands.map((q, i) => `<button class="hr-cand" data-h="q-pick" data-id="${i}"><b>${esc(H.QUEST_NAME[q.kind])}</b><span>${esc(H.questText(st, q))}</span></button>`).join('')}</div><div class="hr-offer"><button class="hr-btn" data-h="q-decline">どれも断る</button></div>`;
}
// ───────── 浪人の演出（engine/roninkake.ts） ─────────
// 掛け合いを省く設定（選ぶところのある場面 ― 誘いの使者・目通り・連歌会 ― は省かない）
const KAKE_KEY = 'sengoku-kake';
function kakeOn() { try { return localStorage.getItem(KAKE_KEY) !== 'off'; } catch { return true; } }
function kakeSet(on: boolean) { try { localStorage.setItem(KAKE_KEY, on ? 'on' : 'off'); } catch { /* 続ける */ } }
function kakeHtml(st: GameState, k: RK.Kake) {
  return `<div class="hr-kake">${k.map((x) => x.who ? `<div class="hr-who sm">${face(x.who, 56) || `<span class="hr-noface" style="width:56px;height:70px;font-size:13px">${esc((x.name ?? RK.CAST[x.who] ?? st.generals[x.who]?.name ?? '').slice(0, 3))}</span>`}<div><b>${esc(x.name ?? st.generals[x.who]?.name ?? RK.CAST[x.who] ?? '')}</b><p>「${esc(x.line)}」</p></div></div>` : `<p class="hr-knarr">${esc(x.line)}</p>`).join('')}</div>`;
}
// 誘いの使者（来たばかり）と城下の噂（掛け合いを省く設定なら噂は出さない）
function ronBeats(st: GameState): Beat[] { return [...RK.newOfferBeats(st), ...(kakeOn() ? RK.rumorBeats(st) : []), ...KK.pendingBeats(st, kakeOn())]; } // 組頭・足軽大将: 寄親・同輩・取り立ての場面
// 場面で選んだ答えの結び: 城下に出して、旬を進める
function ronAfter(st: GameState): boolean {
  { const lt = ZU.takeLord(); if (lt) { inherit(st, [lt]); return true; } } // 跡目の評定の舌戦で家督を継いだ
  { const gt = ZU.takeGeko(); if (gt) { gekokuInherit(st, gt); return true; } } // 下剋上で当主になった
  const t = RK.takeLast() ?? KK.takeLast() ?? ZU.takeLast(); if (!t) return false;
  H.note(st, t); say = { text: t }; save(); render(); void advance(); return true;
}
// 選ぶところのある場面を、行いとして始める（病・月の報告・忙しい時は始めない）
function ronScene(beats: Beat[], scene: string) {
  if (!s || busy || !theater) return;
  dlg = null;
  if (SK.isSick(s)) { say = { text: '病に伏していて、動けない。休んで治すしかない。' }; render(); return; }
  if (flushReport()) return;
  if (!beats.length) return;
  const st = s; bg = scene;
  theater(beats, () => { save(); if (!ronAfter(st)) render(); }, chooser(st), opt(st));
}
// 軍議で決めた攻め方の首尾（夜討ちは盤を開く）
function gungiDone(st: GameState, r: ReturnType<typeof GG.gungi>) {
  if (!r.ok) { say = { text: r.text }; render(); return; }
  if (r.ban) { void openBan(BP.skirmishBan(st, 'youchi'), `${GG.targetCastle(st)?.name ?? ''} ― 夜討ち`, banColors(st)).then(async (b) => { const t2 = `${r.text}${GG.applyYouchi(st, b)}`; H.note(st, t2); say = { text: t2, hold: true }; save(); render(); await advance(); }); return; }
  H.note(st, r.text); say = { text: r.text, hold: true }; save(); render(); void advance();
}
function closeSay() {
  if (!say) return;
  say = { text: say.text };
  showNext();
}
// 閉じずに次の行いをしようとした: 待たせた月の報告があれば、先に見せる
function flushReport(): boolean { const r = NQ.takeReport(); if (!r) return false; report = r; render(); return true; }
// いま出ている知らせを閉じた: 列の頭（月の報告 → 場面 → 次の誘い）を出す。列が空なら、城を預かった月は領主の画面へ
function showNext() {
  const p = NQ.takeNext();
  if (!p) { render(); if (s && pendRyo) { pendRyo = false; maybeRyoshu(s); } return; }
  if (p.k === 'report') { report = p.lines; render(); return; }
  if (p.k === 'say') { say = p.say as typeof say; render(); return; }
  if (!theater || !s || !p.beats.length) { showNext(); return; }
  const st = s; render();
  theater(p.beats, () => { save(); if (NQ.pendHas('say')) { showNext(); return; } if (!ronAfter(st)) showNext(); }, chooser(st), opt(st)); // 次の誘いが待っていれば、場面のあとすぐに
}
async function act(fn: () => H.Act, scene?: string, allowSick = false, kk?: (r: H.Act) => RK.Kake) {
  if (!s || busy) return;
  const keep = dlg?.kind === 'bld' ? dlg.id : null; // 建物の窓から行動した: 結果を窓の中に出し、窓は開いたままに（月をまたぐ・町を離れる時は閉じる）
  dlg = null;
  if (!allowSick && SK.isSick(s)) { say = { text: H.inArmy(s) || HA.leading(s) ? '病に伏していて、動けない。陣中で過ごすか、陣を離れて（軍勢を解いて）城へ下がる。' : '病に伏していて、動けない。休んで治すしかない。' }; render(); return; }
  if (flushReport()) return; // 閉じずに次へ進もうとした: 先に月の報告を見せる
  const r = fn();
  if (H.viaYori(s) && r.text) r.text = r.text.replace(/登城して報告せよ/g, `寄親の${YO.yoriOf(s)!.name}に報告せよ`); // 足軽組頭・足軽大将の主命は寄親へ報告する
  if (!r.ok) { say = { text: r.text }; if (keep && machiable(s)) dlg = { kind: 'bld', id: keep }; render(); return; }
  tehRecord(s);
  if (scene) bg = keep ? 'town' : scene; // 建物の窓からの行動では、町の画面はそのまま（場面の絵も添えない）
  const kake = kk && kakeOn() ? kk(r) : undefined; // 浪人の掛け合い（顔とセリフを二、三行）
  const hold = (!!(r.who && r.line) || !!kake?.length) && !mapMode(s);
  say = kake?.length ? { text: r.text, hold, kake } : { who: r.who, line: r.line, text: r.text, hold, offer: hold && r.offer };
  if (keep && !hold && s.hero!.jun < H.HERO.JUN && machiable(s)) dlg = { kind: 'bld', id: keep };
  await advance();
  if (machiB && say && !dlg && narrow()) root?.querySelector('.hr-scene')?.scrollIntoView({ block: 'start' }); // スマホ: 右の欄の下から行動しても、結果（町の上の知らせ）が見える所へ
}
// 3旬が過ぎたら1か月を進める。月をまたぐ旅は続ける
// 1か月を進める（大名たちの月の処理）。主人公が死ぬか家が滅べば終わりの言葉を返す
async function monthStep(st: GameState, lines: string[]): Promise<string | null> {
  lines.push(...H.heroMonth(st));
  if (frozen(st)) { calendarStep(st); return H.heroEnd(st); } // 第五部: 天下は定まり、世の中は動かない（暦と家・領国のことだけ）
  const n0 = st.log.length;
  const snap = HA.snapLead(st); // 主人公の率いる軍勢は、大名のAIに動かさせない
  await runClanAI(st, st.player);
  HA.restoreLead(st, snap);
  await endTurn(st);
  const won = st.over === 'win'; // 主家が天下を一つにした（本体の勝ち）
  st.over = null; st.scenes = []; st.events = [];
  if (won) { calendarStep(st); if (SY.opens(st, 'lifesum') && st.hero && !st.hero.over) { const ls = CR.lifeSummary(st, 'tenka'); st.hero.over = ls.join('　'); lines.push(...ls); } } // 勝ちの判定で月が止まらないよう、暦は進める
  lines.push(...st.log.slice(n0).filter((l) => l.mine && (l.kind === 'battle' || l.kind === 'castle' || l.kind === 'death')).map((l) => l.text).slice(-10));
  return H.heroEnd(st);
}
async function advance() {
  const st = s!;
  const lines: string[] = [];
  const monthPassed = st.hero!.jun >= H.HERO.JUN;
  const prior = monthPassed && say && !say.offer && say.text ? say : null; // 下旬の行いの結果: 翌月の知らせより先に見せる
  if (st.hero!.jun >= H.HERO.JUN) {
    busy = true; render();
    const end = await monthStep(st, lines);
    busy = false;
    if (end) { report = [...lines, end, SY.opens(st, 'lifesum') ? '一生を終えた。' : '物語はここまで。']; render(); try { localStorage.removeItem(KEY); } catch { /* 続ける */ } return; }
  }
  if (ATM.atomeOf(st) && !dlg) { save(); dlg = { kind: 'atome' }; render(); showDlg(); return; } // 跡目の評定（主君が世を去った）
  { const g = GK.gekokuOf(st); if (g && gekoSeen !== g.turn && !dlg) { gekoSeen = g.turn; save(); dlg = { kind: 'gekoku' }; render(); showDlg(); return; } } // 下剋上: 重臣たちが訴え出た月は窓を開く
  if (monthPassed && FA.inherited(st)) { save(); render(); inherit(st, lines); return; } // 主家の家督を継いだ: 大名プレイへ
  const hadShiro = CR.hasStep(st, 'shiro');
  const cev = monthPassed && CR.careerMonth(st);
  if (cev && !hadShiro && CR.hasStep(st, 'shiro')) pendRyo = true; // 城を預かった: 場面と報告のあと領主の画面へ
  if (cev) { lines.push(...cev.lines); for (const x of cev.lines) H.note(st, x); }
  if (monthPassed && st.hero!.mode !== 'ryoshu') { const mk = [...SN.shuninMonth(st), ...FKS.fukushinMonth(st)]; lines.push(...mk); for (const x of mk) H.note(st, x); } // 一年の目当て（領主の画面の月は ryoshuAfter で）
  if (monthPassed && CR.heroPlay(st)) { // 槍働き（主人公の軍勢が戦った月）。一騎討ちを挑まれたら、受けるか退くかを先に
    if (YR.banPendOf(st) || (st.hero as { banPend?: unknown }).banPend) { const ob = BP.autoBan(st); if (ob) { const t2 = BP.applyBan(st, ob); lines.push(...t2); for (const x of t2) H.note(st, x); } else YR.clearBanPend(st); } // 前の月の槍働きを放っておいた: 任せたことにする
    const am = YR.aftermath(st); lines.push(...am.lines); for (const x of am.lines) H.note(st, x);
    if (!am.ban && !am.duel && YO.ronkoOf(st) && !say?.offer) { const r = YO.ronkoOf(st)!; say = { text: `${r.foe}との合戦を終えた。大将として論功行賞を行い、手柄${r.pool}を寄子・家臣に配る。`, hold: true, offer: true }; }
    if (am.ban) { const P = YR.banPendOf(st)!; say = { text: `${P.foeName}との合戦（${P.won ? '味方の勝ち戦' : '味方の負け戦'}）。隊を率いない身として、自分の槍働きをどうする。盤で戦えば一番槍・敵将との一騎討ち・${P.won ? '追い討ち' : '殿'}で手柄を立てられる。${P.mochi ? `持ち場は${BN.MOCHI_NAME[P.mochi]}（${BN.MOCHI_DESC[P.mochi]}）。ほかの持ち場を一度だけ願い出られる。` : ''}`, hold: true, offer: true }; }
    if (!am.duel && !say?.offer) { const pg = SK.pupilEvent(st, H.townsfolk(st, st.hero!.town), () => Math.random()); if (pg) { const pk = SK.pupilOf(st)!.k; say = { who: pg.id, line: `${H.heroOf(st)!.name}殿の${SK.SKILL_NAME[pk]}、聞き及んでおります。……どうか、教えを乞いたい`, text: `${pg.name}が${SK.SKILL_NAME[pk]}の弟子入りを願ってきた。教えれば親しくなり、謝礼も入る（1旬）。`, hold: true, offer: true }; } }
    if (!am.duel && !say?.offer) { const v = RAI.visitEvent(st, H.townsfolk(st, st.hero!.town), () => Math.random()); if (v) say = { who: v.gid, line: RAI.visitLine(st, v), text: RAI.visitText(st, v), hold: true, offer: true }; } // 来客（寄子・家臣・ほかの武将）
    if (am.duel) { const f = st.generals[am.duel]; say = { who: f.id, line: `そこな武者、名のある者と見た。${f.name}、一騎討ちを所望する！`, text: `敵将${f.name}（武勇${f.bra}）が一騎討ちを挑んできた。受ければ二人だけの盤（道場破りと同じ一対一）で決着をつける（あなたの武勇${H.heroOf(st)!.bra}）。`, hold: true, offer: true }; }
  }
  if (prior) { // 下旬の行いの結果は、月の報告の頭に載せて報告をすぐ出す（結果の窓を閉じるまで報告を待たせると、次に選んだ行いが報告に置き換わり、選び直しになっていた）
    if (say !== prior && say) NQ.hold({ k: 'say', say });
    const who = prior.who ? st.generals[prior.who]?.name : null;
    lines.unshift(`【${H.JUN_NAME[H.HERO.JUN - 1]}】${who && prior.line ? `${who}「${prior.line}」` : ''}${prior.text}`);
    say = { ...prior, hold: false };
  }
  const held = !!say?.hold;
  if (lines.length) { if (held) NQ.hold({ k: 'report', lines: [...new Set(lines)] }); else report = [...new Set(lines)]; }
  // 城下に着いたら、城下の画面へ戻る
  if (bg === 'tabi' && !st.hero!.field && (st.hero!.dest === null || st.hero!.dest === undefined)) { bg = 'town'; pane = 'spots'; }
  save(); render();
  // 出世の節目の場面（cev）と、浪人・組頭・足軽大将・侍大将の演出の場面（誘いの使者・噂・寄親・寄子・持ち場など）を一続きに。
  // セリフの窓・月の報告を閉じてから出す。閉じられない窓（合戦の誘いなど）しかなければ、その上で出す
  const rb = [...(cev && cev.beats.length ? cev.beats : []), ...ronBeats(st)];
  if (rb.length && theater) {
    if (report || (held && !say?.offer)) { NQ.hold({ k: 'beats', beats: rb }); return; }
    theater(rb, () => { save(); if (!ronAfter(st)) render(); if (pendRyo) { pendRyo = false; maybeRyoshu(st); } }, chooser(st), opt(st)); return; // 城を預かった月は、場面で答えたあとも領主の画面へ
  }
  runStory();
}
// 物語（前田利家 ― 残り火）: 時期の来た場面を、物語の画面で見せる
type Theater = (beats: Beat[], done: () => void, choose?: (key: string, id: string) => Beat[], opt?: { part2?: boolean; label?: string; cast?: Record<string, string>; tx?: (x: string) => string }) => void;
let theater: Theater | null = null;
export function setTheater(f: Theater) { theater = f; }
const chooser = (st: GameState) => (key: string, id: string) => (key.startsWith('z_') ? ZSN.choose(st, key, id) : key.startsWith('r_') ? RK.choose(st, key, id) : key.startsWith('k_') ? KK.choose(st, key, id) : M.storyChoose(st, key, id).beats); // k_: 足軽大将の場面（持ち場・与吉） // r_: 浪人の場面（誘い・目通り・連歌会） // 結果の数値は物語の画面に出さず、場面のあとで城下に
const storyBanOf = (st: GameState) => (k: string) => { const bn = SB.storyBan(st, k); return bn ? { ban: bn, title: SB.STORY_BAN_TITLE[k] ?? '槍働き', colors: banColors(st), end: (b: import('../engine/ban').Ban | null) => SB.storyBanEnd(st, k, b) } : null; }; // 第15段: 場面の中の槍働きの盤（姉川）
const opt0 = (st: GameState) => { const d = st.hero!.storyDone ?? []; return { ban: storyBanOf(st), part2: d.includes('katoku'), label: d.includes('ryo4') ? '残り火　第五部' : d.includes('ryo3') ? '残り火　第四部' : d.includes('ryo') ? '残り火　第三部' : d.includes('katoku') ? '残り火　第二部' : '残り火　第二幕' }; };
const opt = (st: GameState) => !SY.inStory(st) ? { part2: false, label: CR.houseName(st), cast: { ...RK.CAST, ...Object.fromEntries(Object.values(st.generals).map((g) => [g.id, g.name])) }, tx: (x: string) => M.genText(x, st) } : opt0(st);
function runStory() {
  if (!s || !theater || busy) return;
  const ev = storyDue(s);
  if (!ev) { const ob = kakeOn() ? TH.chapOpen(s) : (TH.chapOpen(s), []); if (ob.length) { const st0 = s; theater(ob, () => { save(); render(); }, chooser(st0), opt(st0)); } return; } // 章の始まりの一言（物語の場面がない時に）
  const st = s;
  theater(ev.beats, () => {
    const lines = [...M.takeNotes(), ...(ev.apply?.(st) ?? [])];
    if (lines.length) { say = { text: lines.join('。').replace(/。。/g, '。') }; for (const x of lines) H.note(st, x); }
    if (ev.reset) { resetWorld(ev.reset, lines); return; }
    save(); render();
    runStory();
  }, chooser(st), opt(st));
}
// 部の切れ目: 世の中を史実のシナリオに合わせ直し、利家と前田家を移す
function resetWorld(sc: string, pre: string[] = []) {
  const old = s!;
  const g = newGame('oda', 'normal', undefined, sc);
  H.startHero(g, old.hero!.id);
  carryHero(old, g);
  s = g; bg = 'town'; pane = 'spots'; recenter = true; view = null; mapCanvas = null;
  const c = g.castles[g.hero!.town];
  say = { text: `${pre.length ? pre.join('。') + '。' : ''}${g.year}年${g.month}月。${clanName(g, g.generals[g.hero!.id].clan!)}家の者として、${c.name}の城下にいる。` };
  H.note(g, say.text);
  save(); render();
  runStory();
}
// 旗揚げ: 成れば、その家の当主として大名プレイへ移る
let toDaimyo: ((st: GameState) => void) | null = null;
export function setDaimyo(f: (st: GameState) => void) { toDaimyo = f; }
// 城を預かったら: 領主として大名の画面へ（月刻み。自分の領だけを動かす）
let toRyoshuUI: ((st: GameState) => void) | null = null;
let pendRyo = false; // 城を預かったばかり（場面・報告を閉じたら領主の画面へ）
export function setRyoshu(f: (st: GameState) => void) { toRyoshuUI = f; }
function maybeRyoshu(st: GameState, force = false): boolean {
  if (RY.homenOnHero(st) && !force) return false; // 方面軍団長は武将の画面から始め、「方面を治める」を押せば大名の画面へ（第12段）
  if (!toRyoshuUI || !(SY.opens(st, 'ryoshu') && (SY.inStory(st) ? force : CR.hasStep(st, 'shiro'))) || st.hero!.over || !H.heroOf(st)!.clan) return false; // 利家の物語は第四部で、自分で押した時だけ
  if (st.hero!.out && !force) return false; // 城下に出ている間は、自分で「領へ戻る」まで
  if (H.inArmy(st) || HA.leading(st)) return false;
  st.hero!.out = undefined;
  if (!RY.toRyoshu(st)) return false;
  try { localStorage.removeItem(KEY); } catch { /* 続ける */ }
  if (root) root.hidden = true;
  toRyoshuUI(st);
  return true;
}
function toDaimyoPlay(st: GameState, clan: string, how: 'rebel' | 'inherit' | 'rise' = 'rebel') {
  TK.carryHero(st, clan, how); // 家を立てた日の場面と、権六・与吉の様子を家へ（主人公の記録を消す前に）
  const C2 = st.clans[clan]; C2.delegate = undefined;
  st.player = clan; st.hero = undefined; st.over = null;
  try { localStorage.removeItem(KEY); } catch { /* 続ける */ }
  if (root) root.hidden = true;
  if (toDaimyo) toDaimyo(st); else onQuit();
}
// 主家の家督を継ぐ（指名・本体の跡継ぎ選び）: 場面のあと大名プレイへ
function inherit(st: GameState, lines: string[]) {
  const me = H.heroOf(st)!, clan = me.clan!, C = st.clans[clan];
  H.note(st, `${C.name}家の家督を継いだ。`);
  const kin = KS.retainersOf(st).slice(0, 1);
  const beats: Beat[] = [
    { kind: 'door', head: '家督', text: '家督を継ぐ', sub: `${st.year}年 ${C.name}家` },
    { head: '広間', bg: 'zashiki_day', text: `先代が世を去り、${C.name}家の家督は${me.name}に渡った。広間に並ぶ家中の顔が、みな${me.name}を見ている。` },
    ...kin.map((g) => ({ who: g.id, bg: 'zashiki_day', text: '殿。……いえ、御屋形様。これより、そうお呼びいたします' })),
    { who: me.id, bg: 'zashiki_day', text: '先代の家を、わしが預かる。……皆、力を貸してくれ' },
    { kind: 'chapter', head: `${C.name}家`, text: '継ぐ', sub: '大名として' },
  ];
  void lines;
  const go = () => toDaimyoPlay(st, clan, 'inherit');
  if (theater) theater(beats, go, undefined, opt(st)); else go();
}
// 下剋上: 当主に隠居を迫って家を継ぎ、大名プレイへ（第13段）
function gekokuInherit(st: GameState, text: string) {
  const me = H.heroOf(st)!, clan = me.clan!, C = st.clans[clan];
  H.note(st, `下剋上により${C.name}家の当主となった。`);
  const kin = KS.retainersOf(st).slice(0, 1);
  const beats: Beat[] = [
    { kind: 'door', head: '下剋上', text: '主を退ける', sub: `${st.year}年 ${C.name}家` },
    { head: '広間', bg: 'zashiki_day', text: text },
    ...kin.map((g) => ({ who: g.id, bg: 'zashiki_day', text: '殿。……いえ、御屋形様。これよりは、そうお呼びいたします' })),
    { who: me.id, bg: 'zashiki_day', text: 'この家は、わしが背負う。……ついて来る者だけ、ついて来い' },
    { kind: 'chapter', head: `${C.name}家`, text: '下剋上', sub: '大名として' },
  ];
  const go = () => toDaimyoPlay(st, clan, 'inherit');
  if (theater) theater(beats, go, undefined, opt(st)); else go();
}
// 謀反: 主家に背いて家を立て、大名プレイへ
function rebelUp() {
  const st = s!, me = H.heroOf(st)!, from = me.clan!;
  const lordId = st.clans[from].leader;
  const kin = [...(st.hero!.retainers ?? [])];
  const ps = PL.plotSummary(st), allies = ps.pact.map((g) => g.name), sc = ps.secret ? clanName(st, ps.secret) : null;
  const r = CR.rebel(st);
  rebelArm = 0;
  if (!r.ok || !r.clan) { say = { text: r.text }; render(); return; }
  H.note(st, r.text);
  const C = st.clans[r.clan], c = st.castles[st.hero!.town];
  const rs = Object.values(st.generals).filter((g) => g.clan === r.clan && g.id !== me.id && g.status !== 'dead').sort((x, y) => +kin.includes(y.id) - +kin.includes(x.id)).slice(0, 2);
  const beats: Beat[] = [
    { kind: 'door', head: '謀反', text: '謀反', sub: `${st.year}年 ${c.name}` },
    ...(lordId ? [{ head: '広間', who: lordId, bg: 'zashiki_night', text: `${me.name}が、か。……飼い犬に手を噛まれたとは、言わぬ。わしが見誤ったのだ` }] : []),
    { head: c.name, bg: 'jinmaku', text: `${c.name}の櫓から${clanName(st, from)}家の旗が下ろされ、新しい旗が上がった。${C.name}家の名が、諸国に知れ渡る。` },
    ...(allies.length ? [{ bg: 'jinmaku', text: `${allies.join('・')}も、約束どおり旗を同じくした。` }] : []),
    ...(sc ? [{ bg: 'jinmaku', text: `${sc}家から使者が来た。盟は結ばれ、${sc}家の兵も${clanName(st, from)}家へ向かう。` }] : []),
    ...rs.map((g) => ({ who: g.id, bg: 'jinmaku', text: 'どこまでも、お供いたします' })),
    { who: me.id, bg: 'jinmaku', text: 'もう誰の下にも立たぬ。……ここからは、わしが決める' },
    { kind: 'chapter', head: `${C.name}家`, text: '起つ', sub: '大名として' },
  ];
  const go = () => toDaimyoPlay(st, r.clan!);
  if (theater) theater(beats, go, undefined, opt(st)); else go();
}
function riseUp(how: 'youchi' | 'naio') {
  const st = s!, me = H.heroOf(st)!;
  const r = RP.rise(st, how);
  if (!r.ok || !r.clan) { say = { text: r.text }; H.note(st, r.text); void advance(); return; }
  const c = st.castles[st.hero!.town], C = st.clans[r.clan];
  H.note(st, r.text);
  const beats: Beat[] = [
    { kind: 'door', head: '旗揚げ', text: '旗揚げ', sub: `${st.year}年 ${c.name}` },
    { head: c.name, bg: how === 'youchi' ? 'night_fire' : 'zashiki_night', text: how === 'youchi' ? `夜の闇の中を、手勢が城へ寄せた。門が破られ、火が上がる。朝には、${c.name}の櫓に新しい旗が立っていた。` : `夜更けに、城の門が内から静かに開いた。手勢が流れ込み、声も上がらぬうちに、${c.name}は主を替えた。` },
    ...RP.followersOf(st).slice(0, 2).map((g) => ({ who: g.id, bg: 'zashiki_night', text: '殿。……これからは、そう呼ばせてもらう' })),
    { who: me.id, bg: 'zashiki_night', text: '浪人の旗だ。軽いぞ。……だが、今日からは、これが家の旗だ' },
    { kind: 'chapter', head: `${C.name}家`, text: '起つ', sub: '大名として' },
  ];
  const go = () => {
    // 武将で遊ぶを終え、この家の当主として大名プレイへ（家の政は自分で行う）
    toDaimyoPlay(st, r.clan!, 'rise');
  };
  if (theater) theater(beats, go, undefined, opt(st)); else go();
}
// 城を願い出る: 足りていれば城を預かり、足りなければ主君にたしなめられる（1旬）
let retireArm = false;
function askShiro() {
  const st = s!, Hh = st.hero!, me = H.heroOf(st)!, L = H.lordOf(st);
  Hh.jun++;
  if (me.merit >= CR.CAREER.SHIRO_MERIT && Hh.favor >= CR.CAREER.SHIRO_FAVOR) {
    const c = st.castles.filter((x) => x.owner === me.clan && x.i !== L?.loc).sort((a, b) => a.chian - b.chian)[0];
    if (c) { const ev = CR.grantShiro(st, c); for (const x of ev.lines) H.note(st, x); say = { text: ev.lines.join('') }; save(); render(); if (theater) theater(ev.beats, () => { void advance(); }, undefined, opt(st)); else void advance(); return; }
  }
  Hh.favor = Math.max(0, Hh.favor - 2);
  say = { who: L?.id, line: '城を持つには、まだ早い。手柄を立て、わしの目にかなうてからにせよ。', text: `城はまだ預けられなかった（功績${Math.round(me.merit)}／${CR.CAREER.SHIRO_MERIT}・主君との親しさ${Hh.favor}／${CR.CAREER.SHIRO_FAVOR}）。主君との親しさ−2。` };
  void advance();
}
// 家中の進言: 奥村・村井の話（物語の画面で）
function advice() {
  const st = s!;
  const a = M.nextAdvice(st);
  if (!a || !theater) return;
  save();
  theater(a.beats, () => { const n = M.takeNotes(); for (const x of n) H.note(st, x); say = { text: `家中の進言（${a.head}）を聞いた。${n.length ? n.join('。') + '。' : ''}` }; void advance(); }, chooser(st), { ...opt(st), part2: SY.inStory(st), label: `${SY.inStory(st) ? '前田家' : CR.houseName(st)}　家中の進言` });
}
// 月日を送る（物語）: 次の場面の年月まで暦だけを跳ぶ（世の中はそのまま）
function skipTime() {
  const st = s!;
  const lines = storyJump(st);
  if (lines.length) { say = { text: lines.join('') }; for (const x of lines) H.note(st, x); }
  save(); render();
  runStory();
}

function onClick(e: Event) {
  const b = (e.target as HTMLElement).closest('[data-h]') as HTMLElement | null;
  if (!b || busy) return;
  const h = b.dataset.h!, id = b.dataset.id ?? '';
  if (h === 'quit') { save(); s = null; close(); return; }
  if (h === 'tostory' && storyLink) { if (root) root.hidden = true; storyLink(); return; }
  if (h === 'teh-off' || h === 'teh-on') { tehSet(h === 'teh-on'); render(); return; }
  if (!['pane', 'cat', 'bld', 'dlg-close', 'say-close', 'scene-close', 'report-ok'].includes(h)) tehNew = []; // 前の知らせは、次の行いで消す
  tehKey = h === 'spot' ? `spot:${id}` : h === 'train' ? `train:${id}` : h; // 手ほどき: 行いが通ったら記録する
  if (s && TEH_NOW.has(h)) tehRecord(s);
  if (h === 'pick') { begin(id); return; }
  if (h === 'pscen') { pickScen = id; pickClan = null; renderPick(); return; }
  if (h === 'pclan') { pickClan = id; renderPick(); return; }
  if (h === 'pback') { if (pickClan) pickClan = null; else if (eraBack) { const b = eraBack; eraBack = null; if (root) root.hidden = true; b(); return; } else pickScen = ''; renderPick(); return; }
  if (h === 'continue') { contHero(); return; }
  if (!s) return;
  if (h === 'succeed') { const r = FA.succeedSon(s); report = null; pane = 'spots'; bg = 'town'; say = { text: r.text }; H.note(s, r.text); save(); render(); return; }
  if (s.hero?.over && !['pane', 'report-ok'].includes(h)) return; // 終わったあとは見るだけ
  if (h === 'pane') dlg = null;
  if (h === 'pane') { if (id === 'tabi') recenter = true; pane = id as typeof pane; render(); return; }
  if (h === 'hikinuki') { void act(() => KS.poach(s!, id), 'yashiki'); return; }
  if (h === 'meet') { pMsg = ''; dlg = { kind: 'person', id }; say = null; render(); showDlg(); return; }
  if (h === 'dlg-close') { if (dlg?.kind === 'bld' && !say?.hold) say = null; dlg = null; render(); return; } // 建物の窓で見た結果は、閉じたら町に残さない
  if (h === 'bld') { dlg = { kind: 'bld', id: id as MC.Bld }; say = null; render(); showDlg(); return; } // 町の建物: その建物でできることの窓
  if (h === 'cat') { onCat(s, id as Cat); return; } // 画面上部の札
  if (h === 'me') { dlg = { kind: 'wagami' }; say = null; render(); showDlg(); return; }
  if (h === 'ban-keiko') { const bn = BP.keikoBan(s); void openBan(bn, `${s.castles[s.hero!.town].name}の道場 ― 盤の稽古`, banColors(s)).then((r) => { dlg = null; say = { text: `盤の稽古を終えた（${{ win: '勝ち', lose: '負け', retreat: '退いた', time: '時切れ' }[r.over ?? 'time']}・討ち取り${r.kills}）。` }; render(); }); return; }
  if (h === 'train') { void act(() => H.train(s!, id as 'dojo' | 'tera'), id); return; }
  if (h === 'report-ok') { report = null; showNext(); return; } // 列の次（場面、そのあと次の誘い）
  if (h === 'say-close') { closeSay(); return; }
  if (h === 'scene-close') { bg = 'town'; if (say?.hold) closeSay(); else { say = null; render(); } return; } // 場面の絵つきの知らせを閉じて町へ
  if (h === 'q-accept') { if (say) say.text = say.text.replace('主命を申し付けられた。', '主命を承った。'); closeSay(); return; }
  if (h === 'q-pick') { const r = H.chooseQuest(s, +id); say = { who: r.who, line: r.line, text: r.text, hold: r.ok }; if (NQ.pendHas('report') && !r.ok) closeSay(); save(); render(); return; }
  if (h === 'q-decline') { const r = H.declineQuest(s); say = { who: r.who, line: r.line, text: r.text, hold: r.ok }; save(); render(); return; }
  if (h === 'rest') { void act(() => H.rest(s!), 'town', true); return; }
  if (h === 'study') { const k = id as SK.SkillKey; void act(() => SK.study(s!, k, () => Math.random()), SK.SKILL_AT[k]); return; }
  if (h === 'mstudy') { const g = s.generals[id], k = SK.masterSkill(g)!; void act(() => SK.study(s!, k, () => Math.random(), g, MB.owned(s!).some((m) => m.kind === '茶器')), 'yashiki'); return; }
  if (h === 'skip') { skipTime(); return; }
  if (h === 'advice') { advice(); return; }
  if (h === 'askshiro') { askShiro(); return; }
  if (h === 'lead') { const fs = HA.leadFrom(s!); leadOpt = { from: fs.find((c) => c.i === s!.hero!.town)?.i ?? fs[0]?.i, share: HA.LEAD.SHARE, food: 3, target: HA.leadTargets(s!)[0]?.hex, auto: true }; dlg = { kind: 'shutsujin' }; say = null; render(); showDlg(); return; }
  if (h === 'lo') { const [k, v] = id.split(':'); if (k === 'from' || k === 'target' || k === 'food') (leadOpt as Record<string, unknown>)[k] = +v; else if (k === 'share') leadOpt.share = +v; else if (k === 'deputy') leadOpt.deputy = v || undefined; else if (k === 'auto') leadOpt.auto = v === '1'; else if (k === 'stop') leadOpt.stopOnArmy = v === '1'; render(); return; }
  if (h === 'march') { const [k, v] = id.split(':'); say = { text: HA.setMarch(s, k as 'stop' | 'go' | 'manual', v ? +v : undefined).text }; save(); render(); return; }
  if (h === 'jin-open') { dlg = { kind: 'jin' }; say = null; render(); showDlg(); return; }
  if (h === 'negai-open') { dlg = { kind: 'negai' }; say = null; render(); showDlg(); return; }
  if (h === 'negai') { void act(() => HA.negai(s!, +id), 'tojo'); return; }
  if (h === 'lead-go') { recenter = true; const st = s; void act(() => HA.lead(st, leadOpt), 'town').then(() => { const bs = kakeOn() && theater && HA.leading(st) ? KK.shutsujinBeats(st) : []; if (bs.length) theater!(bs, () => { save(); if (!ronAfter(st)) render(); }, chooser(st), opt(st)); }); return; } // 出陣: 総大将として号令を選ぶ
  if (h === 'retreat') { recenter = true; void act(() => HA.retreat(s!), 'town'); return; }
  if (h === 'advance') { recenter = true; void act(() => HA.advance(s!, +id), 'town'); return; }
  if (h === 'lead-ashi') { void act(() => HA.heroHireAshi(s!), 'jinmaku'); return; }
  if (h === 'lead-wari') { void act(() => HA.heroWari(s!), 'jinmaku'); return; }
  if (h === 'disband') { void act(() => HA.disband(s!), 'town', true); return; }
  if (h === 'selfcmd') { s.hero!.selfCommand = !s.hero!.selfCommand; save(); render(); return; }
  if (h === 'ryo-open') { dlg = id === '' ? { kind: 'ryo' } : { kind: 'ryo', id: +id }; ryoMsg = ''; say = null; render(); showDlg(); return; }
  if (h === 'kakae') { void act(() => KS.recruit(s!, id), 'yashiki'); return; }
  if (h === 'proxy') { void act(() => KS.proxy(s!), 'town'); return; }
  if (h === 'bugyo-on' || h === 'bugyo-off' || h === 'bugyo-role') { const g = s.generals[id], bk = lordKey(s.hero!.id); if (!g) return; if (h === 'bugyo-role') { g.role = roleOf(g) === 'agri' ? 'com' : 'agri'; say = { text: `${g.name}の担当を${ROLE_JP[g.role]}にした。` }; } else if (h === 'bugyo-on') { const why = canBugyo(s, g, bk); if (why) say = { text: why }; else { setBugyo(s, g, true, bk); say = { text: `${g.name}を奉行に置いた（${ROLE_JP[roleOf(g)]}）。` }; } } else { setBugyo(s, g, false); say = { text: `${g.name}を奉行から外した。` }; } if (dlg?.kind === 'taba') tabaMsg = say.text; save(); render(); return; }
  if (h === 'jogov') { const ci = +id, nx = KS.cycleGov(s, ci); say = { text: nx ? `${s.castles[ci].name}の城主に${nx.name}を置いた。${KC.netamiText(KC.netami(s, nx, true, `gov${ci}`))}` : '城主に置ける与力がいない。' }; if (dlg?.kind === 'taba') tabaMsg = say.text; save(); render(); return; }
  if (h === 'shikan') { if (RK.meetPlain(s)) void act(() => CR.askService(s!), 'tojo'); else ronScene(RK.meetBeats(s), 'tojo'); return; } // 目通り: 当主との問答（家の欲しい働きを答えれば見込みが上がる）
  if (h === 'jingari') { void act(() => RP.jingari(s!, +id), 'town', false, (r) => RK.jingariKake(s!, r.who, r.line)); return; }
  if (h === 'leavemerc') { void act(() => RP.leaveMerc(s!), 'town', true); return; }
  if (h === 'gungi-open') { const st = s; if (!GG.gungiBlock(st) && kakeOn() && theater && !busy) { say = null; theater(KK.gungiBeats(st), () => { const r = KK.takeGungi(); if (!r) { save(); render(); return; } gungiDone(st, r); }, chooser(st), opt(st)); return; } dlg = { kind: 'gungi' }; say = null; render(); showDlg(); return; } // 軍議: 陣幕の中で家臣・寄子が進言し、攻め方を選ぶ
  if (h === 'gg') {
    if (busy) return;
    const st = s, r = GG.gungi(st, id as GG.Saku); dlg = null;
    gungiDone(st, r); return;
  }
  if (h === 'ronko') { ronkoAlloc = {}; dlg = { kind: 'ronko' }; say = null; render(); showDlg(); return; }
  if (h === 'rk-plus' || h === 'rk-minus') { const r = YO.ronkoOf(s); if (!r) return; const used = Object.values(ronkoAlloc).reduce((a, b) => a + b, 0); const n = ronkoAlloc[id] ?? 0; if (h === 'rk-plus' && used < r.pool) ronkoAlloc[id] = n + 1; if (h === 'rk-minus' && n > 0) ronkoAlloc[id] = n - 1; render(); return; }
  if (h === 'rk-done') { const won = YO.ronkoOf(s)?.pool === YO.YORIKO.POOL_WIN, kake = kakeOn() ? KK.ronkoKake(s, ronkoAlloc, won) : []; const t2 = YO.applyRonko(s, ronkoAlloc); H.note(s, t2); dlg = null; say = { text: t2, hold: true, kake: kake.length ? kake : undefined }; save(); render(); return; } // 配ったあとの礼と不満
  if (h === 'yk-sui') { void act(() => { const r = YO.suisenYoriko(s!, id); if (r.ok) s!.hero!.jun++; return r; }, 'yashiki'); return; }
  if (h === 'offers') { offerMsg = ''; dlg = { kind: 'offers' }; say = null; render(); showDlg(); return; }
  if (h === 'of-acc') { void act(() => SA.acceptOffer(s!, id), 'tojo'); return; }
  if (h === 'of-raise' || h === 'of-no') { const r = h === 'of-raise' ? SA.raiseOffer(s, id) : SA.declineOffer(s, id); H.note(s, r.text); offerMsg = r.text; if (!SA.offersOf(s).length) { dlg = null; say = { text: r.text }; } save(); render(); return; }
  if (h === 'kensaku') { void act(() => MS.gunKensaku(s!), 'jinmaku'); return; }
  if (h === 'fuuke') { void act(() => MS.fushinUke(s!), 'town', false, () => RK.fushinKake(s!, SK.lv(s!, 'chikujo'))); return; }
  if (h === 'renga') { const w = MS.rengaBlock(s); if (w) { say = { text: w }; render(); return; } ronScene(RK.rengaBeats(s), 'yashiki'); return; } // 連歌会: 宗匠の上の句に、下の句を選んで付ける
  if (h === 'info') { void act(() => MS.sellInfo(s!), 'tojo', false, (r) => RK.infoKake(s!, r.who, r.line)); return; }
  if (h === 'dojoyaburi' || h === 'nozoku' || h === 'nobushi') {
    if (busy) return;
    const st = s;
    if (SK.isSick(st)) { say = { text: '病に伏していて、動けない。休んで治すしかない。' }; render(); return; }
    dlg = null;
    const intro = (beats: Beat[], go: () => void) => { if (kakeOn() && theater) theater(beats, go, undefined, opt(st)); else go(); }; // 盤の前の掛け合い（省く設定なら、すぐ盤へ）
    if (h === 'dojoyaburi') { const w = MS.dojoBlock(st); if (w) { say = { text: w }; render(); return; } intro(RK.dojoIntro(st), () => void openBan(MS.dojoBan(st), `${st.castles[st.hero!.town].name}の道場 ― 道場破り`, banColors(st)).then(async (r) => { const won = r.over === 'win', res = MS.applyDojo(st, won); H.note(st, res.text); say = { text: res.text, hold: true, kake: kakeOn() ? RK.dojoOutro(st, won) : undefined }; save(); render(); await advance(); })); return; }
    if (h === 'nobushi') { const w = MS.nobushiBlock(st); if (w) { say = { text: w }; render(); return; } void openBan(MS.nobushiBan(st), `${st.castles[st.hero!.town].name}の村 ― 野武士退治`, banColors(st)).then(async (r) => { const res = MS.applyNobushi(st, r); H.note(st, res.text); say = { text: res.text, hold: true }; save(); render(); await advance(); }); return; }
    const w = MS.nozokuBlock(st); if (w) { say = { text: w }; render(); return; }
    intro(RK.nozokuIntro(st), () => void openBan(MS.nozokuBan(st), `${st.castles[st.hero!.town].name}の村 ― 野盗退治`, banColors(st)).then(async (r) => { const res = MS.applyNozoku(st, r); H.note(st, res.text); say = { text: res.text, hold: true, kake: kakeOn() ? RK.nozokuOutro(st, r.over === 'win') : undefined }; save(); render(); await advance(); }));
    return;
  }
  if (h === 'ryaku') { void act(() => RP.ryaku(s!), 'teisatsu'); return; }
  if (h === 'yojinbo') { void act(() => RP.yojinbo(s!), 'ichi', false, (r) => RK.yojinboKake(s!, r.text.includes('手傷'))); return; }
  if (h === 'kake') { kakeSet(!kakeOn()); render(); return; } // 掛け合いを省く／見る
  if (h === 'teach') { void act(() => RP.teach(s!), 'dojo'); return; }
  if (h === 'hire') { void act(() => RP.hire(s!), 'town'); return; }
  if (h === 'invite') { void act(() => RP.invite(s!, id), 'yashiki'); return; }
  if (h === 'scout') { void act(() => RP.scout(s!), 'teisatsu'); return; }
  if (h === 'rebel') { if (rebelArm < 2) { rebelArm++; say = { text: rebelArm === 1 ? '主家に背けば、もう戻れない。' : '旗を翻せば、主家の兵が攻めて来る。' }; render(); return; } rebelUp(); return; }
  if (h === 'shuppon') { if (!leaveArm) { leaveArm = true; say = { text: '城を返し、主家を去る。もう一度押すと出奔する。' }; render(); return; } leaveArm = false; pane = 'spots'; const t = CR.leaveLord(s); H.note(s, t); say = { text: t }; save(); render(); return; }
  if (h === 'kaku') { void act(() => MB.raiseKaku(s!), 'yashiki'); return; }
  if (h === 'buymei') { void act(() => MB.buyMeibutsu(s!, id), 'ichi'); return; }
  if (h === 'kenmei') { void act(() => MB.giveMeibutsu(s!, id), 'tojo'); return; }
  if (h === 'chakai') { const me = H.heroOf(s)!; const gs = H.townsfolk(s, s.hero!.town).filter((g) => g.clan && g.id !== me.id).map((g) => g.id); void act(() => MB.chakai(s!, gs), 'yashiki'); return; }
  if (h === 'pact') { void act(() => PL.invitePact(s!, id), 'yashiki'); return; }
  if (h === 'secret') { void act(() => PL.offerSecret(s!), 'tojo'); return; }
  if (h === 'wed') { void act(() => FA.proposeWed(s!, id), 'yashiki'); return; }
  if (h === 'yaku') { say = { text: MH.cycle(s, id) }; tehRecord(s); if (dlg?.kind === 'taba') tabaMsg = say.text; save(); render(); return; }
  if (h === 'duel-yes') { // 一騎討ちを受ける: 名乗りの幕のあと、二人だけの盤（道場破りと同じ決まり・騎馬）で決着をつける
    const me = H.heroOf(s)!, f = YR.duelOf(s); if (!f) { say = { text: '挑んできた敵将はもういない' }; render(); return; }
    const st = s;
    const go = () => void openBan(BP.duelBan(st, f.id), `一騎討ち ― ${me.name} 対 ${f.name}`, banColors(st, f.id)).then((bn) => { const r = YR.fightDuel(st, BN.ikkiWon(bn)); H.note(st, r.text); say = { who: r.who, line: r.line, text: r.text, hold: true }; save(); render(); });
    if (theater) theater([{ kind: 'door', head: '一騎討ち', text: '一騎討ち', sub: `${me.name} 対 ${f.name}` }, { bg: 'jinmaku', text: `両軍の兵が退き、二人の間に間合いができた。${f.name}が槍を構えた。` }], go, undefined, opt(st)); else go();
    return; }
  if (h === 'fk-open') { dlg = { kind: 'fk' }; say = null; render(); showDlg(); return; }
  if (h === 'fk-jo-open') { dlg = { kind: 'fkjo', id }; say = null; render(); showDlg(); return; }
  if (h === 'fk-toyo') { void act(() => FKS.toyo(s!, id), 'yashiki'); return; }
  if (h === 'fk-sui') { void act(() => FKS.suikyo(s!, id), 'yashiki'); return; }
  if (h === 'fk-jo') { const [gid, ci] = id.split(':'); void act(() => FKS.joSuikyo(s!, gid, +ci), 'yashiki'); return; }
  if (h === 'geko-open') { dlg = { kind: 'gekoku' }; say = null; render(); showDlg(); return; }
  if (h === 'geko-no') { const r = GK.refuse(s); H.note(s, r); dlg = null; say = { text: r }; save(); render(); return; }
  if (h === 'geko-do') { const st = s; dlg = null; const zb = ZU.gekokuBeats(st); if (zb) { ronScene(zb, 'tojo'); return; } const r = GK.oshikome(st); H.note(st, r.text); save(); if (r.lord) { gekokuInherit(st, r.text); return; } say = { text: r.text, hold: true }; render(); return; }
  if (h === 'atome-open') { dlg = { kind: 'atome' }; say = null; render(); showDlg(); return; }
  if (h === 'atome-do') { const st = s; dlg = null;
    if (id === 'waru') { const ms = ATM.prepWaru(st); const Hh = st.hero!; if (Hh.fuchu !== undefined) { Hh.town = Hh.fuchu; Hh.field = undefined; } H.note(st, `跡目の評定を蹴り、家を割る（味方の重臣${ms.length}人）。`); rebelUp(); return; }
    { const zb = ZU.atomeBeats(st, id as ATM.AtomeWay); if (zb) { ronScene(zb, 'tojo'); return; } } // 後見・継ぐは舌戦で（zessenUse.ts）
    const r = ATM.decideAtome(st, id as ATM.AtomeWay); H.note(st, r.text); save();
    if (r.lord) { inherit(st, [r.text]); return; }
    say = { text: r.text, hold: true }; render(); return; }
  if (h === 'hy-open') { dlg = { kind: 'hhyo' }; hySel = null; jinMsg = ''; say = null; save(); render(); showDlg(); return; }
  if (h === 'hy-ok' || h === 'hy-no') { const r = h === 'hy-ok' ? HY.approve(s, id) : HY.reject(s, id); jinMsg = r.text; if (r.ok) H.note(s, r.text); save(); render(); return; }
  if (h === 'hy-cmd') { hySel = hySel === id ? null : id; jinMsg = ''; render(); return; }
  if (h === 'hy-do') { const [gid, k] = id.split(':'); const r = HY.command(s, gid, k as HY.HKind); jinMsg = r.text; if (r.ok) { H.note(s, r.text); hySel = null; } save(); render(); return; }
  if (h === 'hy-cancel') { jinMsg = HY.cancel(s, id); save(); render(); return; }
  if (h === 'hy-all') { jinMsg = HY.approveAll(s); H.note(s, jinMsg); save(); render(); return; }
  if (h === 'hj-pol') { jinMsg = HJ.jinPolicy(s, id as 'attack' | 'defend' | 'build', null).text; H.note(s, jinMsg); save(); render(); return; }
  if (h === 'hj-ask') { const r = HS.askYurushi(s, id); jinMsg = r.text; if (r.ok) H.note(s, r.text); save(); render(); return; }
  if (h === 'hj-tgt') { const r = HJ.jinPolicy(s, 'attack', id); jinMsg = r.text; if (r.ok) H.note(s, jinMsg); save(); render(); return; }
  if (h === 'hj-on') { const g = s.generals[id]; if (!g) return; const r = HJ.onsho(s, g); if (r.ok) H.note(s, r.text); pMsg = r.text; save(); render(); return; }
  if (h === 'hj-gov') { const [gid, ci] = id.split(':'); const g = s.generals[gid]; if (!g) return; const r = HJ.setHomenGov(s, g, s.castles[+ci]); if (r.ok) H.note(s, r.text); pMsg = r.text; save(); render(); return; }
  if (h === 'yaku-open') { dlg = { kind: 'yaku' }; say = null; render(); showDlg(); return; }
  if (h === 'kachu-open') { dlg = { kind: 'kachu' }; kachuSel = null; kachuMsg = ''; say = null; render(); showDlg(); return; }
  if (h === 'kachu-pick') { kachuSel = id; render(); return; }
  if (h === 'kachu-back') { kachuSel = null; render(); return; }
  if (h === 'kachu-seat') { const r = HT.jinji(s, kachuSel ?? '', id); kachuMsg = r.text; H.note(s, r.text); kachuSel = null; save(); render(); return; }
  if (h === 'kachu-mik') { const r = HT.mikkoku(s, id); kachuMsg = r.text; H.note(s, r.text); save(); render(); return; }
  if (h === 'ken-open') { dlg = { kind: 'ken' }; say = null; render(); showDlg(); return; }
  if (h === 'ken-do') { const zb = ZU.kenBeats(s, id); if (zb) { ronScene(zb, 'tojo'); return; } /* 舌戦（zessenUse.ts）。仕切る月はそのまま */ const st = s; void act(() => { const r = RHY.heroKensaku(st, id); if (r.tried) { st.hero!.jun++; H.note(st, r.text); } return { ok: !!r.tried, text: r.text, who: r.who, line: r.line }; }, 'tojo'); return; }
  if (h === 'ken-pass') { const H0 = s.hero as unknown as { kenTopic?: { turn: number; k: unknown } }; H0.kenTopic = { turn: s.turn, k: null }; dlg = null; save(); render(); return; }
  if (h === 'rihan-open') { dlg = { kind: 'rihan' }; say = null; render(); showDlg(); return; }
  if (h === 'rh-do') { const [tid, how] = id.split(':'); const st = s, t = st.generals[tid]; if (!t) return; void act(() => { const w = rihanWorker(st), r = RHN.doRihan(st, w, t, how as RHN.RihanHow, H.heroOf(st)!.clan!, (g) => { if (st.hero!.gold < g) return false; st.hero!.gold -= g; return true; }); if (r.ok) st.hero!.jun++; return { ok: r.ok, text: r.text }; }, 'town'); return; }
  if (h === 'kuni') { const [k, gid] = id.split(':'); const r = KN.doKuni(s, k as KN.KuniAct, gid ? s.generals[gid] : null); if (r.ok && k === 'cha') s.hero!.jun++; ryoMsg = r.text; if (r.ok) tehRecord(s); else tehKey = null; save(); render(); return; }
  if (h === 'tr-do') { const [cl, k] = id.split(':'); { const zb = ZU.toriBeats(s, cl, k as TRI.ToriKind); if (zb) { ronScene(zb, 'tojo'); return; } } const st = s; void act(() => { const r = TRI.doTori(st, cl, k as TRI.ToriKind); if (r.tried || r.ok) { st.hero!.jun++; H.note(st, r.text); } return { ok: r.ok || !!r.tried, text: r.text }; }, 'town'); return; }
  if (h === 'rh-tempt') { const st = s, t = st.generals[id]; if (!t) return; void act(() => { const me = H.heroOf(st)!, own = t.clan, r = RHN.tempt(st, t, me.clan!); st.hero!.jun++; if (r.ok && t.clan !== own) { me.merit += 20; st.hero!.favor = Math.min(100, st.hero!.favor + 3); return { ok: true, text: `${r.text}主家への大きな働きとなった（功績+20・主君との親しさ+3）。` }; } return { ok: r.ok, text: r.text }; }, 'town'); return; }
  if (h === 'ongaeshi') { const [gid, k] = id.split(':'); const r = ONK.tanomu(s, gid, k as ONK.Tanomi); if (r.ok) H.note(s, r.text); pMsg = r.text; save(); render(); return; } // 恩を返させる頼みは一度だけ
  if (h === 'jitai') { const r = KSH.jitai(s); H.note(s, r.text); say = { text: r.text, hold: true }; save(); render(); return; }
  if (h === 'henjo') { const r = SH.henjo(s, +id); if (r.ok) H.note(s, r.text); say = { text: r.text, hold: true }; save(); render(); return; }
  if (h === 'ryo-back') { save(); maybeRyoshu(s, true); return; }
  if (h === 'visit-ans') { const r = RAI.answerVisit(s, id, () => Math.random(), MB.owned(s).some((m) => m.kind === '茶器')); H.note(s, r.text); say = { who: r.who, line: r.line, text: r.text, hold: true }; save(); render(); return; } // 来客に答える
  if (h === 'pupil-teach') { const r = SK.teachPupil(s, () => Math.random()); H.note(s, r.text); say = { who: r.who, line: r.line, text: r.text, hold: true }; save(); render(); return; } // 月の報告は、この窓を閉じてから
  if (h === 'pupil-no') { const r = SK.declinePupil(s); say = { text: r.text, hold: true }; save(); render(); return; }
  if (h === 'duel-no') { const r = YR.declineDuel(s); say = { text: r.text, hold: true }; save(); render(); return; }
  if (h === 'ban-mochi') { const r = BP.askMochi(s, id as import('../engine/ban').Mochi); H.note(s, r.text); if (say) say = { ...say, text: `${say.text.replace(/（持ち場の願い: .*?）$/, '')}（持ち場の願い: ${r.text}）` }; save(); render(); return; }
  if (h === 'ban-go' || h === 'ban-auto') {
    const st = s, P = YR.banPendOf(st); if (!P) { say = null; render(); return; }
    const seen = !!P.yori; // 寄親が同じ軍勢にいて、働きを見ている
    const fin = (bn: import('../engine/ban').Ban) => { const kake = kakeOn() ? KK.battleOutro(st, bn, seen) : []; const t2 = BP.applyBan(st, bn); for (const x of t2) H.note(st, x); const rk = KK.retainerKake(st); if (kakeOn()) kake.push(...rk); say = { text: t2.join(''), hold: true, kake: kake.length ? kake : undefined }; save(); render(); }; // 家臣の一言（腕を上げた・手傷）は盤の後に
    if (h === 'ban-auto') { const bn = BP.autoBan(st); if (bn) fin(bn); return; }
    const bn = BP.battleBan(st); if (!bn) return;
    const go = () => void openBan(bn, `${P.foeName}との合戦 ― 槍働き`, banColors(st, P.foe)).then(fin);
    const ib = kakeOn() && theater ? KK.battleIntro(st, P.mochi, seen) : []; // 合戦の前: 寄親の一言・同輩の挑み
    if (ib.length) { dlg = null; theater!(ib, go, undefined, opt(st)); } else go();
    return;
  }
  if (h === 'rise') { riseUp(id as 'youchi' | 'naio'); return; }
  if (h === 'retire') { if (!retireArm) { retireArm = true; say = { text: '家督を譲れば、一生はそこで締めになる。もう一度押すと隠居する。' }; render(); return; } retireArm = false; const ls = CR.retire(s); for (const x of ls) H.note(s, x); report = [...ls, '一生を終えた。']; save(); render(); return; }
  if (h === 'buy') { pane = 'akinai'; void act(() => T.buy(s!, +id), 'ichi'); return; }
  if (h === 'sell') { pane = 'akinai'; void act(() => T.sell(s!, id), 'ichi'); return; }
  if (h === 'work' && s.hero!.quest?.kind === 'zeriai') { // 小競り合いは槍働きの盤で
    if (busy) return;
    const st = s, q = st.hero!.quest!;
    if (SK.isSick(st)) { say = { text: '病に伏していて、動けない。休んで治すしかない。' }; render(); return; }
    dlg = null;
    const bn = BP.skirmishBan(st, q.sub ?? 'scout');
    const go = () => void openBan(bn, `${st.castles[q.castle].name}の境 ― 小競り合い`, banColors(st, Object.values(st.generals).find((g) => g.clan === q.target)?.id)).then(async (r) => { const won = KK.zeriWon(r), res = BP.applySkirmish(st, r); H.note(st, res.text); const kake = kakeOn() ? [...KK.zeriOutro(st, won), ...KK.retainerKake(st)] : (KK.retainerKake(st), []); say = { text: res.text, hold: true, kake: kake.length ? kake : undefined }; save(); render(); await advance(); });
    if (kakeOn() && theater) theater(KK.zeriIntro(st, q.sub ?? 'scout'), go, undefined, opt(st)); else go(); // 出立の前: 家臣と手立てを話す
    return;
  }
  if (h === 'work') { const k = s.hero!.quest!.kind; void act(() => H.work(s!), k); return; }
  if (h === 'yori-sw') { void act(() => { const r = YO.switchYori(s!, id); if (r.ok) s!.hero!.jun++; return r; }, 'yashiki'); return; }
  if (h === 'sashi') { const [ci, k] = id.split(':'), r = RYK.doSashi(s, +ci, k as RYK.Sashi); ryoMsg = r.text; if (r.ok) tehRecord(s); else tehKey = null; save(); render(); return; }
  if (h === 'azu-add') { ryoMsg = AZ.addToHomen(s).text; save(); render(); return; }
  if (h === 'sho-vol') { tabaDraft = TB.volDraft(s); tabaMsg = '志願のとおりに埋めた（まだ決めていない。「決定」で決まる）。'; render(); return; }
  if (h === 'sho-fix') { const r = TB.decideTaba(s, tabaDraft ?? {}); tabaMsg = r.text; if (r.ok) tabaDraft = null; save(); render(); return; }
  if (h === 'taba-open') { dlg = { kind: 'taba' }; say = null; tabaMsg = ''; tabaDraft = null; render(); showDlg(); return; }
  if (h === 'sho-as') { const [i, g] = id.split(':'); const r = TB.assignSho(s, +i, g); tabaMsg = r.text; save(); render(); return; }
  if (h === 'sho-auto') { tabaMsg = TB.autoVol(s); save(); render(); return; }
  if (h === 'sho-self') { void act(() => TB.selfWork(s!, +id), 'town'); return; }
  if (h === 'yori-mei') { void act(() => H.yoriMei(s!), 'yashiki'); return; }
  if (h === 'fumi') { void act(() => YO.yoriLetter(s!), 'yashiki'); return; }
  if (h === 'visit') { void act(() => H.visit(s!, id), 'yashiki'); return; }
  if (h === 'gift') { void act(() => H.giveGift(s!, id), 'yashiki'); return; }
  if (h === 'goto') { onHex(+id); return; }
  if (h === 'join') { void act(() => H.joinArmy(s!, +id), 'town'); return; }
  if (h === 'leavecamp') { void act(() => H.leaveCamp(s!), 'town', true); return; } // 病でも陣は離れられる（後送）
  if (h === 'nanori') { const r = YR.nanori(s); say = { text: r.text }; save(); render(); return; }
  if (h === 'campwait') { void act(() => H.campWait(s!), 'town', true); return; }
  if (h === 'goon') { recenter = true; void act(() => H.goOn(s!), 'tabi'); return; }
  if (h === 'spot') {
    const k = id as H.Spot;
    if (k === 'yashiki') { pane = 'yashiki'; render(); return; }
    if (k === 'tabi') { pane = 'tabi'; render(); return; }
    if ((k === 'dojo' || k === 'tera') && CR.heroPlay(s)) { dlg = { kind: k }; say = null; render(); showDlg(); return; } // 道場・寺は窓で稽古か独学を選ぶ
    const f: Record<string, () => H.Act> = { tojo: () => H.tojo(s!), chaya: () => H.rumor(s!), nanban: () => H.rumor(s!), ichi: () => H.buyGoods(s!), dojo: () => H.train(s!, 'dojo'), tera: () => H.train(s!, 'tera') };
    void act(f[k], k);
  }
}

export const CSS = `
#hero .hr-ctiles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0 8px}
#hero .hr-ctiles>div{background:#1a1713;border:1px solid rgba(207,169,94,.2);border-radius:3px;padding:5px 7px;display:flex;flex-direction:column;font-family:var(--font-ui,sans-serif)}
#hero .hr-ctiles span{font-size:10.5px;opacity:.7}
#hero .hr-ctiles b{font-size:14px}
#hero .hr-ctiles small{font-size:10px;opacity:.65}
@media (max-width:820px){#hero .hr-ctiles{grid-template-columns:repeat(2,1fr)}}
#hero .hr-sub{margin:14px 0 6px;font-size:13px;font-weight:600;color:#cfa95e;font-family:var(--font-ui,sans-serif)}
#hero{position:fixed;inset:0;z-index:60;background:#0c0c0d;color:var(--paper,#ece2cc);overflow:auto;font-family:var(--font-body,serif)}
#hero .hr-btn{border:1px solid rgba(207,169,94,.45);background:#1d1a16;color:inherit;padding:7px 14px;border-radius:3px;font-family:var(--font-ui,sans-serif);font-size:13px}
#hero .hr-btn:hover:not(:disabled){border-color:#cfa95e;background:#2a231b}
#hero .hr-btn:disabled{opacity:.4;cursor:default}
#hero .hr-btn.primary{background:#c4432a;border-color:#dc5a3e;color:#fff}
#hero .hr-btn.ghost{background:transparent}
#hero .hr-btn.sm{padding:4px 9px;font-size:12px}
#hero .hr-btn.on{background:#3a2c18;border-color:#cfa95e;color:#f3d79a}
.hr-pick{max-width:980px;margin:0 auto;padding:18px 16px 40px}
.hr-top{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.hr-tag{color:#cfa95e;font-size:12px;letter-spacing:.1em}
.hr-pick h2{font-family:var(--font-display,serif);font-weight:400;font-size:26px;margin:6px 0 8px}
.hr-lede{color:#b8ab92;line-height:1.8;margin:0 0 14px;font-size:14px}
.hr-cont{margin:0 0 14px}
.hr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.hr-era{align-items:flex-start;text-align:left;padding:14px 14px}.hr-era b{font-size:16px}.hr-clan{position:relative;overflow:hidden}.hr-cbar{position:absolute;left:0;top:0;bottom:0;width:5px}.hr-clans .hr-card img{width:64px;height:auto}
.hr-card{display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 8px;border:1px solid rgba(207,169,94,.28);background:#151517;border-radius:4px}
.hr-card:hover{border-color:#cfa95e}
.hr-card img{border-radius:3px}
.hr-card b{font-size:16px}.hr-card span{font-size:12px;color:#b8ab92}.hr-card .hr-st{font-family:var(--font-ui,sans-serif);font-size:11.5px}
.hr-noface{display:grid;place-items:center;width:96px;height:120px;background:#202023;color:#cfa95e;font-size:24px;border-radius:3px}
.hr-noface.sm{width:44px;height:55px;font-size:16px}
.hr-main{min-height:100%;display:flex;flex-direction:column}





.hr-quest{padding:8px 14px;background:#1a1712;border-bottom:1px solid rgba(207,169,94,.18);font-size:13.5px;line-height:1.6}
.hr-quest b{color:#cfa95e;margin-right:6px}.hr-quest span{color:#b8ab92;margin-left:6px}.hr-quest em{color:#8fb36a;font-style:normal}
.hr-body{display:grid;grid-template-columns:minmax(0,1fr) 360px;flex:1;min-height:0}
.hr-scene{position:relative;background:#202023 center/cover no-repeat;min-height:420px;display:flex;flex-direction:column;justify-content:flex-start}
.hr-town{margin:12px;align-self:flex-start;background:rgba(10,10,10,.72);padding:6px 12px;border-left:3px solid #cfa95e}
.hr-town b{font-family:var(--font-display,serif);font-size:20px;font-weight:400;display:block}.hr-town span{font-size:12px;color:#b8ab92}
.hr-say{box-sizing:border-box;margin:auto;align-self:center;width:min(780px,calc(100% - 32px));background:rgba(10,10,10,.84);border:1px solid rgba(207,169,94,.45);padding:20px 24px;border-radius:4px;box-shadow:0 12px 40px rgba(0,0,0,.55)}
.hr-who{display:flex;gap:20px;align-items:center;margin-bottom:12px}.hr-who img{border-radius:3px;flex:none;border:1px solid rgba(207,169,94,.4)}
.hr-who b{color:#cfa95e;font-size:15px;letter-spacing:.06em}.hr-who p{margin:6px 0 0;font-size:21px;line-height:1.75;font-family:var(--font-display,serif)}
.hr-text{margin:0;color:#ddd2ba;font-size:15.5px;line-height:1.8}
.hr-scene.map{background:#16222e}
#hr-mapslot{position:absolute;inset:0}#hr-mapslot canvas{width:100%;height:100%;display:block;touch-action:none}
.hr-scene.map .hr-town{position:relative;z-index:1;pointer-events:none}
.hr-dlg{box-sizing:border-box;margin:auto;align-self:center;width:min(720px,calc(100% - 32px));max-height:calc(100% - 24px);overflow:auto;background:rgba(10,10,10,.9);border:1px solid rgba(207,169,94,.6);padding:18px 22px;border-radius:4px;position:relative;z-index:2}.hr-dlg .hr-dsub{margin:2px 0;font-size:12.5px;opacity:.85}.hr-dacts{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 10px}.hr-dacts .hr-btn{flex:1 1 180px}.hr-dacts .hr-btn small{display:block;font-size:10.5px;opacity:.85;margin-top:2px}.hr-dacts .hr-rel{align-self:center;color:#cfa95e}.hr-dclose{float:right}.hr-meet{width:100%;text-align:left;cursor:pointer;color:inherit;font:inherit;background:transparent}.hr-meet:hover{background:rgba(207,169,94,.08)}.hr-go{margin-left:auto;font-style:normal;color:#cfa95e;font-size:12px;white-space:nowrap;align-self:center}
.hr-say.hold{cursor:pointer}.hr-close{display:block;text-align:right;font-size:12px;color:#cfa95e;opacity:.8;margin-top:6px}.hr-cands{display:flex;flex-direction:column;gap:6px;margin-top:10px}.hr-cand{text-align:left;background:rgba(207,169,94,.08);border:1px solid rgba(207,169,94,.45);color:inherit;padding:8px 12px;border-radius:3px;cursor:pointer;font:inherit}.hr-cand:hover{background:rgba(207,169,94,.2)}.hr-cand b{display:block;color:#cfa95e;font-size:14px}.hr-cand span{font-size:12.5px;opacity:.9}
.hr-ofmsg{color:#f2d27a;border-left:3px solid #cfa95e;padding-left:8px}.hr-rk{display:inline-block;min-width:22px;text-align:center;color:#f2d27a}.hr-offerc{border-top:1px solid rgba(207,169,94,.25);padding:10px 0}.hr-offerc .hr-rel{margin-left:8px;font-size:12px;color:#8fb36a}
.hr-offer{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}.hr-mochi{flex-wrap:wrap;justify-content:flex-start;gap:6px}.hr-mochi .hr-rel{flex-basis:100%;color:#cfa95e}.hr-mochi .hr-btn{flex:1 1 auto;padding:6px 8px;font-size:12.5px}.hr-offer .hr-btn{min-width:96px}
.hr-say.mini{position:relative;z-index:1;margin:auto 12px 12px;width:auto;align-self:stretch;padding:10px 14px;pointer-events:none}
.hr-say.mini .hr-who{display:none}.hr-say.mini .hr-text{font-size:14px}
.hr-kake{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}.hr-kake .hr-who{margin:0;gap:12px}.hr-kake .hr-who img{width:56px;height:70px}.hr-kake .hr-who p{font-size:16px;line-height:1.6;margin-top:2px}.hr-kake .hr-who b{font-size:13px}.hr-knarr{margin:0;font-size:14px;color:#cfc3a8;font-style:italic}.hr-say.mini .hr-kake{display:none}
.hr-side{border-left:1px solid rgba(207,169,94,.2);background:#111113;display:flex;flex-direction:column;min-height:0}
/* 画面上部（大名プレイと同じ .bar の作り） */
#hero .bar.hr-head{flex:none}
#hero .bar .seal{border:0;cursor:pointer;padding:0}
#hero .bar .title b{font-weight:400}#hero .bar .title span{font-size:12px;color:var(--paper-dim,#b8ab92);margin-left:8px;letter-spacing:.04em;font-family:var(--font-body,serif)}
#hero .bar .date{display:flex;gap:6px;align-items:baseline;font-family:var(--font-display,serif);font-size:15px}
#hero .bar .date small{font-size:12px;color:var(--paper-dim,#b8ab92);font-family:var(--font-ui,sans-serif)}
#hero .plaque{color:inherit;font:inherit;font-size:13.5px;cursor:pointer}
#hero .plaque.off{opacity:.38;filter:saturate(.3)}
#hero .plaque.off:hover{opacity:.55}
#hero .seal-btn{cursor:pointer;color:#fbeee0}
#hero .seal-btn:disabled{opacity:.4;cursor:default}
@media (max-width:560px){#hero .hr-main{padding-bottom:calc(56px + env(safe-area-inset-bottom,0px))}} /* 狭い画面では札の帯が下に固定される（大名プレイと同じ）。その分あける */
@media (max-width:560px){#hero .hr-rb-l{display:none}}
@media (max-width:820px){#hero .bar .stats{order:3;flex-basis:100%}#hero .bar .cmds{margin-left:0}#hero .plaque{padding:5px 8px;font-size:12.5px}#hero .seal-btn{padding:5px 12px;font-size:14px}}
.hr-guide{display:block;width:100%;text-align:left;margin:0 0 16px;border-color:rgba(143,195,232,.55)!important;background:rgba(143,195,232,.07)!important}.hr-guide b{color:#9fcbe8}
.hr-tabs{display:flex;border-bottom:1px solid rgba(207,169,94,.2)}
.hr-tabs button{flex:1;background:none;border:0;padding:10px 0;color:#b8ab92;font-family:var(--font-ui,sans-serif);font-size:13px;border-bottom:2px solid transparent}
.hr-tabs button.on{color:#ece2cc;border-bottom-color:#cfa95e}
.hr-pane{padding:10px;overflow:auto;flex:1}
.hr-spot{display:flex;flex-direction:column;align-items:flex-start;width:100%;text-align:left;background:#1a1816;border:1px solid rgba(207,169,94,.22);padding:9px 12px;margin-bottom:6px;border-radius:3px}
.hr-spot:hover{border-color:#cfa95e}.hr-spot b{font-size:15px}.hr-spot span{font-size:12px;color:#b8ab92;font-family:var(--font-ui,sans-serif)}
.hr-spot.main{background:#3a1f16;border-color:#dc5a3e}.hr-spot.dim{opacity:.75}
.hr-mk{display:inline-block;font-style:normal;font-size:10px;line-height:1;padding:2px 4px;margin-right:6px;border-radius:2px;vertical-align:2px;font-family:var(--font-ui,sans-serif);font-weight:normal}.hr-mk.jun{background:#5a3a1a;color:#f0d6a0;border:1px solid #a87a3a}.hr-mk.sashi{background:#1f3540;color:#bfe0ee;border:1px solid #4f8aa3}
.hr-spot .hr-why{font-style:normal;font-size:11.5px;color:#d9927f;font-family:var(--font-ui,sans-serif);margin-top:2px}.hr-spot:disabled{opacity:.8;cursor:default}
.hr-asobi{border:1px solid #cfa95e;background:linear-gradient(#2a2218,#1a1714);padding:8px 10px 10px;margin:0 0 10px}.hr-asobi h4{margin:0 0 2px;font-size:14px;color:#f0d6a0}.hr-asobi p{margin:0 0 8px;font-size:12px;color:#b8ab92;font-family:var(--font-ui,sans-serif)}.hr-asobi .hr-spot{margin:0}
.hr-yakustrip{align-items:center;gap:6px;margin:0 0 8px}.hr-yakustrip>b{font-size:13px;color:#cfa95e}
.hr-note{font-size:12px;color:#b8ab92;margin:0 0 8px;line-height:1.6;font-family:var(--font-ui,sans-serif)}
.hr-none{color:#b8ab92}
.hr-person{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(207,169,94,.12)}
.hr-person img{border-radius:2px;flex:none}.hr-pi{flex:1;display:flex;flex-direction:column;min-width:0}.hr-pi b{font-size:14px}.hr-pi span{font-size:11.5px;color:#b8ab92;font-family:var(--font-ui,sans-serif)}
.hr-pi .hr-rel{color:#cfa95e}.hr-pa{display:flex;flex-direction:column;gap:4px}
.hr-town-row{display:grid;grid-template-columns:1fr auto auto;grid-template-areas:"n t j" "o t j";align-items:center;gap:0 8px;width:100%;text-align:left;background:#1a1816;border:1px solid rgba(207,169,94,.18);padding:7px 10px;margin-bottom:5px;border-radius:3px}
.hr-town-row:hover{border-color:#cfa95e}.hr-town-row b{grid-area:n}.hr-town-row span{grid-area:o;font-size:11.5px;color:#b8ab92;font-family:var(--font-ui,sans-serif)}
.hr-town-row em{grid-area:t;font-style:normal;font-size:11px;color:#1a1410;background:#cfa95e;padding:1px 6px;border-radius:2px}.hr-town-row i{grid-area:j;font-style:normal;color:#cfa95e;font-family:var(--font-ui,sans-serif)}
.hr-diary{list-style:none;margin:0;padding:0}.hr-diary li{padding:6px 0;border-bottom:1px solid rgba(207,169,94,.1);font-size:13px;line-height:1.6}.hr-diary small{display:block;color:#cfa95e;font-family:var(--font-ui,sans-serif);font-size:11px}
.hr-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;z-index:61;padding:16px}
.hr-report{background:#151517;border:1px solid #cfa95e;padding:18px 20px;max-width:560px;width:100%;max-height:80vh;overflow:auto;border-radius:4px}
.hr-report h3{font-family:var(--font-display,serif);font-weight:400;margin:0 0 10px;font-size:22px;color:#cfa95e}
.hr-report ul{margin:0 0 14px;padding-left:18px;line-height:1.75;font-size:14px}
.hr-busy{font-family:var(--font-display,serif);font-size:22px;color:#cfa95e}
@media (min-width:821px){.hr-main{height:100vh}.hr-body{overflow:hidden}.hr-side{overflow:hidden}.hr-scene{min-height:0}}
@media (max-width:820px){
  .hr-body{grid-template-columns:1fr}.hr-scene{min-height:360px}.hr-say{padding:14px 14px;width:calc(100% - 20px)}.hr-who{gap:12px}.hr-who img{width:80px;height:100px}.hr-scene.map{min-height:58vh}.hr-who p{font-size:17px}.hr-text{font-size:14px}.hr-side{border-left:0;border-top:1px solid rgba(207,169,94,.2)}


}
`;

// 一生の締めに添える主人公の年代記（第25段）
const ymOf = (st: GameState, turn: number) => { const m0 = (st.startMonth ?? 1) - 1 + (turn - 1); return `${(st.startYear ?? 1560) + Math.floor(m0 / 12)}.${(m0 % 12) + 1}`; };
function ichidaiHtml(st: GameState): string {
  const L = IC.ichidaiOf(st); if (!L.length) return '';
  return `<h4 style="margin:8px 0 2px">${esc(H.heroOf(st)?.name ?? '')}の年代記</h4><ol class="hr-ichidai">${L.map((x) => `<li><span>${esc(ymOf(st, x.turn))}</span> ${esc(x.text)}</li>`).join('')}</ol>`;
}
