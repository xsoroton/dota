// A match between bots, for same_test.go: returns everything the server would send, one line per message.
import './samemath.js';
import { addBot } from '../../../server/sim/bots.js';
import { World } from '../../../server/sim/world.js';
import { PrivateView, View } from '../../../server/view.js';
import { HEROES, HERO_IDS } from '../../../shared/heroes.js';

export function play(round, steps) {
  const heroes = Array.from({ length: 10 }, (_, i) => HERO_IDS[(round * 10 + i) % HERO_IDS.length]); // the next ten in every round
  const map = round < 3 ? 'three' : 'mid';
  const w = new World({ seed: round, map, players: heroes.map((hero, i) => ({ id: i, name: HEROES[hero].name, team: i % 2, hero })) });
  for (const p of w.players) {
    addBot(w, p, 'hard');
    // strong and rich from the start, so that they fight with everything there is
    p.gold = 20000;
    p.hero.level = 25;
    p.hero.points = 0;
    for (const ab of p.hero.abilities) ab.level = ab.maxLevel;
    p.hero.modsDirty = true;
  }
  const views = [0, 1, 2].map((team) => new View(w, team));
  const own = w.players.map((p) => new PrivateView(p));
  const out = [];
  for (let i = 0; i < steps && !w.over; i++) {
    w.step();
    const { events } = w;
    w.events = [];
    for (const v of views) out.push(v.delta(events));
    for (const p of own) out.push(p.delta(w) ?? '');
  }
  return out.join('\n');
}
