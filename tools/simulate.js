// Runs bot-only matches without rendering or networking, as fast as possible.
//   node tools/simulate.js [matches=1] [--map=three] [--difficulty=hard] [--speed=quick] [--seed=1] [--verbose] [--quiet] [--minutes=90]
import { SPEEDS, TEAM_NAMES, speedRules } from '../shared/constants.js';
import { World } from '../server/sim/world.js';
import { addBot } from '../server/sim/bots.js';
import { netWorth } from '../server/sim/economy.js';
import { HEROES, HERO_IDS } from '../shared/heroes.js';
import { MAPS } from '../shared/map.js';
import { fmtTime, mulberry32 } from '../shared/util.js';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const matches = Number(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 1);
const verbose = 'verbose' in args || (matches === 1 && !('quiet' in args));
const seed0 = Number(args.seed ?? 1);
const maxTime = Number(args.minutes ?? 90) * 60;
const speed = SPEEDS[args.speed ?? 'quick'];
if (!speed) throw new Error(`unknown speed, choose one of: ${Object.keys(SPEEDS).join(', ')}`);
const map = args.map ?? 'three';
if (!MAPS[map]) throw new Error(`unknown map, choose one of: ${Object.keys(MAPS).join(', ')}`);

export function playMatch(seed, difficulty = 'hard', { log, heroes } = {}) {
  const rng = mulberry32(seed * 7919);
  const pool = heroes ?? HERO_IDS.slice().sort(() => rng() - 0.5);
  const players = pool.slice(0, 10).map((hero, i) => ({ id: i, name: HEROES[hero].name, team: i < 5 ? 0 : 1, hero }));
  const w = new World({ seed, players, map, settings: speedRules(speed, map) });
  const diffs = Array.isArray(difficulty) ? difficulty : [difficulty, difficulty];
  for (const p of w.players) addBot(w, p, diffs[p.team]);
  let worst = 0;
  while (!w.over && w.time < maxTime) {
    const a = performance.now();
    w.step();
    worst = Math.max(worst, performance.now() - a);
    if (log) for (const e of w.events) log(w, e);
    w.events.length = 0;
  }
  return { w, worst };
}

if (process.argv[1].endsWith('simulate.js')) {
  const perHero = {};
  let wins = [0, 0];
  const times = [];
  const t0 = performance.now();
  let ticks = 0;
  for (let i = 0; i < matches; i++) {
    const { w, worst } = playMatch(seed0 + i, args.difficulty ?? 'hard', {
      log: verbose ? (ww, e) => {
        const d = e.d;
        const n = (id) => ww.players[id]?.name ?? '-';
        if (d[0] === 'kill') console.log(fmtTime(ww.time).padStart(6), `  ${n(d[1])} killed ${n(d[2])}${d[3].length ? ` (+${d[3].map(n).join(', ')})` : ''} for ${d[4]}g`);
        else if (d[0] === 'bk') console.log(fmtTime(ww.time).padStart(6), `* ${TEAM_NAMES[d[1]]} lost ${d[3]} ${d[4]}${d[6] ? ' (denied)' : ''}`);
        else if (d[0] === 'boss') console.log(fmtTime(ww.time).padStart(6), `# Roshan killed by ${TEAM_NAMES[d[1]]}, aegis: ${n(d[2])}`);
      } : null,
    });
    ticks += w.tick;
    const winner = w.over ? w.over.winner : -1;
    if (winner >= 0) wins[winner]++;
    times.push(w.time);
    if (verbose) {
      console.log(`\nWinner: ${winner < 0 ? 'nobody (time limit)' : TEAM_NAMES[winner]} at ${fmtTime(w.time)}, score ${w.score.join('-')}, slowest tick ${worst.toFixed(1)}ms`);
      for (const p of w.players) {
        const s = p.stats;
        const m = w.time / 60;
        console.log(`${TEAM_NAMES[p.team].padEnd(7)} ${p.name.padEnd(8)} L${String(p.hero.level).padEnd(2)} ${`${s.kills}/${s.deaths}/${s.assists}`.padEnd(9)} LH ${String(s.lastHits).padEnd(3)} DN ${String(s.denies).padEnd(3)} GPM ${String(Math.round(s.goldEarned / m)).padEnd(4)} XPM ${String(Math.round(s.xpEarned / m)).padEnd(4)} NW ${String(netWorth(p)).padEnd(6)} HD ${String(Math.round(s.heroDamage)).padEnd(6)} BD ${String(Math.round(s.buildingDamage)).padEnd(5)} Heal ${String(Math.round(s.healing)).padEnd(5)} ${p.items.filter(Boolean).map((i) => i.id).join(',')}`);
      }
    } else console.log(`#${seed0 + i} winner ${winner < 0 ? '-' : TEAM_NAMES[winner]} ${fmtTime(w.time)} score ${w.score.join('-')} worst tick ${worst.toFixed(1)}ms`);
    for (const p of w.players) {
      const r = (perHero[p.heroId] ??= { n: 0, win: 0, k: 0, d: 0, a: 0, gpm: 0, hd: 0, bd: 0, lh: 0 });
      r.n++;
      if (p.team === winner) r.win++;
      r.k += p.stats.kills;
      r.d += p.stats.deaths;
      r.a += p.stats.assists;
      r.gpm += p.stats.goldEarned / (w.time / 60);
      r.hd += p.stats.heroDamage;
      r.bd += p.stats.buildingDamage;
      r.lh += p.stats.lastHits;
    }
  }
  if (matches > 1 || !verbose) {
    times.sort((a, b) => a - b);
    console.log(`\n${TEAM_NAMES[0]} ${wins[0]} : ${wins[1]} ${TEAM_NAMES[1]}, unfinished ${matches - wins[0] - wins[1]}, median length ${fmtTime(times[times.length >> 1])} (min ${fmtTime(times[0])}, max ${fmtTime(times[times.length - 1])})`);
    console.log(`${((performance.now() - t0) / ticks).toFixed(3)} ms per tick`);
    for (const [id, r] of Object.entries(perHero).sort((a, b) => b[1].win / b[1].n - a[1].win / a[1].n)) {
      const f = (v, d = 1) => (v / r.n).toFixed(d);
      console.log(`${id.padEnd(9)} games ${String(r.n).padEnd(3)} win ${String(Math.round((100 * r.win) / r.n)).padStart(3)}%  K/D/A ${f(r.k)}/${f(r.d)}/${f(r.a)}  GPM ${f(r.gpm, 0)}  LH ${f(r.lh, 0)}  hero dmg ${f(r.hd, 0)}  bld dmg ${f(r.bd, 0)}`);
    }
  }
}
