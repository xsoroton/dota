// Vector art for everything that stands on the map, drawn from above. Figures face +x and are
// posed procedurally: `a` = { walk: phase | null, windup: 0..1 | null, swing: 0..1 | null, cast: 0..1 | null, t: seconds }.
import { K } from '/shared/constants.js';
import { HEROES } from '/shared/heroes.js';
import { RUNES } from '/shared/buffs.js';
import { TAU, alpha, circle, drawIcon, ellipse, fillStroke, glow, line, makeCanvas, poly, shade } from './draw.js';
import { drawGunner, gunnerPortrait } from './gunner.js';
import { artOf, heroOf } from './looks.js';
import { ORIGINAL_ARMS, ORIGINAL_WEAPONS, drawDeathWard, drawMine, originalBack, originalTop, originalWhole } from './originals2d.js';

export const TEAM_COLOR = ['#f0c24a', '#e0503c', '#b0a890'];
export const HERO_SCALE = 1.16;

// --- weapons: drawn at the hand, pointing towards +x, in units of half a shoulder width ------------------

const WEAPONS = {
  /** One of Axe's two, smaller than the war axe: a hatchet with its edge to the outside. */
  hatchet(c, S, head, side) {
    line(c, -0.3 * S, 0, 0.95 * S, 0, 0.13 * S, '#8a5a2e');
    poly(c, [0.58 * S, 0, 0.5 * S, 0.52 * side * S, 1.08 * S, 0.54 * side * S, 0.92 * S, 0, 0.9 * S, -0.14 * side * S, 0.62 * S, -0.14 * side * S]);
    fillStroke(c, head);
    line(c, 0.53 * S, 0.49 * side * S, 1.04 * S, 0.51 * side * S, 0.07 * S, '#e8eef4');
  },
  axe(c, S) {
    line(c, -0.5 * S, 0, 1.25 * S, 0, 0.14 * S, '#5b3d22');
    for (const m of [1, -1]) {
      c.beginPath();
      c.moveTo(0.78 * S, 0.05 * m * S);
      c.quadraticCurveTo(0.62 * S, 0.5 * m * S, 0.55 * S, 0.62 * m * S);
      c.quadraticCurveTo(1.05 * S, 0.78 * m * S, 1.4 * S, 0.42 * m * S);
      c.quadraticCurveTo(1.12 * S, 0.3 * m * S, 1.12 * S, 0.05 * m * S);
      c.closePath();
      fillStroke(c, '#c9ced6');
    }
  },
  blunderbuss(c, S) {
    c.beginPath();
    c.roundRect(-0.65 * S, -0.13 * S, 0.8 * S, 0.26 * S, 0.06 * S);
    fillStroke(c, '#6d4424');
    c.beginPath();
    c.roundRect(0.05 * S, -0.09 * S, 1.75 * S, 0.18 * S, 0.04 * S);
    fillStroke(c, '#8b9099');
    c.beginPath();
    c.roundRect(0.2 * S, -0.2 * S, 0.5 * S, 0.12 * S, 0.05 * S);
    fillStroke(c, '#caa24c');
  },
  cleaver(c, S) {
    line(c, -0.3 * S, 0, 0.5 * S, 0, 0.16 * S, '#4b2f1c');
    poly(c, [0.45 * S, -0.14 * S, 1.45 * S, -0.2 * S, 1.5 * S, 0.42 * S, 0.5 * S, 0.36 * S]);
    fillStroke(c, '#b9bec4');
    c.fillStyle = 'rgba(150,20,20,0.7)';
    ellipse(c, 1.2 * S, 0.28 * S, 0.2 * S, 0.1 * S);
    c.fill();
    circle(c, 1.32 * S, -0.06 * S, 0.06 * S);
    c.fillStyle = '#333';
    c.fill();
  },
  greatsword(c, S) {
    line(c, -0.42 * S, 0, 0.1 * S, 0, 0.14 * S, '#5b3d22');
    poly(c, [0.18 * S, -0.15 * S, 1.75 * S, -0.12 * S, 2.0 * S, 0, 1.75 * S, 0.12 * S, 0.18 * S, 0.15 * S]);
    fillStroke(c, '#dfe7f0');
    line(c, 0.25 * S, 0, 1.7 * S, 0, 0.05 * S, '#7fa6d8');
    line(c, 0.14 * S, -0.36 * S, 0.14 * S, 0.36 * S, 0.13 * S, '#d7b04a');
  },
  katana(c, S) {
    line(c, -0.4 * S, 0, 0.1 * S, 0, 0.12 * S, '#241a2a');
    c.beginPath();
    c.moveTo(0.12 * S, -0.07 * S);
    c.quadraticCurveTo(1.0 * S, -0.16 * S, 1.8 * S, 0.12 * S);
    c.quadraticCurveTo(1.0 * S, 0.06 * S, 0.12 * S, 0.08 * S);
    c.closePath();
    fillStroke(c, '#f4f6fa');
    circle(c, 0.1 * S, 0, 0.14 * S);
    fillStroke(c, '#d9a13b');
  },
  totem(c, S) {
    c.fillStyle = '#6b4526';
    c.beginPath();
    c.roundRect(-0.3 * S, -0.24 * S, 1.9 * S, 0.48 * S, 0.12 * S);
    fillStroke(c, '#7c5230');
    for (const x of [0.2, 0.75, 1.25]) line(c, x * S, -0.24 * S, x * S, 0.24 * S, 0.08 * S, '#e09a4a');
    circle(c, 1.42 * S, -0.09 * S, 0.06 * S);
    c.fillStyle = '#ffd27a';
    c.fill();
    circle(c, 1.42 * S, 0.09 * S, 0.06 * S);
    c.fill();
  },
  rifle(c, S) { // the SVD: skeleton stock, wooden handguard, long barrel, scope
    c.beginPath(); // the stock with its hole
    c.moveTo(-0.7 * S, -0.1 * S);
    c.lineTo(0, -0.08 * S);
    c.lineTo(0, 0.08 * S);
    c.lineTo(-0.7 * S, 0.22 * S);
    c.closePath();
    fillStroke(c, '#a4561c');
    line(c, -0.55 * S, 0.06 * S, -0.2 * S, 0.02 * S, 0.07 * S, '#3a1e0c');
    c.beginPath();
    c.roundRect(0, -0.11 * S, 0.62 * S, 0.22 * S, 0.04 * S);
    fillStroke(c, '#2b3038');
    c.beginPath();
    c.roundRect(0.6 * S, -0.1 * S, 0.5 * S, 0.2 * S, 0.06 * S);
    fillStroke(c, '#a4561c');
    line(c, 1.1 * S, 0, 1.95 * S, 0, 0.08 * S, '#4a525c');
    line(c, 1.95 * S, 0, 2.15 * S, 0, 0.13 * S, '#2b3038');
    c.beginPath();
    c.roundRect(0.08 * S, -0.24 * S, 0.68 * S, 0.13 * S, 0.05 * S);
    fillStroke(c, '#1c1b1a');
    circle(c, 0.76 * S, -0.175 * S, 0.075 * S);
    fillStroke(c, '#8fe6ff');
  },
  dagger(c, S) {
    line(c, -0.18 * S, 0, 0.1 * S, 0, 0.12 * S, '#221c3a');
    poly(c, [0.1 * S, -0.13 * S, 0.95 * S, 0, 0.1 * S, 0.13 * S]);
    fillStroke(c, '#cfd3ff');
  },
  staff(c, S, L) {
    line(c, -0.75 * S, 0, 1.15 * S, 0, 0.12 * S, '#6e5a45');
    circle(c, 1.25 * S, 0, 0.24 * S);
    fillStroke(c, L.orb ?? '#9fe0ff');
    glow(c, 1.25 * S, 0, 0.85 * S, L.orb ?? '#9fe0ff', 0.7);
  },
  hammer(c, S) {
    line(c, -0.45 * S, 0, 1.2 * S, 0, 0.13 * S, '#5e3f29');
    c.beginPath();
    c.roundRect(0.85 * S, -0.5 * S, 0.5 * S, S, 0.08 * S);
    fillStroke(c, '#a9b4c4');
    for (const m of [1, -1]) {
      c.beginPath();
      c.roundRect(0.8 * S, (0.42 * m - 0.09) * S, 0.6 * S, 0.18 * S, 0.04 * S);
      fillStroke(c, '#e3ac3e');
    }
    circle(c, 1.1 * S, 0, 0.13 * S);
    c.fillStyle = '#fff3b4';
    c.fill();
    glow(c, 1.1 * S, 0, 0.7 * S, '#ffe27a', 0.6);
  },
  sword(c, S) {
    line(c, -0.2 * S, 0, 0.1 * S, 0, 0.14 * S, '#4b3320');
    poly(c, [0.1 * S, -0.12 * S, 1.15 * S, -0.08 * S, 1.32 * S, 0, 1.15 * S, 0.08 * S, 0.1 * S, 0.12 * S]);
    fillStroke(c, '#d0d6dc');
    line(c, 0.1 * S, -0.28 * S, 0.1 * S, 0.28 * S, 0.12 * S, '#7d6a4a');
  },
  club(c, S) {
    line(c, -0.2 * S, 0, 0.6 * S, 0, 0.2 * S, '#5b3d22');
    ellipse(c, 1.0 * S, 0, 0.55 * S, 0.27 * S);
    fillStroke(c, '#7a5634');
    for (const [x, y] of [[0.8, -0.2], [1.1, 0.22], [1.3, -0.12]]) {
      circle(c, x * S, y * S, 0.07 * S);
      c.fillStyle = '#d8d0c0';
      c.fill();
    }
  },
  ...ORIGINAL_WEAPONS,
};

// --- people --------------------------------------------------------------------------------------------------

/** Rotation of the weapon arm during an attack. */
function armAngle(a, rest, raised, end) {
  if (a.windup !== null) return rest + (raised - rest) * Math.min(1, a.windup * 1.15);
  if (a.swing !== null) {
    const k = a.swing;
    return k < 0.45 ? raised + (end - raised) * (k / 0.45) : end + (rest - end) * ((k - 0.45) / 0.55);
  }
  return rest;
}

export function humanoid(c, L, a) {
  if (L.weapon === 'gunner') return drawGunner(c, L, a);
  const S = 30 * (L.size ?? 1);
  const step = a.walk === null ? 0 : Math.sin(a.walk) * 0.46;
  const sway = a.walk === null ? Math.sin(a.t * 2) * 0.02 : Math.sin(a.walk) * 0.08;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (originalWhole(c, S, L, a)) return;
  // feet
  if (!L.mist && !L.cat) for (const m of [1, -1]) {
    ellipse(c, step * m * S, 0.36 * m * S, 0.36 * S, 0.21 * S);
    fillStroke(c, '#2a1f18');
  }
  // cape
  if (L.cape) {
    const wv = Math.sin(a.t * (a.walk === null ? 1.6 : 6)) * 0.1;
    const len = a.walk === null ? 1.1 : 1.45;
    c.beginPath();
    c.moveTo(0.05 * S, -0.72 * S);
    c.quadraticCurveTo(-0.7 * S, -0.8 * S, -len * S, (-0.6 + wv) * S);
    c.quadraticCurveTo((-len - 0.12) * S, wv * S, -len * S, (0.6 + wv) * S);
    c.quadraticCurveTo(-0.7 * S, 0.8 * S, 0.05 * S, 0.72 * S);
    c.closePath();
    fillStroke(c, L.cape);
    line(c, -0.35 * S, 0, (-len + 0.1) * S, wv * S, 0.06 * S, alpha('#000000', 0.22));
  }
  c.rotate(sway);
  originalBack(c, S, L, a);

  // arms and weapons
  const hand = (x, y) => {
    circle(c, x, y, 0.2 * S);
    fillStroke(c, L.skin);
  };
  const w = L.weapon;
  const castUp = a.cast !== null ? Math.sin(a.cast * Math.PI) : 0;
  if (w === 'daggers') {
    for (const m of [1, -1]) {
      c.save();
      const ang = armAngle(a, 0.35, 1.0, -0.75) * m;
      c.translate(0.42 * S, 0.62 * m * S);
      c.rotate(ang);
      WEAPONS.dagger(c, S);
      hand(0, 0);
      c.restore();
    }
  } else if (w === 'axes') {
    // one in each hand, and they take turns
    for (const m of [1, -1]) {
      c.save();
      c.translate(0.34 * S, 0.68 * m * S);
      c.rotate((armAngle(a, 0.3, 1.45, -0.95) - castUp * 0.6) * m);
      WEAPONS.hatchet(c, S, m > 0 ? '#8d97a4' : '#7c3530', m);
      hand(0, 0);
      c.restore();
    }
  } else if (w === 'bow') {
    const pull = a.windup ?? 0;
    const bx = 0.72 * S;
    c.strokeStyle = '#7b5a34';
    c.lineWidth = 0.13 * S;
    c.beginPath();
    c.arc(bx - 0.62 * S, 0, 1.0 * S, -1.0, 1.0);
    c.stroke();
    const ex = bx - 0.62 * S + Math.cos(1) * S;
    const ey = Math.sin(1) * S;
    c.strokeStyle = 'rgba(240,250,255,0.85)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(ex, -ey);
    c.lineTo(ex - pull * 0.62 * S, 0);
    c.lineTo(ex, ey);
    c.stroke();
    if (a.windup !== null) line(c, ex - pull * 0.62 * S, 0, ex - pull * 0.62 * S + 1.15 * S, 0, 0.07 * S, '#e8f6ff');
    hand(0.95 * S, 0);
    hand(ex - pull * 0.62 * S, 0.05 * S);
  } else if (w === 'rifle') {
    const kick = a.swing !== null ? (1 - a.swing) * 0.3 : 0;
    c.save();
    c.translate((0.5 - kick) * S, 0.36 * S);
    c.rotate(-0.1);
    WEAPONS.rifle(c, S);
    hand(0.75 * S, 0.02 * S);
    hand(-0.05 * S, 0.12 * S);
    c.restore();
  } else if (w === 'flame') {
    for (const m of [1, -1]) {
      const reach = 0.55 + (m === 1 ? (a.windup ?? 0) * -0.25 + (a.swing !== null ? (1 - a.swing) * 0.5 : 0) : 0) + castUp * 0.35;
      const hx = reach * S;
      const hy = (0.66 - castUp * 0.25) * m * S;
      hand(hx, hy);
      const f = 0.55 + Math.sin(a.t * 13 + m) * 0.12 + (a.windup ?? 0) * 0.4 + castUp * 0.5;
      glow(c, hx + 0.15 * S, hy, f * S, '#ff8a30', 0.9);
    }
  } else if (ORIGINAL_ARMS[w]) ORIGINAL_ARMS[w](c, S, L, a, { hand, arm: (...o) => armAngle(a, ...o), up: castUp });
  else {
    const twoHanded = ['greatsword', 'longsword', 'totem', 'axe', 'katana', 'hammer', 'anchor'].includes(w);
    const ang = armAngle(a, 0.55, 1.55, -1.05) - castUp * 0.6;
    const ranged = ['staff', 'crook', 'scythe', 'bomb', 'bolt'].includes(w);
    c.save();
    c.translate((ranged ? 0.45 + (a.swing !== null ? (1 - a.swing) * 0.35 : 0) : 0.32) * S, 0.66 * S);
    c.rotate(ranged ? 0.12 - (a.windup ?? 0) * 0.5 - castUp * 0.4 : ang);
    WEAPONS[w](c, S, L, a);
    hand(0, 0);
    if (twoHanded) hand(-0.3 * S, 0);
    c.restore();
    if (!twoHanded) {
      const [lx, ly] = [(0.42 + castUp * 0.4) * S, -0.66 * S];
      if (L.claw) {
        for (const q of [-0.5, -0.17, 0.17, 0.5]) line(c, lx, ly, lx + Math.cos(q) * 0.58 * S, ly + Math.sin(q) * 0.58 * S, 0.12 * S, '#2a1512');
        circle(c, lx, ly, 0.31 * S);
        fillStroke(c, L.claw);
      } else if (L.hook) {
        const hy = -0.94 * S; // beside the belly
        line(c, lx, hy, lx + 0.55 * S, hy, 0.09 * S, '#5c6068');
        c.strokeStyle = '#c3cad0';
        c.lineWidth = 0.12 * S;
        c.beginPath();
        c.arc(lx + 0.78 * S, hy, 0.24 * S, Math.PI, Math.PI * 2.55);
        c.stroke();
        hand(lx, hy);
      } else if (L.shield) {
        c.save();
        c.translate(0.42 * S, -0.62 * S);
        ellipse(c, 0, 0, 0.26 * S, 0.5 * S, 0.25);
        fillStroke(c, L.shield);
        circle(c, 0.04 * S, 0, 0.12 * S);
        c.fillStyle = L.trim;
        c.fill();
        c.restore();
      } else hand(lx, ly);
    }
  }

  // torso
  if (L.belly) {
    ellipse(c, 0.12 * S, 0, 0.72 * S, 0.86 * S);
    fillStroke(c, L.skin);
    line(c, 0.55 * S, -0.35 * S, 0.62 * S, 0.3 * S, 0.05 * S, 'rgba(90,30,30,0.7)');
  }
  ellipse(c, -0.04 * S, 0, 0.5 * S, 0.86 * S);
  fillStroke(c, L.body);
  ellipse(c, 0.06 * S, -0.12 * S, 0.26 * S, 0.5 * S);
  c.fillStyle = shade(L.body, 0.2);
  c.fill();
  if (L.stripes) { // a telnyashka
    c.save();
    ellipse(c, -0.04 * S, 0, 0.5 * S, 0.86 * S);
    c.clip();
    for (let x = -0.46; x < 0.5; x += 0.18) line(c, x * S, -0.9 * S, x * S, 0.9 * S, 0.08 * S, L.stripes);
    c.restore();
  }
  if (L.quilt) { // a padded jacket with a number on the chest and a bottle in its pocket
    for (const y of [-0.56, -0.28, 0.28, 0.56]) line(c, -0.4 * S, y * S, 0.3 * S, y * S, 0.05 * S, L.quilt);
    line(c, 0.32 * S, 0.12 * S, 0.32 * S, 0.42 * S, 0.13 * S, '#a39d8d');
    line(c, 0.32 * S, 0.17 * S, 0.32 * S, 0.37 * S, 0.05 * S, '#26282c');
    c.save();
    c.translate(0.2 * S, -0.5 * S);
    c.rotate(-0.35);
    ellipse(c, 0, 0, 0.21 * S, 0.11 * S);
    fillStroke(c, L.bottle);
    line(c, 0.14 * S, 0, 0.36 * S, 0, 0.08 * S, L.bottle);
    c.restore();
  }
  for (const m of [1, -1]) {
    ellipse(c, -0.02 * S, 0.74 * m * S, 0.36 * S, 0.28 * S);
    fillStroke(c, L.trim);
    ellipse(c, 0.04 * S, 0.7 * m * S, 0.18 * S, 0.12 * S);
    c.fillStyle = shade(L.trim, 0.35);
    c.fill();
  }

  // head
  if (L.mane) {
    const wv = Math.sin(a.t * (a.walk === null ? 1.8 : 7)) * 0.1;
    c.beginPath();
    c.moveTo(0.1 * S, -0.4 * S);
    c.quadraticCurveTo(-0.45 * L.mane * S, (-0.42 + wv) * S, -L.mane * S, wv * 2 * S);
    c.quadraticCurveTo(-0.45 * L.mane * S, (0.42 + wv) * S, 0.1 * S, 0.4 * S);
    c.closePath();
    fillStroke(c, L.hair);
  }
  if (L.beard) {
    ellipse(c, 0.44 * S, 0, 0.24 * S, 0.3 * S);
    fillStroke(c, L.beard);
  }
  if (L.horns) {
    for (const m of [1, -1]) {
      c.beginPath();
      c.moveTo(0.02 * S, 0.3 * m * S);
      c.quadraticCurveTo(0.12 * S, 0.78 * m * S, 0.62 * S, 0.6 * m * S);
      c.quadraticCurveTo(0.3 * S, 0.5 * m * S, 0.26 * S, 0.24 * m * S);
      c.closePath();
      fillStroke(c, '#e2d8c0');
    }
  }
  circle(c, 0.1 * S, 0, 0.42 * S);
  fillStroke(c, L.skin);
  // hair or helmet covers the back of the head
  c.beginPath();
  c.arc(0.1 * S, 0, 0.42 * S, 0.95, TAU - 0.95);
  c.closePath();
  fillStroke(c, L.hood ?? L.hair ?? '#333');
  if (L.hat) {
    // a cap with goggles
    circle(c, 0.04 * S, 0, 0.44 * S);
    fillStroke(c, L.hat);
    for (const m of [1, -1]) {
      circle(c, 0.3 * S, 0.17 * m * S, 0.13 * S);
      fillStroke(c, '#9fe0ff', '#c9a25a', 2);
    }
  }
  if (L.ushanka) {
    // the face of a long night, then the hat with its flaps: one lies, the other stands out
    ellipse(c, 0.36 * S, 0.17 * S, 0.14 * S, 0.12 * S);
    c.fillStyle = '#5b2a66';
    c.fill();
    for (const m of [1, -1]) {
      circle(c, 0.38 * S, 0.15 * m * S, 0.045 * S);
      c.fillStyle = '#1a1210';
      c.fill();
    }
    circle(c, 0.53 * S, 0, 0.11 * S);
    c.fillStyle = '#b0574a';
    c.fill();
    line(c, 0.46 * S, -0.15 * S, 0.47 * S, 0.16 * S, 0.06 * S, '#35100f');
    line(c, 0.47 * S, -0.09 * S, 0.47 * S, -0.04 * S, 0.06 * S, '#f0dfa8');
    ellipse(c, -0.04 * S, 0.44 * S, 0.24 * S, 0.17 * S);
    fillStroke(c, L.fur);
    ellipse(c, -0.05 * S, 0.42 * S, 0.16 * S, 0.1 * S);
    c.fillStyle = L.ushanka;
    c.fill();
    ellipse(c, -0.08 * S, -0.58 * S, 0.21 * S, 0.33 * S, 0.3);
    fillStroke(c, L.fur);
    ellipse(c, -0.08 * S, -0.56 * S, 0.13 * S, 0.24 * S, 0.3);
    c.fillStyle = L.ushanka;
    c.fill();
    // fur all around, the cloth crown with its crossing seams inside
    ellipse(c, -0.03 * S, 0, 0.42 * S, 0.47 * S);
    fillStroke(c, L.fur);
    ellipse(c, -0.08 * S, 0, 0.29 * S, 0.35 * S);
    fillStroke(c, L.ushanka);
    line(c, -0.35 * S, 0, 0.19 * S, 0, 0.03 * S, L.quilt);
    line(c, -0.22 * S, -0.29 * S, 0.06 * S, 0.29 * S, 0.03 * S, L.quilt);
    line(c, -0.22 * S, 0.29 * S, 0.06 * S, -0.29 * S, 0.03 * S, L.quilt);
  }
  if (L.beret) { // pulled to the right, the badge in front on the left
    ellipse(c, 0.02 * S, 0.08 * S, 0.42 * S, 0.48 * S);
    fillStroke(c, L.beret);
    circle(c, 0.3 * S, -0.16 * S, 0.09 * S);
    c.fillStyle = '#cf2b22';
    c.fill();
    circle(c, 0.33 * S, -0.16 * S, 0.045 * S);
    c.fillStyle = '#ffd24a';
    c.fill();
  }
  if (L.mask) {
    ellipse(c, 0.34 * S, 0, 0.17 * S, 0.3 * S);
    fillStroke(c, L.mask);
  } else if (!L.hat && !L.beret && !L.ushanka) {
    c.fillStyle = L.eyes ?? '#1a1210';
    for (const m of [1, -1]) {
      circle(c, 0.4 * S, 0.14 * m * S, 0.055 * S);
      c.fill();
    }
  }
  circle(c, 0.0, -0.12 * S, 0.13 * S);
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fill();
  originalTop(c, S, L, a);
}

const CREEP_LOOK = [
  {
    melee: { body: '#5f7a35', trim: '#d8b24a', skin: '#c99c6c', hair: '#8f6a34', shield: '#7a5a30', weapon: 'sword', size: 0.72 },
    ranged: { body: '#4f7a5a', trim: '#e0c46a', skin: '#b9a07a', hood: '#3f6a44', weapon: 'staff', orb: '#c8ff7a', size: 0.68 },
  },
  {
    melee: { body: '#6a2a2c', trim: '#8a8078', skin: '#9a7a78', hair: '#2a1a1c', shield: '#4a2226', weapon: 'sword', size: 0.72, horns: true, eyes: '#ff6a3a' },
    ranged: { body: '#4a2a44', trim: '#a05a4a', skin: '#8a7080', hood: '#331a30', weapon: 'staff', orb: '#ff6a4a', size: 0.68, eyes: '#ff6a3a' },
  },
];

function siege(c, team, a) {
  const S = 34;
  const roll = a.walk === null ? 0 : a.walk * 0.6;
  for (const x of [-0.55, 0.55]) {
    for (const m of [1, -1]) {
      c.beginPath();
      c.roundRect((x - 0.28) * S, (0.62 * m - 0.12) * S, 0.56 * S, 0.24 * S, 4);
      fillStroke(c, '#3a2a1c');
      const o = ((roll % 1) + 1) % 1;
      line(c, (x - 0.2 + o * 0.4) * S, (0.62 * m - 0.1) * S, (x - 0.2 + o * 0.4) * S, (0.62 * m + 0.1) * S, 2, '#8a6a44');
    }
  }
  c.beginPath();
  c.roundRect(-0.85 * S, -0.45 * S, 1.7 * S, 0.9 * S, 5);
  fillStroke(c, team === 0 ? '#8a6636' : '#54303a');
  line(c, -0.75 * S, -0.2 * S, 0.75 * S, -0.2 * S, 3, 'rgba(0,0,0,0.3)');
  line(c, -0.75 * S, 0.2 * S, 0.75 * S, 0.2 * S, 3, 'rgba(0,0,0,0.3)');
  const arm = a.windup !== null ? -a.windup * 0.8 : a.swing !== null ? (1 - a.swing) * 0.5 : -0.2;
  line(c, -0.5 * S, 0, (0.5 + arm * 0.5) * S, 0, 6, '#c9a060');
  circle(c, (0.55 + arm * 0.5) * S, 0, 0.24 * S);
  fillStroke(c, TEAM_COLOR[team]);
}

// --- monsters ------------------------------------------------------------------------------------------------------

function wolf(c, big, a) {
  const S = big ? 34 : 27;
  const col = big ? '#6d7484' : '#8a8278';
  const run = a.walk === null ? 0 : Math.sin(a.walk * 1.4);
  for (const [x, m, p] of [[0.55, 1, 1], [0.55, -1, -1], [-0.6, 1, -1], [-0.6, -1, 1]]) {
    ellipse(c, (x + run * 0.25 * p) * S, 0.42 * m * S, 0.28 * S, 0.12 * S);
    fillStroke(c, shade(col, -0.35));
  }
  c.beginPath();
  c.moveTo(-0.95 * S, 0);
  c.quadraticCurveTo(-1.5 * S, Math.sin(a.t * 7) * 0.35 * S, -1.75 * S, Math.sin(a.t * 7 + 0.6) * 0.5 * S);
  c.strokeStyle = shade(col, -0.15);
  c.lineWidth = 0.26 * S;
  c.stroke();
  ellipse(c, -0.15 * S, 0, 0.98 * S, 0.44 * S);
  fillStroke(c, col);
  ellipse(c, -0.1 * S, 0, 0.8 * S, 0.17 * S);
  c.fillStyle = shade(col, -0.3);
  c.fill();
  const bite = (a.windup ?? 0) * -0.2 + (a.swing !== null ? (1 - a.swing) * 0.45 : 0);
  c.translate(bite * S, 0);
  poly(c, [0.6 * S, -0.34 * S, 1.15 * S, -0.24 * S, 1.6 * S, 0, 1.15 * S, 0.24 * S, 0.6 * S, 0.34 * S]);
  fillStroke(c, shade(col, 0.12));
  for (const m of [1, -1]) {
    poly(c, [0.62 * S, 0.18 * m * S, 0.5 * S, 0.56 * m * S, 0.86 * S, 0.32 * m * S]);
    fillStroke(c, shade(col, -0.2));
    circle(c, 1.05 * S, 0.13 * m * S, 0.06 * S);
    c.fillStyle = big ? '#ff5a3a' : '#ffd24a';
    c.fill();
  }
}

function golem(c, a) {
  const S = 36;
  const st = a.walk === null ? 0 : Math.sin(a.walk) * 0.25;
  for (const m of [1, -1]) {
    poly(c, [st * m * S - 0.3 * S, 0.3 * m * S, st * m * S + 0.4 * S, 0.25 * m * S, st * m * S + 0.45 * S, 0.62 * m * S, st * m * S - 0.25 * S, 0.7 * m * S]);
    fillStroke(c, '#6a665e');
  }
  const p = (a.windup ?? 0) * -0.35 + (a.swing !== null ? (1 - a.swing) * 0.7 : 0);
  for (const m of [1, -1]) {
    const k = m === 1 ? p : p * 0.4;
    poly(c, [(0.3 + k) * S, 0.72 * m * S, (0.85 + k) * S, 0.62 * m * S, (1.05 + k) * S, 0.95 * m * S, (0.6 + k) * S, 1.25 * m * S, (0.2 + k) * S, 1.05 * m * S]);
    fillStroke(c, '#8a857a');
  }
  poly(c, [-0.7 * S, -0.5 * S, -0.3 * S, -0.95 * S, 0.4 * S, -0.85 * S, 0.7 * S, -0.25 * S, 0.6 * S, 0.5 * S, 0.1 * S, 0.95 * S, -0.55 * S, 0.75 * S, -0.85 * S, 0.1 * S]);
  fillStroke(c, '#7d786d');
  poly(c, [-0.4 * S, -0.45 * S, 0.2 * S, -0.6 * S, 0.35 * S, -0.1 * S, -0.2 * S, 0.1 * S]);
  c.fillStyle = '#a09a8c';
  c.fill();
  poly(c, [0.15 * S, -0.35 * S, 0.7 * S, -0.3 * S, 0.8 * S, 0.1 * S, 0.6 * S, 0.38 * S, 0.12 * S, 0.3 * S]);
  fillStroke(c, '#938d80');
  for (const y of [-0.12, 0.16]) glow(c, 0.66 * S, y * S, 0.24 * S, '#60ffb0', 1);
}

function dragon(c, a) {
  const S = 40;
  const flap = 0.75 + Math.sin(a.t * (a.walk === null ? 2.2 : 6)) * 0.22;
  for (const m of [1, -1]) {
    c.beginPath();
    c.moveTo(0.35 * S, 0.2 * m * S);
    c.lineTo(0.55 * S, 1.5 * m * flap * S);
    c.quadraticCurveTo(0.1 * S, 1.2 * m * flap * S, -0.1 * S, 1.75 * m * flap * S);
    c.quadraticCurveTo(-0.35 * S, 1.1 * m * flap * S, -0.8 * S, 1.2 * m * flap * S);
    c.lineTo(-0.55 * S, 0.2 * m * S);
    c.closePath();
    fillStroke(c, '#8c2a2c');
    line(c, 0.35 * S, 0.2 * m * S, 0.55 * S, 1.5 * m * flap * S, 5, '#3a3947');
  }
  c.beginPath();
  c.moveTo(-0.6 * S, 0);
  c.quadraticCurveTo(-1.4 * S, 0.35 * Math.sin(a.t * 2) * S, -1.9 * S, 0.5 * Math.sin(a.t * 2 + 0.7) * S);
  c.strokeStyle = '#33323f';
  c.lineWidth = 0.28 * S;
  c.stroke();
  ellipse(c, -0.05 * S, 0, 0.85 * S, 0.45 * S);
  fillStroke(c, '#3f3e4e');
  for (let i = -2; i < 3; i++) {
    poly(c, [(i * 0.28 - 0.08) * S, -0.1 * S, (i * 0.28 + 0.12) * S, 0, (i * 0.28 - 0.08) * S, 0.1 * S]);
    c.fillStyle = '#ff7a30';
    c.fill();
  }
  const n = (a.windup ?? 0) * -0.2 + (a.swing !== null ? (1 - a.swing) * 0.3 : 0);
  poly(c, [(0.65 + n) * S, -0.26 * S, (1.25 + n) * S, -0.22 * S, (1.62 + n) * S, 0, (1.25 + n) * S, 0.22 * S, (0.65 + n) * S, 0.26 * S]);
  fillStroke(c, '#4a495c');
  for (const m of [1, -1]) {
    line(c, (0.85 + n) * S, 0.18 * m * S, (0.5 + n) * S, 0.46 * m * S, 5, '#e8d8b8');
    circle(c, (1.15 + n) * S, 0.12 * m * S, 0.06 * S);
    c.fillStyle = '#ffe04a';
    c.fill();
  }
}

function harpy(c, a) {
  const S = 25;
  const flap = 0.8 + Math.sin(a.t * 9) * 0.25;
  for (const m of [1, -1]) {
    c.beginPath();
    c.moveTo(0.25 * S, 0.2 * m * S);
    c.quadraticCurveTo(0.6 * S, 1.1 * m * flap * S, -0.1 * S, 1.7 * m * flap * S);
    c.quadraticCurveTo(-0.5 * S, 1.0 * m * flap * S, -0.45 * S, 0.25 * m * S);
    c.closePath();
    fillStroke(c, '#7f6aa0');
  }
  poly(c, [-0.4 * S, -0.2 * S, -1.1 * S, -0.35 * S, -0.95 * S, 0, -1.1 * S, 0.35 * S, -0.4 * S, 0.2 * S]);
  fillStroke(c, '#5f4a80');
  ellipse(c, 0, 0, 0.5 * S, 0.34 * S);
  fillStroke(c, '#c9a48a');
  circle(c, 0.42 * S, 0, 0.3 * S);
  fillStroke(c, '#b05a7a');
  poly(c, [0.66 * S, -0.1 * S, 0.98 * S, 0, 0.66 * S, 0.1 * S]);
  fillStroke(c, '#e8b84a');
}

function bear(c, a) {
  const S = 34;
  const st = a.walk === null ? 0 : Math.sin(a.walk) * 0.25;
  for (const [x, m, p] of [[0.5, 1, 1], [0.5, -1, -1], [-0.55, 1, -1], [-0.55, -1, 1]]) {
    const hit = x > 0 && m === 1 ? (a.windup ?? 0) * -0.3 + (a.swing !== null ? (1 - a.swing) * 0.7 : 0) : 0;
    ellipse(c, (x + st * p + hit) * S, 0.66 * m * S, 0.34 * S, 0.24 * S);
    fillStroke(c, '#4a3224');
  }
  ellipse(c, -0.05 * S, 0, 0.95 * S, 0.74 * S);
  fillStroke(c, '#6b4a34');
  ellipse(c, -0.15 * S, -0.1 * S, 0.55 * S, 0.36 * S);
  c.fillStyle = '#82604a';
  c.fill();
  for (const m of [1, -1]) {
    circle(c, 0.72 * S, 0.34 * m * S, 0.16 * S);
    fillStroke(c, '#4a3224');
  }
  circle(c, 0.88 * S, 0, 0.4 * S);
  fillStroke(c, '#745038');
  ellipse(c, 1.16 * S, 0, 0.2 * S, 0.16 * S);
  fillStroke(c, '#b08a68');
}

function behemoth(c, a) {
  const S = 66;
  const st = a.walk === null ? 0 : Math.sin(a.walk * 0.7) * 0.18;
  const slam = (a.windup ?? 0) * -0.3 + (a.swing !== null ? (1 - a.swing) * 0.5 : 0);
  const spike = (x, y, r) => {
    poly(c, [x * S, (y - r * 0.5) * S, (x + r * 0.35) * S, (y + r * 0.45) * S, (x - r * 1.1) * S, (y + r * 0.1) * S]);
    fillStroke(c, '#9a8e84');
  };
  glow(c, 0, 0, 2.3 * S, '#ff7a20', 0.28 + Math.sin(a.t * 2) * 0.06);
  c.beginPath(); // tail
  c.moveTo(-0.6 * S, 0.3 * S);
  c.lineTo(-1.5 * S, 0);
  c.lineTo(-0.6 * S, -0.3 * S);
  c.closePath();
  fillStroke(c, '#6a4830');
  for (const m of [1, -1]) {
    ellipse(c, (-0.35 + st * m) * S, 0.5 * m * S, 0.42 * S, 0.28 * S);
    fillStroke(c, '#5e402b');
    const x = 0.62 + slam * (m === 1 ? 1 : 0.6);
    line(c, 0, 0.9 * m * S, x * S, 1.0 * m * S, 0.44 * S, '#7d5539');
    ellipse(c, x * S, 0.98 * m * S, 0.34 * S, 0.3 * S);
    fillStroke(c, '#8c6244');
    for (const q of [-0.17, 0, 0.17]) line(c, (x + 0.1) * S, (0.98 * m + q) * S, (x + 0.3) * S, (0.98 * m + q) * S, 4, 'rgba(40,24,18,0.55)');
  }
  ellipse(c, -0.1 * S, 0, 0.72 * S, 0.88 * S);
  fillStroke(c, '#7d5539', 'rgba(10,6,6,0.8)', 3);
  for (const m of [1, -1]) {
    circle(c, -0.02 * S, 0.88 * m * S, 0.33 * S);
    fillStroke(c, '#4c4349');
    spike(0, 0.78 * m, 0.24);
    spike(-0.04, 1.06 * m, 0.22);
  }
  ellipse(c, -0.28 * S, 0, 0.44 * S, 0.5 * S);
  fillStroke(c, '#4c4349');
  for (const [x, y, r] of [[-0.02, 0, 0.32], [-0.3, 0, 0.36], [-0.6, 0, 0.3], [-0.14, 0.3, 0.24], [-0.14, -0.3, 0.24], [-0.46, 0.28, 0.24], [-0.46, -0.28, 0.24], [-0.95, 0, 0.2]]) spike(x, y, r);
  circle(c, 0.66 * S, 0, 0.38 * S);
  fillStroke(c, '#8c6244', 'rgba(10,6,6,0.8)', 3);
  for (const m of [1, -1]) {
    c.beginPath();
    c.moveTo(0.52 * S, 0.3 * m * S);
    c.quadraticCurveTo(0.62 * S, 0.9 * m * S, 1.32 * S, 0.66 * m * S);
    c.quadraticCurveTo(0.92 * S, 0.56 * m * S, 0.8 * S, 0.22 * m * S);
    c.closePath();
    fillStroke(c, '#efe4c8');
    line(c, 0.94 * S, 0.2 * m * S, 1.1 * S, 0.24 * m * S, 6, '#f2e8cc');
    glow(c, 0.86 * S, 0.15 * m * S, 0.2 * S, '#ffa02e', 1);
  }
}

const MONSTERS = {
  imp: (c, a) => humanoid(c, { body: '#5a7a3a', trim: '#8a6a3a', skin: '#8fb04a', hair: '#4a6a2a', weapon: 'club', size: 0.55, eyes: '#ffe04a' }, a),
  imp_chief: (c, a) => humanoid(c, { body: '#7a4a2a', trim: '#d0a040', skin: '#8fb04a', hair: '#c04a2a', weapon: 'sword', size: 0.7, eyes: '#ffe04a', horns: true }, a),
  harpy,
  wolf: (c, a) => wolf(c, false, a),
  wolf_alpha: (c, a) => wolf(c, true, a),
  ogre: (c, a) => humanoid(c, { body: '#6a5a4a', trim: '#8a6a4a', skin: '#a08a6a', hair: '#3a2a20', weapon: 'club', size: 1.0, belly: true }, a),
  ogre_mage: (c, a) => humanoid(c, { body: '#3f5a8a', trim: '#c0b080', skin: '#7a94b8', hood: '#2f4468', weapon: 'staff', orb: '#7ad0ff', size: 0.92, belly: true }, a),
  bear,
  golem,
  dragon,
  behemoth,
};

// --- buildings -------------------------------------------------------------------------------------------------------

const buildingCache = new Map();
const BPX = 1.6; // sprite pixels per world unit

function buildingSprite(kind, type, team) {
  const key = `${kind}:${type}:${team}`;
  let s = buildingCache.get(key);
  if (s) return s;
  const half = kind === K.ANCIENT ? 215 : kind === K.FOUNTAIN ? 150 : 135;
  const cv = makeCanvas(half * 2 * BPX);
  const c = cv.getContext('2d');
  c.scale(BPX, BPX);
  c.translate(half, half);
  const dawn = team === 0;
  const stone = dawn ? '#a39a84' : '#6a5a60';
  const roof = dawn ? '#b8853a' : '#7a2a30';
  const col = TEAM_COLOR[team];
  const ring = (n, r, rr, fill, rot = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rot;
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r);
      c.rotate(a);
      c.beginPath();
      c.roundRect(-rr, -rr * 0.8, rr * 2, rr * 1.6, 3);
      fillStroke(c, fill);
      c.restore();
    }
  };
  const shadow = (r) => {
    c.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(c, 16, 22, r, r);
    c.fill();
  };
  if (kind === K.TOWER) {
    const tier = Number(type.slice(-1));
    shadow(96);
    circle(c, 0, 0, 92);
    fillStroke(c, shade(stone, -0.35), undefined, 3);
    ring(12, 86, 11, shade(stone, -0.15));
    circle(c, 0, 0, 74);
    fillStroke(c, stone, undefined, 3);
    ring(8 + tier * 2, 70, 9, shade(stone, 0.15), 0.2);
    circle(c, 0, 0, 56);
    fillStroke(c, shade(stone, -0.22), undefined, 2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      line(c, Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a) * 56, Math.sin(a) * 56, 9, shade(roof, 0.05));
    }
    circle(c, 0, 0, 30);
    fillStroke(c, shade(roof, -0.3), undefined, 2.5);
    if (tier >= 3) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        poly(c, [Math.cos(a - 0.09) * 92, Math.sin(a - 0.09) * 92, Math.cos(a) * 118, Math.sin(a) * 118, Math.cos(a + 0.09) * 92, Math.sin(a + 0.09) * 92]);
        fillStroke(c, col);
      }
    }
  } else if (kind === K.BARRACKS) {
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.roundRect(-78, -58, 200, 150, 10);
    c.fill();
    c.beginPath();
    c.roundRect(-98, -80, 196, 160, 8);
    fillStroke(c, shade(stone, -0.25), undefined, 3);
    for (const [x, y] of [[-92, -74], [92, -74], [-92, 74], [92, 74]]) {
      circle(c, x, y, 20);
      fillStroke(c, stone, undefined, 2.5);
      circle(c, x, y, 10);
      fillStroke(c, roof);
    }
    poly(c, [-80, -62, 80, -62, 56, 0, -56, 0]);
    fillStroke(c, shade(roof, 0.16), undefined, 2.5);
    poly(c, [-80, 62, 80, 62, 56, 0, -56, 0]);
    fillStroke(c, shade(roof, -0.18), undefined, 2.5);
    for (let i = -2; i <= 2; i++) {
      line(c, i * 22, -4, i * 29, -58, 2, 'rgba(0,0,0,0.25)');
      line(c, i * 22, 4, i * 29, 58, 2, 'rgba(0,0,0,0.25)');
    }
    circle(c, 0, 0, 34);
    fillStroke(c, '#2a2420', col, 4);
    drawIcon(c, type === 'melee' ? 'crossed-swords' : 'archery-target', 0, 0, 44, col);
  } else if (kind === K.ANCIENT) {
    shadow(178);
    circle(c, 0, 0, 172);
    fillStroke(c, shade(stone, -0.4), undefined, 4);
    ring(20, 162, 15, shade(stone, -0.12));
    circle(c, 0, 0, 138);
    fillStroke(c, shade(stone, -0.05), undefined, 4);
    c.strokeStyle = alpha(col, 0.55);
    c.lineWidth = 5;
    circle(c, 0, 0, 116);
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      line(c, Math.cos(a) * 116, Math.sin(a) * 116, Math.cos(a + 2.094) * 116, Math.sin(a + 2.094) * 116, 3, alpha(col, 0.4));
      circle(c, Math.cos(a) * 116, Math.sin(a) * 116, 15);
      fillStroke(c, shade(stone, 0.2), undefined, 2.5);
    }
  } else {
    shadow(118);
    circle(c, 0, 0, 112);
    fillStroke(c, shade(stone, -0.2), undefined, 4);
    ring(16, 104, 13, shade(stone, 0.1));
    circle(c, 0, 0, 84);
    fillStroke(c, dawn ? '#3f9fc0' : '#a03a40', undefined, 3);
  }
  s = { cv, half };
  buildingCache.set(key, s);
  return s;
}

function crystal(c, r, col, spin) {
  glow(c, 0, 0, r * 2.6, col, 0.75);
  c.save();
  c.rotate(spin);
  poly(c, [0, -r, r * 0.62, 0, 0, r, -r * 0.62, 0]);
  fillStroke(c, col, 'rgba(255,255,255,0.65)', 2);
  poly(c, [0, -r, r * 0.62, 0, 0, 0]);
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.fill();
  poly(c, [0, r, -r * 0.62, 0, 0, 0]);
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fill();
  c.restore();
}

export function drawBuilding(c, kind, type, team, t, hpFrac, firing) {
  const s = buildingSprite(kind, type, team);
  c.drawImage(s.cv, -s.half, -s.half, s.half * 2, s.half * 2);
  const col = TEAM_COLOR[team];
  if (kind === K.TOWER) crystal(c, 24 + firing * 9 + Math.sin(t * 2.5) * 1.5, col, t * 0.6);
  else if (kind === K.ANCIENT) {
    c.save();
    c.rotate(t * 0.12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      c.save();
      c.translate(Math.cos(a) * 58, Math.sin(a) * 58);
      c.rotate(a + Math.PI / 2);
      crystal(c, 26, shade(col, -0.12), 0);
      c.restore();
    }
    c.restore();
    crystal(c, 56 + Math.sin(t * 1.6) * 3, col, -t * 0.2);
  } else if (kind === K.FOUNTAIN) {
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      c.strokeStyle = `rgba(255,255,255,${0.45 * (1 - k)})`;
      c.lineWidth = 3;
      circle(c, 0, 0, 12 + k * 70);
      c.stroke();
    }
    glow(c, 0, 0, 150, team === 0 ? '#7fe0ff' : '#ff7a70', 0.5 + Math.sin(t * 2) * 0.1);
  }
  if (hpFrac < 0.55) {
    // burning when badly damaged
    const n = hpFrac < 0.28 ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 24 + ((i * 37) % 40);
      const f = 0.7 + Math.sin(t * 9 + i * 2) * 0.25;
      glow(c, Math.cos(a) * r, Math.sin(a) * r - 6, 34 * f, '#ff7a20', 0.9);
      glow(c, Math.cos(a) * r, Math.sin(a) * r - 12, 16 * f, '#ffe080', 0.9);
      const k = (t * 0.5 + i * 0.27) % 1;
      c.fillStyle = `rgba(40,36,34,${0.4 * (1 - k)})`;
      circle(c, Math.cos(a) * r + k * 22, Math.sin(a) * r - k * 70, 10 + k * 26);
      c.fill();
    }
  }
}

// --- public entry ----------------------------------------------------------------------------------------------------------

/** Draw a mobile unit at the origin, facing +x. */
export function drawUnit(c, kind, type, team, level, a) {
  switch (kind) {
    case K.HERO: humanoid(c, heroOf(type).look, a); break;
    case K.CREEP:
      if (type === 'siege') siege(c, team, a);
      else {
        const L = CREEP_LOOK[team][type];
        if (level > 1) {
          glow(c, 0, 0, 62, TEAM_COLOR[team], 0.35);
          humanoid(c, { ...L, size: L.size * (level > 2 ? 1.3 : 1.14) }, a);
        } else humanoid(c, L, a);
      }
      break;
    case K.NEUTRAL:
    case K.BOSS: MONSTERS[type]?.(c, a); break;
    case K.WARD:
      if (type === 'mine') {
        drawMine(c, a, level);
        break;
      }
      if (type === 'death_ward') {
        drawDeathWard(c, a, TEAM_COLOR[team]);
        break;
      }
      circle(c, 0, 0, 15);
      fillStroke(c, '#5a4a30');
      glow(c, 0, 0, 34, type === 'sentry' ? '#4ab8ff' : '#ffe27a', 0.6 + Math.sin(a.t * 3) * 0.2);
      drawIcon(c, 'eyeball', 0, 0, 24, type === 'sentry' ? '#a0dcff' : '#ffe9a0');
      break;
    case K.SUMMON:
      glow(c, 0, 0, 60, '#50ff90', 0.5 + Math.sin(a.t * 4) * 0.15);
      circle(c, 0, 0, 19);
      fillStroke(c, '#6b4526');
      for (let i = 0; i < 4; i++) {
        const q = (i / 4) * TAU + a.t;
        poly(c, [Math.cos(q) * 10, Math.sin(q) * 10, Math.cos(q + 0.25) * 30, Math.sin(q + 0.25) * 30, Math.cos(q + 0.55) * 10, Math.sin(q + 0.55) * 10]);
        fillStroke(c, '#5fd07a');
      }
      circle(c, 0, 0, 8);
      fillStroke(c, '#d8ffd0');
      break;
    case K.COURIER: {
      const flap = 0.7 + Math.sin(a.t * 14) * 0.3;
      for (const m of [1, -1]) {
        c.beginPath();
        c.moveTo(10, 5 * m);
        c.quadraticCurveTo(14, 34 * m * flap, -12, 40 * m * flap);
        c.quadraticCurveTo(-14, 16 * m, -8, 5 * m);
        c.closePath();
        fillStroke(c, team === 0 ? '#e8dcc0' : '#8a5a6a');
      }
      ellipse(c, 0, 0, 17, 10);
      fillStroke(c, '#b89a70');
      circle(c, 14, 0, 9);
      fillStroke(c, '#d8c09a');
      poly(c, [20, -3, 28, 0, 20, 3]);
      fillStroke(c, '#e8a03a');
      c.beginPath();
      c.roundRect(-14, -9, 15, 18, 3);
      fillStroke(c, '#7a4a2a');
      break;
    }
    default:
  }
}

export function drawToad(c, a) {
  const hop = a.walk === null ? 0 : Math.abs(Math.sin(a.walk));
  for (const m of [1, -1]) {
    ellipse(c, -9 - hop * 7, 15 * m, 13, 6, 0.5 * m);
    fillStroke(c, '#4f8a35');
    ellipse(c, 10 + hop * 5, 12 * m, 8, 5, -0.4 * m);
    fillStroke(c, '#4f8a35');
  }
  ellipse(c, 0, 0, 19, 15);
  fillStroke(c, '#6fb04a');
  for (const [x, y] of [[-6, -5], [-2, 6], [-10, 3]]) {
    circle(c, x, y, 2.6);
    c.fillStyle = '#4a7a30';
    c.fill();
  }
  for (const m of [1, -1]) {
    circle(c, 13, 8 * m, 5);
    fillStroke(c, '#e8e070');
    circle(c, 15, 8 * m, 2);
    c.fillStyle = '#111';
    c.fill();
  }
}

export function drawRune(c, type, t) {
  const r = RUNES[type];
  const bob = Math.sin(t * 2.4) * 4;
  glow(c, 0, 0, 85, r.color, 0.75 + Math.sin(t * 4) * 0.2);
  c.save();
  c.translate(0, bob);
  c.rotate(Math.sin(t * 0.8) * 0.15);
  poly(c, [0, -30, 24, -12, 24, 14, 0, 32, -24, 14, -24, -12]);
  fillStroke(c, shade(r.color, -0.35), 'rgba(255,255,255,0.7)', 2.5);
  drawIcon(c, r.icon, 0, 0, 34, '#ffffff');
  c.restore();
}

const portraits = new Map();
const photos = new Map(); // hero -> canvas, taken by the 3D view

/** Show these pictures instead of painting portraits: Map of art (looks.js) to canvas. */
export function usePortraits(pictures) {
  portraits.clear();
  for (const [id, cv] of pictures) photos.set(id, cv);
}

/** Portrait used in the HUD, lobby and on the minimap. */
export function heroPortrait(id, size = 96) {
  const art = artOf(id);
  const key = `${art}:${size}`;
  let p = portraits.get(key);
  if (!p && photos.has(art)) {
    const cv = makeCanvas(size);
    const c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(photos.get(art), 0, 0, size, size);
    p = cv.toDataURL('image/webp', 0.92);
    portraits.set(key, p);
  }
  if (!p) {
    const L = heroOf(id).look;
    const cv = makeCanvas(size);
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(size * 0.4, size * 0.3, size * 0.05, size * 0.5, size * 0.5, size * 0.75);
    const attr = { str: '#8a3a2c', agi: '#2f6a44', int: '#2f4f86' }[HEROES[id].attr];
    g.addColorStop(0, shade(attr, 0.35));
    g.addColorStop(1, shade(attr, -0.55));
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    if (L.weapon === 'gunner') gunnerPortrait(c, size, L);
    else {
      c.translate(size * 0.47, size * 0.54);
      c.rotate(-Math.PI / 4);
      const k = size / (108 * (L.size ?? 1));
      c.scale(k, k);
      humanoid(c, L, { walk: null, windup: null, swing: null, cast: null, t: 1 });
    }
    p = cv.toDataURL();
    portraits.set(key, p);
  }
  return p;
}
