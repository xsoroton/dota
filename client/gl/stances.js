// How every kind of fighter stands, runs, strikes and casts. Only tables; figure.js turns them into movement.
//
// A pose is { bone: [x, y, z] } in degrees, for a figure whose arms hang down: x = swing forward (-) or back (+),
// z = away from the body on the left side (on the right side that is negative), y = turn around the own axis.
// A weapon points forward at 0 when the arm hangs; x, added up from the hips to the weapon, lowers its point.

/** The same pose with left and right swapped. */
const flip = (pose) => Object.fromEntries(Object.entries(pose).map(([b, [x, y = 0, z = 0]]) => [b.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')), [x, -y, -z]]));
const mirrored = (blow) => blow.map(flip);

// the SVD: these angles put the butt into the shoulder and the eyepiece in front of the right eye (solved, not guessed)
const READY = { armR: [7, 40, -5], foreR: [-83, 3, 0], handR: [19, 12, 8], weaponR: [25, 11, -18], chest: [-6, -17, 0] };
const AIM = { hips: [0, -24, 0], spine: [10, -3, 0], chest: [14, -30, 0], head: [10, 10, 8], armR: [-86, 60, 0], foreR: [-85, 45, 0], handR: [-1, -25, 9], weaponR: [110, 0, 34] };
const RECOIL = { hips: [0, 0, 0], spine: [-9, -19, 0], chest: [-10, -38, 0], head: [15, 27, 15], armR: [-63, 60, 0], foreR: [-86, 50, 0], handR: [10, -28, 24], weaponR: [101, 3, 28] };
const SKY = { armR: [9, 33, -7], foreR: [-97, 2, 0], handR: [16, 8, 0], weaponR: [28, -10, -29], chest: [-10, -30, 0], head: [-30, 0, 0] };
/** Left foot forward. */
const BRACE = { legL: [-22, 0, 8], shinL: [20, 0, 0], legR: [16, 0, -10], shinR: [12, 0, 0] };
// Anka turns her shoulders side-on to fire the Maxim from the hip. The left hand follows its front grip.
const HIP_FIRE = {
  armR: [16, -2, -17], foreR: [-96, -9, 1], handR: [14, 4, 17], weaponR: [56, 43, -33],
  hips: [0, -12, 0], spine: [3, -20, 0], chest: [0, -30, 0], head: [-3, 58, 0],
  legL: [-26, 0, 14], shinL: [28, 0, 0], legR: [8, 0, -16], shinR: [16, 0, 0],
};
const KICK = {
  armR: [30, -12, -20], foreR: [-112, -16, -2], handR: [11, 0, 24], weaponR: [54, 46, -31],
  spine: [-6, -23, 0], chest: [-6, -30, 3], head: [8, 62, 0], belt1: [-16, 0, 0], belt2: [-12, 0, 0],
};
/** On the right knee. */
const KNEEL = { legL: [-86, 0, 10], shinL: [92, 0, 0], footL: [-6, 0, 0], legR: [4, 0, -8], shinR: [100, 0, 0], footR: [34, 0, 0] };

/**
 * idle, run: while standing and running (run comes on top of idle).
 * blows: [end of the backswing, the blow lands, follow-through], used in turn. Without a third pose it is worked out.
 * grip: the left hand holds the weapon too, at the point `grip` of the model: 'always', or only for the 'blow'.
 * trail: which hands leave a trail in the air, blow by blow. snap: guns fire at once and kick back.
 * 'hold': keep aiming after the shot. fidget: what somebody does who has nothing to do, see figure.js. wide: how far apart the feet are.
 * swing: how much the arms swing while running. lean: how far the runner leans forward. step: length of the step into a blow.
 */
export const STANCES = {
  // --- the heroes, one by one ------------------------------------------------------------------------------------

  /** Axe: a drunk with an axe in each hand. Right, left, then both at once; when there is nothing to do, he has a drink. */
  drunk: {
    trail: ['R', 'L', 'LR'], wide: 12, step: 1.25, drunk: 1, fidget: 'drinker',
    idle: { armR: [-14, 0, -38], foreR: [-84, 0, 0], weaponR: [6, 24, 0], armL: [-4, 0, 48], foreL: [-42, 0, 0], weaponL: [22, -34, 0], chest: [6, -6, 0], head: [2, 6, 0] },
    run: { armR: [4, 0, -38], foreR: [-46, 0, 0], weaponR: [52, 26, 0], armL: [4, 0, 38], foreL: [-46, 0, 0], weaponL: [52, -26, 0] }, swing: 0.9, lean: 14,
    blows: (() => {
      const chop = [
        { armR: [-158, 8, -38], foreR: [-62, 0, 0], weaponR: [-22, 0, 0], armL: [-46, 0, 46], foreL: [-60, 0, 0], weaponL: [40, -20, 0], chest: [-14, -40, -8], spine: [-10, -16, -4], hips: [0, -12, 0] },
        { armR: [-72, 0, 14], foreR: [-8, 0, 0], weaponR: [56, 0, 0], armL: [24, 0, 40], foreL: [-50, 0, 0], weaponL: [60, -10, 0], chest: [24, 4, 5], spine: [18, 3, 2], hips: [8, 6, 0] },
        { armR: [-30, 0, 34], foreR: [-8, 0, 0], weaponR: [46, -10, 0], armL: [38, 0, 46], foreL: [-54, 0, 0], weaponL: [70, 0, 0], chest: [34, 38, 8], spine: [24, 16, 3], hips: [10, 12, 0] },
      ];
      const hack = [
        { armR: [-66, 0, -84], foreR: [-56, 0, 0], weaponR: [44, -62, 0], armL: [-40, 0, 30], foreL: [-60, 0, 0], chest: [4, -54, 0], spine: [4, -24, 0], hips: [0, -14, 0] },
        { armR: [-84, 0, 8], foreR: [-8, 0, 0], weaponR: [78, -12, 0], armL: [20, 0, 40], foreL: [-50, 0, 0], chest: [12, -6, 0], spine: [8, -1, 0], hips: [2, 1, 0] },
        { armR: [-78, 0, 62], foreR: [-12, 0, 0], weaponR: [74, 26, 0], armL: [34, 0, 48], foreL: [-40, 0, 0], chest: [8, 52, 0], spine: [6, 22, 0], hips: [0, 12, 0] },
      ];
      return [chop, mirrored(hack), [
        { armR: [-156, 0, -54], foreR: [-70, 0, 0], weaponR: [-14, 0, 0], armL: [-156, 0, 54], foreL: [-70, 0, 0], weaponL: [-14, 0, 0], chest: [-20, 0, 0], spine: [-16, 0, 0], hips: [-4, 0, 0], head: [-10, 0, 0] },
        { armR: [-74, 0, 14], foreR: [-6, 0, 0], weaponR: [60, 0, 0], armL: [-74, 0, -14], foreL: [-6, 0, 0], weaponL: [60, 0, 0], chest: [28, 0, 0], spine: [22, 0, 0], hips: [10, 0, 0], head: [-18, 0, 0] },
        { armR: [-22, 0, -30], foreR: [-10, 0, 0], weaponR: [60, 0, 0], armL: [-22, 0, 30], foreL: [-10, 0, 0], weaponL: [60, 0, 0], chest: [38, 0, 0], spine: [28, 0, 0], hips: [12, 0, 0], head: [-10, 0, 0] },
      ]];
    })(),
  },

  /** Sven: the great sword rests on his shoulder until it is needed. */
  greatsword: {
    grip: 'blow', trail: ['R'], wide: 10, step: 1.2,
    idle: { armR: [-34, 0, -20], foreR: [-112, 0, 0], weaponR: [-12, 10, 0], armL: [4, 0, 22], foreL: [-34, 0, 0], chest: [-2, -10, 0], head: [2, 10, 0] },
    run: { armR: [-30, 0, -20], foreR: [-112, 0, 0], weaponR: [-14, 10, 0], foreL: [-62, 0, 0] }, swing: 0.75, onlyLeft: 1, lean: 11,
    blows: [
      [
        { armR: [-66, 0, -84], foreR: [-44, 0, 0], weaponR: [58, -48, 0], chest: [2, -58, 0], spine: [4, -24, 0], hips: [0, -16, 0] },
        { armR: [-84, 0, -2], foreR: [-8, 0, 0], weaponR: [82, -10, 0], chest: [12, 12, 0], spine: [10, 6, 0], hips: [4, 6, 0] },
        { armR: [-78, 0, 54], foreR: [-16, 0, 0], weaponR: [72, 24, 0], chest: [12, 54, 0], spine: [10, 24, 0], hips: [4, 14, 0] },
      ],
      [
        { armR: [-160, 0, -16], foreR: [-50, 0, 0], weaponR: [-26, 0, 0], chest: [-14, -18, 0], spine: [-12, -8, 0], hips: [-2, -6, 0] },
        { armR: [-76, 0, 10], foreR: [-8, 0, 0], weaponR: [54, 0, 0], chest: [24, -4, 0], spine: [18, 0, 0], hips: [8, 3, 0] },
        { armR: [-44, 0, 18], foreR: [-8, 0, 0], weaponR: [40, 0, 0], chest: [34, 20, 0], spine: [26, 10, 0], hips: [12, 8, 0] },
      ],
    ],
  },

  /** Earthshaker: leans on his totem like on a staff; when he strikes, the whole of him comes down with it. */
  totem: {
    grip: 'blow', trail: ['R'], wide: 13, step: 1.1,
    idle: { armR: [-46, 0, -32], foreR: [-40, 0, 0], weaponR: [-6, 0, 0], armL: [-4, 0, 20], foreL: [-30, 0, 0], chest: [8, -8, 0], head: [-6, 8, 0] },
    run: { armR: [-24, 0, -24], foreR: [-106, 0, 0], weaponR: [-14, 8, 0], foreL: [-56, 0, 0] }, swing: 0.7, onlyLeft: 1, lean: 14,
    blows: [
      [
        { armR: [-164, 0, -14], foreR: [-46, 0, 0], weaponR: [-20, 0, 0], chest: [-18, -14, 0], spine: [-14, -8, 0], hips: [-4, -4, 0] },
        { armR: [-70, 0, 8], foreR: [-6, 0, 0], weaponR: [46, 0, 0], chest: [24, -4, 0], spine: [18, -1, 0], hips: [8, 3, 0] },
        { armR: [-52, 0, 12], foreR: [-6, 0, 0], weaponR: [36, 0, 0], chest: [31, 6, 0], spine: [23, 4, 0], hips: [10, 5, 0] },
      ],
      [
        { armR: [-60, 0, -86], foreR: [-46, 0, 0], weaponR: [56, -44, 0], chest: [8, -56, 0], spine: [6, -22, 0], hips: [0, -14, 0] },
        { armR: [-80, 0, 0], foreR: [-8, 0, 0], weaponR: [80, -8, 0], chest: [18, 6, 0], spine: [14, 4, 0], hips: [6, 4, 0] },
        { armR: [-72, 0, 52], foreR: [-14, 0, 0], weaponR: [70, 22, 0], chest: [18, 52, 0], spine: [14, 22, 0], hips: [6, 14, 0] },
      ],
    ],
  },

  /** Omniknight: both hands on the hammer, its head at his feet, as if in church. */
  warhammer: {
    grip: 'always', trail: ['R'], wide: 8, step: 1,
    idle: { armR: [-30, 0, 16], foreR: [-34, 0, 0], weaponR: [146, 0, 0], chest: [2, 0, 0], head: [4, 0, 0] },
    run: { armR: [4, 0, -26], foreR: [-54, 0, 0], weaponR: [40, 50, 0] }, lean: 10,
    blows: [
      [
        { armR: [-158, 6, -26], foreR: [-54, 0, 0], weaponR: [-14, 0, 0], chest: [-12, -28, -5], spine: [-10, -12, 0], hips: [0, -10, 0] },
        { armR: [-72, 0, 14], foreR: [-8, 0, 0], weaponR: [54, 0, 0], chest: [22, -4, 3], spine: [16, 2, 0], hips: [8, 5, 0] },
        { armR: [-40, 0, 28], foreR: [-8, 0, 0], weaponR: [44, 0, 0], chest: [32, 26, 4], spine: [24, 12, 0], hips: [10, 10, 0] },
      ],
      [
        { armR: [-52, 0, 56], foreR: [-62, 0, 0], weaponR: [42, 54, 0], chest: [6, 46, 0], spine: [6, 20, 0], hips: [0, 12, 0] },
        { armR: [-84, 0, -8], foreR: [-8, 0, 0], weaponR: [78, 10, 0], chest: [10, 9, 0], spine: [8, 2, 0], hips: [4, -1, 0] },
        { armR: [-96, 0, -56], foreR: [-14, 0, 0], weaponR: [66, -22, 0], chest: [0, -46, 0], spine: [2, -20, 0], hips: [0, -12, 0] },
      ],
    ],
  },

  /** Pudge: belly first, the cleaver hanging, the other hand already reaching out. */
  cleaver: {
    trail: ['R'], wide: 11, step: 0.9,
    idle: { armR: [6, 0, -28], foreR: [-32, 0, 0], weaponR: [52, 0, 0], armL: [-30, 0, 34], foreL: [-56, 0, 0], handL: [-10, 0, 0], chest: [6, -8, 0], head: [-4, 8, 0] },
    run: { armR: [-6, 0, -30], foreR: [-58, 0, 0], weaponR: [26, 0, 0], armL: [-34, 0, 36], foreL: [-60, 0, 0] }, swing: 0.55, waddle: 1, lean: 5,
    blows: [
      [
        { armR: [-166, 0, -30], foreR: [-56, 0, 0], weaponR: [-6, 0, 0], armL: [-62, 0, 24], foreL: [-40, 0, 0], chest: [-12, -34, -6], spine: [-10, -14, 0], hips: [0, -8, 0] },
        { armR: [-78, 0, 12], foreR: [-6, 0, 0], weaponR: [60, 0, 0], armL: [26, 0, 34], foreL: [-48, 0, 0], chest: [22, 2, 3], spine: [16, 4, 0], hips: [6, 5, 0] },
        { armR: [-30, 0, 36], foreR: [-10, 0, 0], weaponR: [50, 0, 0], armL: [36, 0, 38], foreL: [-54, 0, 0], chest: [32, 36, 6], spine: [22, 16, 0], hips: [8, 10, 0] },
      ],
      [
        { armR: [-58, 0, -92], foreR: [-52, 0, 0], weaponR: [50, -40, 0], armL: [-60, 0, 10], foreL: [-46, 0, 0], chest: [2, -52, 0], spine: [4, -20, 0], hips: [0, -10, 0] },
        { armR: [-82, 0, 6], foreR: [-8, 0, 0], weaponR: [82, -8, 0], armL: [22, 0, 38], foreL: [-54, 0, 0], chest: [12, 3, 0], spine: [10, 5, 0], hips: [4, 6, 0] },
        { armR: [-70, 0, 62], foreR: [-26, 0, 0], weaponR: [70, 20, 0], armL: [34, 0, 40], foreL: [-58, 0, 0], chest: [12, 56, 0], spine: [10, 24, 0], hips: [4, 12, 0] },
      ],
    ],
  },

  /** Juggernaut: the blade low and behind him, so nobody can tell how long it is. */
  katana: {
    grip: 'always', trail: ['R'], wide: 12, step: 1.35,
    idle: { armR: [-16, 0, -16], foreR: [-34, 0, 0], weaponR: [62, 22, 0], chest: [4, -20, 0], head: [0, 18, 0] },
    run: { armR: [24, 0, -26], foreR: [-30, 0, 0], weaponR: [128, 16, 0], armL: [20, 0, 24], foreL: [-70, 0, 0] }, letGo: 1, lean: 14,
    blows: [
      [
        { armR: [-148, 0, -30], foreR: [-66, 0, 0], weaponR: [-24, 0, 0], chest: [-8, -36, -6], spine: [-6, -14, 0], hips: [0, -10, 0] },
        { armR: [-74, 0, 14], foreR: [-8, 0, 0], weaponR: [66, 0, 0], chest: [18, -2, 3], spine: [14, 3, 0], hips: [6, 5, 0] },
        { armR: [-40, 0, 44], foreR: [-10, 0, 0], weaponR: [66, 10, 0], chest: [26, 40, 6], spine: [18, 16, 0], hips: [8, 10, 0] },
      ],
      [
        { armR: [-58, 0, 58], foreR: [-64, 0, 0], weaponR: [58, 56, 0], chest: [4, 48, 0], spine: [6, 20, 0], hips: [0, 12, 0] },
        { armR: [-86, 0, -10], foreR: [-6, 0, 0], weaponR: [84, 10, 0], chest: [10, 8, 0], spine: [8, 2, 0], hips: [4, -1, 0] },
        { armR: [-84, 0, -72], foreR: [-8, 0, 0], weaponR: [80, -26, 0], chest: [6, -48, 0], spine: [6, -20, 0], hips: [2, -10, 0] },
      ],
    ],
  },

  /**
   * Sniper: a paratrooper with a long rifle. Carried across the chest; for a shot it goes into the shoulder, the eye to the scope, and it
   * stays there while the recoil dies down. When there is time, he looks around through the scope and sets his beret right.
   */
  rifle: {
    grip: 'always', snap: 'hold', wide: 9, fidget: 'marksman',
    idle: { ...READY },
    run: { armR: [6, 40, -5], foreR: [-87, 0, 0], handR: [9, 12, 5], weaponR: [30, 6, -17], chest: [-3, -14, 0] }, lean: 11,
    blows: [[{ ...AIM, ...BRACE }, { ...RECOIL, ...BRACE }]],
  },

  /** Phantom Assassin: one glaive leads, the other follows, then both. */
  dual: {
    trail: ['R', 'L', 'LR'], wide: 11, step: 1.3,
    idle: { armR: [-24, 0, -24], foreR: [-70, 0, 0], weaponR: [50, 40, 0], armL: [-10, 0, 26], foreL: [-62, 0, 0], weaponL: [56, -30, 0], chest: [10, -14, 0], spine: [8, 0, 0], head: [-12, 12, 0] },
    run: { armR: [40, 0, -30], foreR: [-26, 0, 0], weaponR: [120, 0, 0], armL: [40, 0, 30], foreL: [-26, 0, 0], weaponL: [120, 0, 0] }, swing: 0.25, lean: 16,
    blows: (() => {
      const cut = [
        { armR: [-104, 0, -66], foreR: [-72, 0, 0], weaponR: [10, -20, 0], armL: [-40, 0, 24], foreL: [-74, 0, 0], weaponL: [50, -20, 0], chest: [0, -48, -4], spine: [4, -18, 0], hips: [0, -12, 0] },
        { armR: [-82, 0, 10], foreR: [-4, 0, 0], weaponR: [74, 0, 0], armL: [30, 0, 34], foreL: [-54, 0, 0], weaponL: [60, 0, 0], chest: [16, -4, 2], spine: [14, 3, 0], hips: [6, 4, 0] },
        { armR: [-52, 0, 52], foreR: [-22, 0, 0], weaponR: [72, 14, 0], armL: [42, 0, 38], foreL: [-60, 0, 0], weaponL: [70, 0, 0], chest: [20, 42, 5], spine: [16, 18, 0], hips: [8, 12, 0] },
      ];
      return [cut, mirrored(cut), [
        { armR: [-150, 0, -52], foreR: [-72, 0, 0], weaponR: [-10, 0, 0], armL: [-150, 0, 52], foreL: [-72, 0, 0], weaponL: [-10, 0, 0], chest: [-16, 0, 0], spine: [-12, 0, 0], hips: [-4, 0, 0] },
        { armR: [-76, 0, 16], foreR: [-6, 0, 0], weaponR: [60, 0, 0], armL: [-76, 0, -16], foreL: [-6, 0, 0], weaponL: [60, 0, 0], chest: [26, 0, 0], spine: [20, 0, 0], hips: [10, 0, 0] },
        { armR: [-24, 0, -26], foreR: [-10, 0, 0], weaponR: [60, 0, 0], armL: [-24, 0, 26], foreL: [-10, 0, 0], weaponL: [60, 0, 0], chest: [34, 0, 0], spine: [26, 0, 0], hips: [12, 0, 0] },
      ]];
    })(),
  },

  /** The barrel hangs low between shots and comes up clear of her knees as she runs. */
  gunner: {
    grip: 'always', snap: 'hold', wide: 14, lean: 7,
    idle: { armR: [-1, 11, -18], foreR: [-60, -3, -1], handR: [12, 9, 19], weaponR: [48, 55, -39], chest: [0, -12, 0], head: [-3, 12, 0] },
    run: { armR: [1, 5, -20], foreR: [-73, -9, -2], handR: [13, 5, 23], weaponR: [50, 54, -34], chest: [-4, -21, 0], head: [0, 21, 0] },
    blows: [[HIP_FIRE, KICK]],
  },

  /** Crystal Maiden: everything about her is light, the staff too. */
  frost: {
    wide: 5, step: 0.7,
    idle: { armR: [-26, 0, -22], foreR: [-58, 0, 0], weaponR: [-4, 0, 0], armL: [-8, 0, 24], foreL: [-42, 0, 0], handL: [-20, 0, 0], chest: [-2, -6, 2], head: [0, 6, -4] },
    run: { armR: [-10, 0, -26], foreR: [-64, 0, 0], weaponR: [24, 10, 0], foreL: [-54, 0, 0] }, swing: 0.5,
    blows: [
      [
        { armR: [-58, 0, -70], foreR: [-80, 0, 0], weaponR: [20, -20, 0], armL: [-60, 0, 16], foreL: [-30, 0, 0], chest: [-8, -36, 0], spine: [-6, -12, 0], hips: [0, -8, 0] },
        { armR: [-98, 0, 8], foreR: [-6, 0, 0], weaponR: [52, 0, 0], armL: [26, 0, 40], foreL: [-26, 0, 0], chest: [12, 4, 0], spine: [10, 3, 0], hips: [2, 4, 0] },
        { armR: [-92, 0, 36], foreR: [-10, 0, 0], weaponR: [60, 10, 0], armL: [34, 0, 48], foreL: [-20, 0, 0], chest: [12, 42, 0], spine: [10, 18, 0], hips: [2, 10, 0] },
      ],
      [
        { armR: [-150, 0, -34], foreR: [-46, 0, 0], weaponR: [14, 0, 0], armL: [-20, 0, 40], foreL: [-60, 0, 0], chest: [-14, -14, 0], spine: [-10, -6, 0] },
        { armR: [-94, 0, 4], foreR: [-6, 0, 0], weaponR: [44, 0, 0], armL: [20, 0, 44], foreL: [-30, 0, 0], chest: [16, 5, 0], spine: [12, 2, 0] },
        { armR: [-70, 0, 12], foreR: [-10, 0, 0], weaponR: [44, 0, 0], armL: [30, 0, 50], foreL: [-26, 0, 0], chest: [22, 20, 0], spine: [16, 10, 0] },
      ],
    ],
  },

  /** Lina: a dance; the fire goes from one hand to the other. */
  fire: {
    wide: 7, step: 0.9,
    idle: { armR: [-30, 0, -34], foreR: [-74, 0, 0], handR: [-24, 0, 0], armL: [-8, 0, 34], foreL: [-46, 0, 0], handL: [-30, 0, 0], chest: [-4, -10, 3], spine: [0, 0, 3], head: [-2, 10, -5] },
    run: { armR: [32, 0, -38], foreR: [-30, 0, 0], armL: [32, 0, 38], foreL: [-30, 0, 0] }, swing: 0.3, lean: 12,
    blows: (() => {
      const cast = [
        { armR: [-34, 0, -78], foreR: [-96, 0, 0], handR: [-20, 0, 0], armL: [-74, 0, 20], foreL: [-20, 0, 0], chest: [-8, -46, 0], spine: [-6, -16, 0], hips: [0, -10, 0] },
        { armR: [-96, 0, 8], foreR: [-4, 0, 0], handR: [-36, 0, 0], armL: [20, 0, 50], foreL: [-34, 0, 0], chest: [12, 8, 0], spine: [10, 6, 0], hips: [4, 6, 0] },
        { armR: [-104, 0, 38], foreR: [-10, 0, 0], handR: [-20, 0, 0], armL: [30, 0, 58], foreL: [-26, 0, 0], chest: [10, 50, 0], spine: [8, 22, 0], hips: [4, 12, 0] },
      ];
      return [cast, mirrored(cast)];
    })(),
  },

  /** Lion: bent over his staff, the other hand is the one to look out for. */
  wand: {
    wide: 8, step: 0.9,
    idle: { armR: [-36, 0, -26], foreR: [-50, 0, 0], weaponR: [-6, 0, 0], armL: [-34, 0, 34], foreL: [-84, 0, 0], handL: [-20, 0, 0], chest: [14, -8, 0], spine: [8, 0, 0], head: [-16, 8, 0] },
    run: { armR: [-18, 0, -28], foreR: [-62, 0, 0], weaponR: [16, 10, 0], armL: [-30, 0, 36], foreL: [-86, 0, 0] }, swing: 0.35, lean: 14,
    blows: [
      [
        { armR: [20, 0, -44], foreR: [-108, 0, 0], weaponR: [74, 0, 0], armL: [-70, 0, 10], foreL: [-30, 0, 0], chest: [4, -40, 0], spine: [4, -14, 0], hips: [0, -8, 0] },
        { armR: [-90, 0, 4], foreR: [-6, 0, 0], weaponR: [74, 0, 0], armL: [20, 0, 38], foreL: [-60, 0, 0], chest: [20, 0, 0], spine: [16, 3, 0], hips: [6, 4, 0] },
        { armR: [-94, 0, 12], foreR: [-2, 0, 0], weaponR: [78, 0, 0], armL: [30, 0, 44], foreL: [-64, 0, 0], chest: [26, 8, 0], spine: [20, 6, 0], hips: [8, 6, 0] },
      ],
      [
        { armR: [-150, 0, -40], foreR: [-60, 0, 0], weaponR: [20, 0, 0], armL: [-30, 0, 40], foreL: [-90, 0, 0], chest: [-6, -26, 0], spine: [-6, -10, 0] },
        { armR: [-90, 0, 10], foreR: [-8, 0, 0], weaponR: [54, 0, 0], armL: [10, 0, 40], foreL: [-70, 0, 0], chest: [24, 0, 0], spine: [18, 2, 0], hips: [6, 4, 0] },
        { armR: [-54, 0, 26], foreR: [-10, 0, 0], weaponR: [52, 0, 0], armL: [20, 0, 44], foreL: [-70, 0, 0], chest: [32, 34, 0], spine: [24, 16, 0], hips: [8, 10, 0] },
      ],
    ],
  },

  /** Techies: the bomb in one hand, the detonator held up in the other. Overarm, then underarm. When there is time, he plays with both. */
  lob: {
    wide: 9, step: 0.9, fidget: 'sapper',
    idle: { armR: [6, 0, -40], foreR: [-84, 0, 0], armL: [-34, 0, 30], foreL: [-96, 0, 0], handL: [-10, 0, 0], chest: [-2, -6, 0], head: [-4, 6, 0] },
    run: { armR: [-8, 0, -46], foreR: [-88, 0, 0], armL: [-70, 0, 34], foreL: [-80, 0, 0] }, swing: 0.5, waddle: 1, lean: 12,
    blows: [
      [
        { armR: [-158, 0, -46], foreR: [-86, 0, 0], armL: [-84, 0, 14], foreL: [-10, 0, 0], chest: [-18, -38, -8], spine: [-12, -14, 0], hips: [0, -10, 0] },
        { armR: [-112, 0, 4], foreR: [-10, 0, 0], armL: [10, 0, 40], foreL: [-60, 0, 0], chest: [18, 22, 4], spine: [14, 10, 0], hips: [4, 8, 0] },
        { armR: [-34, 0, 34], foreR: [-16, 0, 0], armL: [34, 0, 46], foreL: [-60, 0, 0], chest: [34, 42, 6], spine: [24, 18, 0], hips: [8, 12, 0] },
      ],
      [
        { armR: [52, 0, -26], foreR: [-22, 0, 0], armL: [-70, 0, 20], foreL: [-30, 0, 0], chest: [20, -34, 0], spine: [16, -12, 0], hips: [6, -8, 0] },
        { armR: [-74, 0, 6], foreR: [-16, 0, 0], armL: [16, 0, 40], foreL: [-60, 0, 0], chest: [0, 16, 0], spine: [2, 8, 0], hips: [0, 6, 0] },
        { armR: [-138, 0, 16], foreR: [-20, 0, 0], armL: [28, 0, 44], foreL: [-56, 0, 0], chest: [-14, 28, 0], spine: [-10, 12, 0], hips: [0, 8, 0] },
      ],
    ],
  },

  /** Necrophos: the scythe stands beside him; when it moves, it mows. */
  reap: {
    grip: 'blow', trail: ['R'], wide: 6, step: 0.9,
    idle: { armR: [-40, 0, -30], foreR: [-46, 0, 0], weaponR: [-4, 0, 0], armL: [-20, 0, 18], foreL: [-86, 0, 0], handL: [-20, 0, 0], chest: [8, -6, 0], spine: [4, 0, 0], head: [6, 6, 0] },
    run: { armR: [-22, 0, -30], foreR: [-60, 0, 0], weaponR: [0, 0, 0], armL: [-8, 0, 22], foreL: [-60, 0, 0] }, swing: 0.3, lean: 12,
    blows: [
      [
        { armR: [-48, 0, -84], foreR: [-46, 0, 0], weaponR: [66, -48, 0], chest: [10, -58, 0], spine: [8, -22, 0], hips: [0, -14, 0] },
        { armR: [-84, 0, 0], foreR: [-10, 0, 0], weaponR: [86, -10, 0], chest: [16, -8, 0], spine: [12, 0, 0], hips: [6, 3, 0] },
        { armR: [-64, 0, 58], foreR: [-22, 0, 0], weaponR: [76, 26, 0], chest: [16, 46, 0], spine: [12, 20, 0], hips: [6, 12, 0] },
      ],
      [
        { armR: [-156, 0, -28], foreR: [-50, 0, 0], weaponR: [0, 0, 0], chest: [-14, -26, 0], spine: [-10, -10, 0], hips: [0, -8, 0] },
        { armR: [-82, 0, 10], foreR: [-8, 0, 0], weaponR: [56, 0, 0], chest: [22, -12, 0], spine: [16, -2, 0], hips: [8, 3, 0] },
        { armR: [-46, 0, 20], foreR: [-20, 0, 0], weaponR: [50, 0, 0], chest: [32, 28, 0], spine: [24, 14, 0], hips: [10, 10, 0] },
      ],
    ],
  },

  /** Ogre Magi: the club on his shoulder, and a moment to remember what it is for. */
  club: {
    trail: ['R'], wide: 12, step: 0.9,
    idle: { armR: [-26, 0, -26], foreR: [-116, 0, 0], weaponR: [-6, 0, 0], armL: [2, 0, 24], foreL: [-30, 0, 0], chest: [6, -6, 0], head: [-2, 6, 4] },
    run: { armR: [-24, 0, -28], foreR: [-114, 0, 0], weaponR: [-6, 0, 0], foreL: [-50, 0, 0] }, swing: 0.8, onlyLeft: 1, waddle: 1, lean: 8,
    blows: [
      [
        { armR: [-168, 0, -26], foreR: [-50, 0, 0], weaponR: [-20, 0, 0], armL: [-64, 0, 30], foreL: [-30, 0, 0], chest: [-16, -30, -6], spine: [-12, -12, 0], hips: [-2, -8, 0] },
        { armR: [-76, 0, 14], foreR: [-6, 0, 0], weaponR: [50, 0, 0], armL: [30, 0, 40], foreL: [-46, 0, 0], chest: [26, 2, 3], spine: [20, 4, 0], hips: [8, 4, 0] },
        { armR: [-40, 0, 32], foreR: [-8, 0, 0], weaponR: [40, 0, 0], armL: [40, 0, 44], foreL: [-50, 0, 0], chest: [36, 32, 6], spine: [26, 14, 0], hips: [10, 10, 0] },
      ],
      [
        { armR: [-56, 0, -94], foreR: [-46, 0, 0], weaponR: [48, -44, 0], armL: [-60, 0, 12], foreL: [-40, 0, 0], chest: [4, -56, 0], spine: [4, -22, 0], hips: [0, -14, 0] },
        { armR: [-84, 0, 2], foreR: [-6, 0, 0], weaponR: [82, -10, 0], armL: [30, 0, 44], foreL: [-50, 0, 0], chest: [14, 4, 0], spine: [12, 6, 0], hips: [4, 6, 0] },
        { armR: [-78, 0, 64], foreR: [-22, 0, 0], weaponR: [72, 22, 0], armL: [40, 0, 46], foreL: [-54, 0, 0], chest: [14, 58, 0], spine: [12, 26, 0], hips: [4, 16, 0] },
      ],
    ],
  },

  /** Zeus: chest out, chin up. He throws lightning as others throw a spear. */
  hurl: {
    wide: 8, step: 1.2,
    idle: { armR: [-6, 0, -30], foreR: [-44, 0, 0], weaponR: [50, 0, 0], armL: [4, 0, 30], foreL: [-64, 0, 0], chest: [-6, -8, 0], head: [-2, 8, 0] },
    run: { armR: [-22, 0, -36], foreR: [-96, 0, 0], weaponR: [112, 0, 0], foreL: [-58, 0, 0] }, swing: 0.6, onlyLeft: 1, lean: 7,
    blows: [
      [
        { armR: [-104, 0, -80], foreR: [-96, 0, 0], weaponR: [206, 0, 0], armL: [-92, 0, 14], foreL: [-4, 0, 0], chest: [-14, -46, -8], spine: [-10, -16, 0], hips: [0, -12, 0] },
        { armR: [-108, 0, 4], foreR: [-6, 0, 0], weaponR: [96, 0, 0], armL: [22, 0, 40], foreL: [-60, 0, 0], chest: [18, 4, 4], spine: [14, 6, 0], hips: [6, 6, 0] },
        { armR: [-52, 0, 38], foreR: [-10, 0, 0], weaponR: [70, 0, 0], armL: [40, 0, 46], foreL: [-56, 0, 0], chest: [28, 48, 6], spine: [20, 20, 0], hips: [8, 14, 0] },
      ],
      [
        { armR: [-52, 0, -96], foreR: [-60, 0, 0], weaponR: [120, -30, 0], armL: [-60, 0, 10], foreL: [-30, 0, 0], chest: [2, -54, 0], spine: [2, -20, 0], hips: [0, -14, 0] },
        { armR: [-88, 0, 0], foreR: [-6, 0, 0], weaponR: [90, 0, 0], armL: [26, 0, 42], foreL: [-60, 0, 0], chest: [10, 2, 0], spine: [8, 6, 0], hips: [4, 6, 0] },
        { armR: [-84, 0, 50], foreR: [-20, 0, 0], weaponR: [80, 10, 0], armL: [38, 0, 46], foreL: [-60, 0, 0], chest: [10, 52, 0], spine: [8, 22, 0], hips: [4, 14, 0] },
      ],
    ],
  },

  /** Wraith King: he does not hurry. The sword trails behind him and comes round like a door that shuts. */
  regal: {
    grip: 'blow', trail: ['R'], wide: 10, step: 1.2, swing: 0.7, onlyLeft: 1,
    idle: { armR: [-2, 0, -34], foreR: [-30, 0, 0], weaponR: [44, -6, 0], armL: [-30, 0, 34], foreL: [-78, 0, 0], handL: [-24, 0, 0], chest: [-2, -10, 0], head: [2, 10, 0] },
    run: { armR: [34, 0, -36], foreR: [-22, 0, 0], weaponR: [104, -12, 0], armL: [16, 0, 40], foreL: [-40, 0, 0] }, lean: 17,
    blows: [
      [
        { armR: [-60, 0, -92], foreR: [-46, 0, 0], weaponR: [56, -46, 0], chest: [0, -58, 0], spine: [2, -22, 0], hips: [0, -12, 0] },
        { armR: [-84, 0, 0], foreR: [-8, 0, 0], weaponR: [82, -10, 0], chest: [14, 6, 0], spine: [12, 6, 0], hips: [6, 4, 0] },
        { armR: [-76, 0, 56], foreR: [-18, 0, 0], weaponR: [72, 24, 0], chest: [14, 56, 0], spine: [12, 24, 0], hips: [6, 10, 0] },
      ],
      [
        { armR: [-164, 0, -14], foreR: [-46, 0, 0], weaponR: [-26, 0, 0], chest: [-16, -14, 0], spine: [-12, -6, 0], hips: [-4, 0, 0] },
        { armR: [-76, 0, 10], foreR: [-8, 0, 0], weaponR: [56, 0, 0], chest: [26, -4, 0], spine: [20, 2, 0], hips: [8, 0, 0] },
        { armR: [-44, 0, 16], foreR: [-8, 0, 0], weaponR: [44, 0, 0], chest: [36, 16, 0], spine: [28, 8, 0], hips: [10, 0, 0] },
      ],
    ],
  },

  /** Tidehunter: the anchor over his shoulder. It takes both hands and some time, and then it takes everything. */
  anchor: {
    grip: 'blow', trail: ['R'], wide: 13, step: 1,
    idle: { armR: [-24, 0, -20], foreR: [-118, 0, 0], weaponR: [-2, 0, 0], armL: [0, 0, 26], foreL: [-38, 0, 0], chest: [8, -8, 0], head: [-8, 8, 0] },
    run: { armR: [-24, 0, -22], foreR: [-116, 0, 0], weaponR: [-2, 0, 0], foreL: [-52, 0, 0] }, swing: 0.8, onlyLeft: 1, waddle: 1, lean: 10,
    blows: [
      [
        { armR: [-162, 0, -22], foreR: [-50, 0, 0], weaponR: [-16, 0, 0], chest: [-16, -22, -4], spine: [-12, -10, 0], hips: [-2, -8, 0] },
        { armR: [-70, 0, 12], foreR: [-8, 0, 0], weaponR: [46, 0, 0], chest: [22, -10, 3], spine: [15, -1, 0], hips: [8, 4, 0] },
        { armR: [-48, 0, 20], foreR: [-8, 0, 0], weaponR: [36, 0, 0], chest: [30, 8, 4], spine: [21, 6, 0], hips: [10, 7, 0] },
      ],
      [
        { armR: [-52, 0, -88], foreR: [-46, 0, 0], weaponR: [52, -46, 0], chest: [8, -58, 0], spine: [6, -24, 0], hips: [0, -16, 0] },
        { armR: [-90, 0, 0], foreR: [-8, 0, 0], weaponR: [80, -10, 0], chest: [16, 0, 0], spine: [12, 2, 0], hips: [6, 4, 0] },
        { armR: [-84, 0, 54], foreR: [-18, 0, 0], weaponR: [72, 24, 0], chest: [14, 52, 0], spine: [10, 22, 0], hips: [6, 14, 0] },
      ],
    ],
  },

  /**
   * Riki: a gopnik with a finka in one hand and a beer in the other. With nothing to do he sits down (`sit`, see figure.js;
   * `rest` are the places where his hands lie, on the two knees), and there he cracks sunflower seeds.
   */
  gopnik: {
    trail: ['R'], wide: 15, step: 1.3, fidget: 'seeds',
    idle: { armR: [-24, 0, -30], foreR: [-58, 0, 0], weaponR: [90, 0, 0], armL: [-14, 0, 30], foreL: [-78, 0, 0], weaponL: [-6, 29, 0], chest: [6, -10, 0], spine: [6, 0, 0], head: [-6, 10, 0] },
    run: { armR: [14, 0, -28], foreR: [-52, 0, 0], weaponR: [66, 0, 0], armL: [0, 0, 30], foreL: [-84, 0, 0], weaponL: [8, 0, 0] }, swing: 0.75, lean: 15,
    sit: {
      drop: 45,
      pose: {
        hips: [-6, 0, 0], spine: [17, 0, 0], chest: [11, 0, 0], neck: [0, 0, 0], head: [-22, 8, 3],
        legL: [-126, 0, 24], shinL: [108, 0, 0], footL: [16, 12, 0], legR: [-120, 0, -24], shinR: [98, 0, 0], footR: [20, -12, 0],
        armL: [-40, 0, 24], foreL: [-60, 0, 0], handL: [0, 0, 0], weaponL: [-23, 40, 0], armR: [-40, 0, -24], foreR: [-60, 0, 0], handR: [0, 0, 0], weaponR: [95, -10, 0],
      },
      rest: { L: ['shinL', [16.5, 36, 7]], R: ['shinR', [-16.5, 36, 8]] },
      drink: { weaponL: [-16, -11, 0] }, // the bottle tipped up, its neck at his mouth
    },
    blows: [
      [ // the finka goes straight in
        { armR: [34, 0, -34], foreR: [-106, 0, 0], weaponR: [30, 37, 0], armL: [-40, 0, 36], foreL: [-80, 0, 0], chest: [0, -42, -4], spine: [2, -16, 0], hips: [0, -12, 0] },
        { armR: [-92, 0, 10], foreR: [-6, 0, 0], weaponR: [46, -42, 0], armL: [16, 0, 48], foreL: [-66, 0, 0], chest: [18, 26, 4], spine: [13, 10, 0], hips: [6, 8, 0] },
        { armR: [-88, 0, 16], foreR: [-8, 0, 0], weaponR: [46, -40, 0], armL: [24, 0, 50], foreL: [-66, 0, 0], chest: [22, 36, 5], spine: [15, 14, 0], hips: [6, 12, 0] },
      ],
      [ // and across the face
        { armR: [-68, 0, -86], foreR: [-56, 0, 0], weaponR: [62, -34, 0], armL: [-30, 0, 30], foreL: [-84, 0, 0], chest: [4, -50, 0], spine: [4, -22, 0], hips: [0, -12, 0] },
        { armR: [-86, 0, 2], foreR: [-10, 0, 0], weaponR: [84, -6, 0], armL: [14, 0, 44], foreL: [-70, 0, 0], chest: [12, 6, 0], spine: [8, 2, 0], hips: [3, 3, 0] },
        { armR: [-78, 0, 58], foreR: [-18, 0, 0], weaponR: [76, 26, 0], armL: [30, 0, 46], foreL: [-66, 0, 0], chest: [12, 50, 0], spine: [10, 22, 0], hips: [3, 12, 0] },
      ],
      [ // from below, under the ribs
        { armR: [40, 0, -28], foreR: [-36, 0, 0], weaponR: [42, 0, 0], armL: [-40, 0, 34], foreL: [-84, 0, 0], chest: [24, -28, 0], spine: [18, -10, 0], hips: [8, -8, 0] },
        { armR: [-96, 0, 6], foreR: [-48, 0, 0], weaponR: [92, 0, 0], armL: [20, 0, 46], foreL: [-66, 0, 0], chest: [-4, 16, 0], spine: [-2, 6, 0], hips: [0, 6, 0] },
        { armR: [-112, 0, 4], foreR: [-56, 0, 0], weaponR: [96, 0, 0], armL: [28, 0, 48], foreL: [-66, 0, 0], chest: [-12, 20, 0], spine: [-6, 8, 0], hips: [-2, 8, 0] },
      ],
    ],
  },

  /** Ursa: runs on all fours, stands up to fight, left paw, right paw, both. */
  maul: {
    trail: ['R', 'L', 'LR'], wide: 13, step: 1.2, gallop: 1,
    idle: { armR: [-22, 0, -30], foreR: [-46, 0, 0], armL: [-22, 0, 30], foreL: [-46, 0, 0], chest: [12, 0, 0], spine: [6, 0, 0], head: [-14, 0, 0] },
    run: {},
    blows: (() => {
      const swipe = [
        { armR: [-138, 0, -62], foreR: [-56, 0, 0], handR: [-20, 0, 0], armL: [-44, 0, 22], foreL: [-52, 0, 0], chest: [-8, -46, -10], spine: [-6, -18, 0], hips: [0, -10, 0], jaw: [12, 0, 0] },
        { armR: [-84, 0, 14], foreR: [-10, 0, 0], handR: [10, 0, 0], armL: [16, 0, 40], foreL: [-60, 0, 0], chest: [22, 6, 5], spine: [16, 6, 0], hips: [6, 5, 0], jaw: [26, 0, 0] },
        { armR: [-44, 0, 58], foreR: [-24, 0, 0], handR: [24, 0, 0], armL: [30, 0, 44], foreL: [-66, 0, 0], chest: [26, 54, 8], spine: [18, 24, 0], hips: [6, 14, 0], jaw: [14, 0, 0] },
      ];
      return [swipe, mirrored(swipe), [
        { armR: [-156, 0, -46], foreR: [-50, 0, 0], armL: [-156, 0, 46], foreL: [-50, 0, 0], chest: [-20, 0, 0], spine: [-14, 0, 0], hips: [-6, 0, 0], jaw: [24, 0, 0] },
        { armR: [-82, 0, 6], foreR: [-8, 0, 0], armL: [-82, 0, -6], foreL: [-8, 0, 0], chest: [30, 0, 0], spine: [22, 0, 0], hips: [10, 0, 0], jaw: [30, 0, 0] },
        { armR: [-28, 0, 20], foreR: [-18, 0, 0], armL: [-28, 0, -20], foreL: [-18, 0, 0], chest: [40, 0, 0], spine: [28, 0, 0], hips: [12, 0, 0], jaw: [14, 0, 0] },
      ]];
    })(),
  },

  /** Luna: astride her cat, her moon in the right hand and the reins in the left. It leaves the hand like a discus. */
  moon: {
    wide: 0, step: 0,
    idle: { armR: [-4, 0, -78], foreR: [-58, 0, 0], weaponR: [30, -48, 0], armL: [-34, 0, 6], foreL: [-62, 0, 0], handL: [-10, 0, 0], chest: [2, 8, 0], head: [0, 4, 0] },
    run: { armR: [16, 0, -72], foreR: [-36, 0, 0], weaponR: [20, 0, 0], armL: [-44, 0, 6], foreL: [-52, 0, 0], chest: [12, 6, 0], head: [-8, 0, 0] }, lean: 10,
    blows: [
      [
        { armR: [40, 0, -84], foreR: [-56, 0, 0], weaponR: [50, 0, 0], chest: [2, -48, -6], spine: [2, -24, 0], head: [0, 40, 0] },
        { armR: [-92, 0, -20], foreR: [-4, 0, 0], weaponR: [90, 0, 0], chest: [14, 28, 4], spine: [10, 12, 0], head: [-6, -16, 0] },
        { armR: [-84, 0, 40], foreR: [-20, 0, 0], weaponR: [80, 0, 0], chest: [14, 56, 6], spine: [10, 20, 0], head: [-6, -34, 0] },
      ],
      [
        { armR: [-150, 0, -40], foreR: [-70, 0, 0], weaponR: [30, 0, 0], chest: [-14, -22, 0], spine: [-10, -12, 0], head: [6, 18, 0] },
        { armR: [-96, 0, -10], foreR: [-4, 0, 0], weaponR: [90, 0, 0], chest: [22, 18, 0], spine: [14, 8, 0], head: [-10, -10, 0] },
        { armR: [-40, 0, -4], foreR: [-16, 0, 0], weaponR: [90, 0, 0], chest: [30, 30, 0], spine: [18, 10, 0], head: [-12, -18, 0] },
      ],
    ],
  },

  /** Witch Doctor: bent over his staff, knees at his ears. He hops where others run, and shakes the lantern at whoever annoys him. */
  hunch: {
    wide: 11, low: 9, step: 0.9, waddle: 1,
    idle: { armR: [-24, 0, -64], foreR: [-56, 0, 0], weaponR: [-6, -30, 0], armL: [-20, 0, 26], foreL: [-70, 0, 0], handL: [-20, 0, 0], chest: [14, -6, 0], spine: [10, 0, 0], head: [-22, 8, 0] },
    run: { armR: [-22, 0, -56], foreR: [-60, 0, 0], weaponR: [14, -24, 0], foreL: [-46, 0, 0], head: [-16, 0, 0] }, swing: 0.6, onlyLeft: 1, lean: 15,
    blows: [
      [
        { armR: [-150, 0, -40], foreR: [-62, 0, 0], weaponR: [14, 0, 0], armL: [-50, 0, 44], foreL: [-70, 0, 0], chest: [-6, -26, -6], spine: [-6, -10, 0], hips: [0, -8, 0] },
        { armR: [-116, 0, 4], foreR: [-6, 0, 0], weaponR: [50, 0, 0], armL: [22, 0, 50], foreL: [-50, 0, 0], chest: [26, 6, 4], spine: [16, 4, 0], hips: [6, 4, 0] },
        { armR: [-94, 0, 20], foreR: [-10, 0, 0], weaponR: [46, 0, 0], armL: [34, 0, 56], foreL: [-46, 0, 0], chest: [30, 24, 5], spine: [18, 12, 0], hips: [8, 8, 0] },
      ],
      [
        { armR: [-64, 0, -84], foreR: [-66, 0, 0], weaponR: [30, -30, 0], armL: [-70, 0, 14], foreL: [-60, 0, 0], chest: [8, -46, 0], spine: [8, -16, 0], hips: [0, -12, 0] },
        { armR: [-108, 0, 4], foreR: [-6, 0, 0], weaponR: [54, 0, 0], armL: [20, 0, 46], foreL: [-50, 0, 0], chest: [20, 6, 0], spine: [14, 4, 0], hips: [4, 4, 0] },
        { armR: [-102, 0, 44], foreR: [-14, 0, 0], weaponR: [54, 14, 0], armL: [30, 0, 54], foreL: [-46, 0, 0], chest: [18, 46, 0], spine: [12, 18, 0], hips: [4, 12, 0] },
      ],
    ],
  },

  // --- creeps, golems and everybody else -----------------------------------------------------------------------------

  onehand: {
    trail: ['R'], wide: 7,
    idle: { armR: [-10, 0, -16], foreR: [-52, 0, 0], weaponR: [26, 14, 0], armL: [-6, 0, 16], foreL: [-46, 0, 0] },
    run: { foreR: [-60, 0, 0], weaponR: [30, 20, 0], foreL: [-62, 0, 0] }, swing: 0.7,
    blows: [
      [
        { armR: [-150, 0, -30], foreR: [-58, 0, 0], weaponR: [-10, 0, 0], armL: [-46, 0, 26], foreL: [-60, 0, 0], chest: [-6, -34, 0], spine: [-6, -12, 0] },
        { armR: [-74, 0, 12], foreR: [-8, 0, 0], weaponR: [58, 0, 0], armL: [26, 0, 28], foreL: [-50, 0, 0], chest: [18, 26, 0], spine: [14, 12, 0] },
      ],
      [
        { armR: [-62, 0, -86], foreR: [-48, 0, 0], weaponR: [50, -40, 0], chest: [0, -48, 0], spine: [2, -18, 0] },
        { armR: [-84, 0, 6], foreR: [-8, 0, 0], weaponR: [80, -6, 0], chest: [8, 22, 0], spine: [8, 10, 0] },
      ],
    ],
  },
  staff: {
    wide: 5,
    idle: { armR: [-26, 0, -22], foreR: [-58, 0, 0], weaponR: [-4, 0, 0], armL: [-4, 0, 14], foreL: [-34, 0, 0] },
    run: { armR: [-10, 0, -24], foreR: [-64, 0, 0], weaponR: [24, 10, 0], foreL: [-54, 0, 0] }, swing: 0.5,
    blows: [[
      { armR: [-60, 0, -52], foreR: [-86, 0, 0], weaponR: [10, 0, 0], armL: [-34, 0, 20], foreL: [-60, 0, 0], chest: [-6, -30, 0], spine: [-6, -8, 0] },
      { armR: [-98, 0, 6], foreR: [-8, 0, 0], weaponR: [44, 0, 0], armL: [20, 0, 24], foreL: [-40, 0, 0], chest: [12, 28, 0], spine: [10, 10, 0] },
    ]],
  },
  fists: {
    trail: ['LR', 'R'], wide: 12,
    idle: { armR: [-8, 0, -24], foreR: [-40, 0, 0], armL: [-8, 0, 24], foreL: [-40, 0, 0], chest: [10, 0, 0], head: [-8, 0, 0] },
    run: { foreR: [-58, 0, 0], foreL: [-58, 0, 0] }, swing: 1,
    blows: [
      [
        { armR: [-150, 0, -40], foreR: [-56, 0, 0], armL: [-150, 0, 40], foreL: [-56, 0, 0], chest: [-16, 0, 0], spine: [-12, 0, 0] },
        { armR: [-64, 0, 8], foreR: [-8, 0, 0], armL: [-64, 0, -8], foreL: [-8, 0, 0], chest: [28, 0, 0], spine: [22, 0, 0] },
      ],
      [
        { armR: [10, 0, -74], foreR: [-96, 0, 0], armL: [-46, 0, 20], foreL: [-70, 0, 0], chest: [2, -50, 0], spine: [2, -18, 0] },
        { armR: [-94, 0, 8], foreR: [-8, 0, 0], armL: [24, 0, 26], foreL: [-70, 0, 0], chest: [14, 36, 0], spine: [10, 16, 0] },
      ],
    ],
  },

  // --- the first looks of the heroes who have more than one, see shared/looks.js ---------------------------------
  /** Axe: legs apart, the axe low at his side so that everybody sees his face. */
  axe: {
    grip: 'always', trail: ['R'], wide: 12, step: 1.25,
    idle: { armR: [-20, 0, -24], foreR: [-60, 0, 0], weaponR: [50, 34, 0], chest: [7, -14, 0], head: [-2, 12, 0] },
    run: { armR: [-2, 0, -28], foreR: [-50, 0, 0], weaponR: [50, 46, 0] }, lean: 13,
    blows: [
      [
        { armR: [-152, 8, -36], foreR: [-58, 0, 0], weaponR: [-22, 0, 0], chest: [-12, -38, -7], spine: [-10, -16, -4], hips: [0, -12, 0] },
        { armR: [-74, 0, 14], foreR: [-10, 0, 0], weaponR: [54, 0, 0], chest: [22, 2, 4], spine: [16, 3, 2], hips: [8, 6, 0] },
        { armR: [-34, 0, 34], foreR: [-8, 0, 0], weaponR: [44, -10, 0], chest: [30, 34, 6], spine: [22, 14, 2], hips: [10, 12, 0] },
      ],
      [
        { armR: [-66, 0, 54], foreR: [-56, 0, 0], weaponR: [44, 62, 0], chest: [4, 50, 0], spine: [4, 22, 0], hips: [0, 14, 0] },
        { armR: [-84, 0, -8], foreR: [-8, 0, 0], weaponR: [78, 12, 0], chest: [10, 8, 0], spine: [8, 1, 0], hips: [2, -1, 0] },
        { armR: [-78, 0, -62], foreR: [-10, 0, 0], weaponR: [74, -26, 0], chest: [6, -50, 0], spine: [6, -22, 0], hips: [0, -12, 0] },
      ],
    ],
  },

  /** Sniper: the butt at his shoulder, a kick with every shot. */
  blunderbuss: {
    grip: 'always', snap: 1, wide: 8,
    idle: { armR: [-6, 0, -26], foreR: [-78, 0, 0], weaponR: [52, 24, 0], chest: [4, -22, 0], head: [0, 18, 0] },
    run: { armR: [-4, 0, -26], foreR: [-70, 0, 0], weaponR: [36, 44, 0] },
    blows: [[
      { armR: [-40, 0, -45], foreR: [-149, 0, 0], weaponR: [145, 39, 3], chest: [6, -20, 0], spine: [8, -6, 0], hips: [0, -4, 0] },
      { armR: [-20, 0, -52], foreR: [-154, 0, 0], weaponR: [108, 39, 3], chest: [-14, -30, 0], spine: [-12, -10, 0], hips: [-4, -4, 0] },
    ]],
  },

  /** Drow Ranger: side on, the string at her cheek. */
  bow: {
    snap: 1, wide: 9,
    idle: { armL: [-26, 0, 20], foreL: [-34, 0, 0], weaponL: [56, 0, 0], armR: [-6, 0, -14], foreR: [-40, 0, 0], chest: [0, -16, 0], head: [0, 14, 0] },
    run: { armL: [-20, 0, 26], foreL: [-50, 0, 0], weaponL: [70, 0, 0], foreR: [-66, 0, 0] }, swing: 0.4,
    blows: [[
      { armL: [-91, 0, 64], foreL: [-4, 0, 0], weaponL: [93, 8, 9], armR: [-85, 27, -81], foreR: [-149, 0, 0], chest: [0, -46, 0], spine: [0, -14, 0], hips: [0, -12, 0] },
      { armL: [-96, 0, 70], foreL: [-3, 0, 0], weaponL: [106, 8, 9], armR: [-62, 12, -112], foreR: [-96, 0, 0], chest: [-6, -54, 0], spine: [-4, -16, 0], hips: [0, -12, 0] },
    ]],
  },
};

// --- spells ----------------------------------------------------------------------------------------------------------

/**
 * Gestures: `wind` until the spell goes off, `go` at that moment. up: how high he rises for it, down: how deep he goes at `go`.
 * both: the weapon stays in both hands. small: only half meant. soft: nothing is hit, so it ends gently. live: movement while a spell lasts, see figure.js.
 */
export const GESTURES = {
  /** Riki lets one go: he turns his back on the spot, lifts a leg, looks over his shoulder to see how they like it. */
  fart: {
    soft: 1, live: 'wiggle', down: 6,
    wind: { root: [0, 150, 0], hips: [12, 0, 0], spine: [16, 0, 0], chest: [10, 0, 0], head: [-14, 60, 0], armL: [-34, 0, 44], foreL: [-70, 0, 0], armR: [-30, 0, -40], foreR: [-76, 0, 0], legL: [-30, 0, 26], shinL: [54, 0, 0], legR: [-24, 0, -10], shinR: [34, 0, 0] },
    go: { root: [0, 186, 0], hips: [24, 0, 0], spine: [22, 0, 0], chest: [14, 0, 8], head: [-26, 74, -8], armL: [-44, 0, 54], foreL: [-56, 0, 0], armR: [-20, 0, -30], foreR: [-92, 0, 0], legL: [-58, 0, 52], shinL: [88, 0, 0], legR: [-34, 0, -10], shinR: [48, 0, 0], footR: [-14, 0, 0] },
  },
  /** Something leaves the left hand. */
  throw: {
    wind: { armL: [-24, 0, 82], foreL: [-104, 0, 0], handL: [-10, 0, 0], chest: [-10, 48, 6], spine: [-8, 16, 0], hips: [0, 10, 0], head: [2, -50, 0] },
    go: { armL: [-116, 0, -6], foreL: [-4, 0, 0], handL: [-34, 0, 0], chest: [16, -32, -4], spine: [12, -14, 0], hips: [4, -8, 0], head: [-14, 34, 0], legL: [-34, 0, 4], shinL: [30, 0, 0], legR: [26, 0, -4], footR: [16, 0, 0] },
  },
  /** Both palms forward. */
  push: {
    wind: { armL: [10, 0, 34], foreL: [-118, 0, 0], armR: [10, 0, -34], foreR: [-118, 0, 0], chest: [-14, 0, 0], spine: [-10, 0, 0], head: [6, 0, 0] },
    go: { armL: [-126, 0, 8], foreL: [-6, 0, 0], handL: [-40, 0, 0], armR: [-126, 0, -8], foreR: [-6, 0, 0], handR: [-40, 0, 0], chest: [20, 0, 0], spine: [16, 0, 0], hips: [6, 0, 0], head: [-26, 0, 0], legL: [-36, 0, 4], shinL: [34, 0, 0], legR: [28, 0, -4], footR: [18, 0, 0] },
  },
  /** Swing the barrel up, then drive the wind straight ahead. */
  gust: {
    both: 1, down: 4,
    wind: { armR: [3, 3, -16], foreR: [-77, -15, -3], handR: [12, 1, 23], weaponR: [49, 52, -33], chest: [-5, -28, 0], head: [5, 28, 0] },
    go: { ...HIP_FIRE, spine: [8, -20, 0], legL: [-33, 0, 12], shinL: [34, 0, 0] },
  },
  /** Hands to the sky, and what comes down comes down there. */
  raise: {
    soft: 1,
    up: 5,
    wind: { armL: [-40, 0, 26], foreL: [-104, 0, 0], armR: [-40, 0, -26], foreR: [-84, 0, 0], chest: [18, 0, 0], spine: [12, 0, 0], head: [-4, 0, 0], shinL: [22, 0, 0], shinR: [22, 0, 0], legL: [-18, 0, 6], legR: [-18, 0, -6] },
    go: { armL: [-158, 0, 34], foreL: [-14, 0, 0], armR: [-158, 0, -34], foreR: [-14, 0, 0], chest: [-16, 0, 0], spine: [-12, 0, 0], head: [-24, 0, 0], jaw: [16, 0, 0] },
  },
  /** One arm up, then it calls the light down. */
  smite: {
    up: 4,
    wind: { armR: [-168, 0, -20], foreR: [-10, 0, 0], weaponR: [40, 0, 0], armL: [14, 0, 40], foreL: [-50, 0, 0], chest: [-14, -20, 0], spine: [-10, -8, 0], head: [-22, 16, 0] },
    go: { armR: [-84, 0, 8], foreR: [-6, 0, 0], weaponR: [76, 0, 0], armL: [30, 0, 48], foreL: [-46, 0, 0], chest: [22, 24, 0], spine: [16, 10, 0], hips: [6, 6, 0], head: [-26, -24, 0], legL: [-34, 0, 4], shinL: [34, 0, 0], legR: [22, 0, -4], footR: [16, 0, 0] },
  },
  /** Up into the air, and down on the ground with everything. */
  slam: {
    both: 1, up: 26, down: 17,
    wind: { armL: [-164, 0, 18], foreL: [-44, 0, 0], armR: [-164, 0, -18], foreR: [-44, 0, 0], weaponR: [-20, 0, 0], chest: [-20, 0, 0], spine: [-14, 0, 0], head: [10, 0, 0], legL: [-30, 0, 8], shinL: [64, 0, 0], legR: [-8, 0, -8], shinR: [58, 0, 0], footL: [20, 0, 0], footR: [26, 0, 0] },
    go: { armL: [-44, 0, 4], foreL: [-6, 0, 0], armR: [-44, 0, -4], foreR: [-6, 0, 0], weaponR: [-10, 0, 0], chest: [36, 0, 0], spine: [28, 0, 0], head: [-34, 0, 0], legL: [-64, 0, 14], legR: [-50, 0, -14], shinL: [88, 0, 0], shinR: [92, 0, 0], footL: [-24, 0, 0], footR: [-10, 0, 0], jaw: [18, 0, 0] },
  },
  /** Head back and out with it. */
  shout: {
    soft: 1,
    live: 'tremble',
    wind: { armL: [-46, 0, 10], foreL: [-104, 0, 0], armR: [-40, 0, -10], foreR: [-96, 0, 0], chest: [26, 0, 0], spine: [18, 0, 0], head: [6, 0, 0] },
    go: { armL: [18, 0, 66], foreL: [-56, 0, 0], armR: [18, 0, -66], foreR: [-56, 0, 0], chest: [-18, 0, 0], spine: [-12, 0, 0], head: [-20, 0, 0], jaw: [30, 0, 0] },
  },
  /** A bear on his hind legs. */
  roar: {
    soft: 1,
    up: 7, live: 'tremble',
    wind: { armL: [-64, 0, 6], foreL: [-92, 0, 0], armR: [-64, 0, -6], foreR: [-92, 0, 0], chest: [30, 0, 0], spine: [20, 0, 0], head: [10, 0, 0] },
    go: { armL: [-112, 0, 74], foreL: [-52, 0, 0], armR: [-112, 0, -74], foreR: [-52, 0, 0], chest: [-24, 0, 0], spine: [-18, 0, 0], hips: [-6, 0, 0], head: [-16, 0, 0], jaw: [40, 0, 0] },
  },
  /** The weapon lifted to the sky: strength comes. */
  power: {
    soft: 1,
    up: 4, live: 'tremble',
    wind: { armR: [-20, 0, -40], foreR: [-90, 0, 0], armL: [-20, 0, 40], foreL: [-90, 0, 0], chest: [24, 0, 0], spine: [16, 0, 0], head: [8, 0, 0], legL: [-24, 0, 10], shinL: [36, 0, 0], legR: [-24, 0, -10], shinR: [36, 0, 0] },
    go: { armR: [-170, 0, -16], foreR: [-8, 0, 0], weaponR: [88, 0, 0], armL: [-24, 0, 62], foreL: [-104, 0, 0], chest: [-20, 0, 0], spine: [-14, 0, 0], head: [-22, 0, 0], jaw: [26, 0, 0] },
  },
  /** You there. */
  point: {
    wind: { armR: [-60, 0, -40], foreR: [-108, 0, 0], armL: [-20, 0, 24], foreL: [-60, 0, 0], chest: [-6, -34, 0], spine: [-4, -12, 0], head: [2, 38, 0] },
    go: { armR: [-94, 0, 2], foreR: [-2, 0, 0], armL: [20, 0, 34], foreL: [-50, 0, 0], chest: [8, 34, 0], spine: [6, 14, 0], head: [-6, -40, 0], legL: [-22, 0, 4], shinL: [18, 0, 0], legR: [16, 0, -4] },
  },
  /** The same with the left hand, and it stays there. */
  claw: {
    wind: { armL: [-50, 0, 44], foreL: [-116, 0, 0], armR: [-10, 0, -24], chest: [-8, 40, 0], spine: [-6, 14, 0], head: [2, -44, 0] },
    go: { armL: [-106, 0, -2], foreL: [-2, 0, 0], armR: [16, 0, -30], chest: [10, -38, 0], spine: [8, -14, 0], hips: [2, -6, 0], head: [-10, 44, 0], legR: [-24, 0, -4], shinR: [22, 0, 0], legL: [20, 0, 4], footL: [14, 0, 0] },
  },
  /** Assassinate: down on one knee, a long look through the scope, and a shot that nearly throws him over. */
  deadeye: {
    both: 1, shot: 1, down: 22,
    wind: { ...AIM, ...KNEEL },
    go: { ...RECOIL, ...KNEEL, chest: [-20, -44, 0], spine: [-15, -20, 0] },
  },
  /** Shrapnel: the muzzle goes up, and the sky answers. */
  skyshot: {
    both: 1,
    wind: { ...SKY, ...BRACE },
    go: { ...SKY, ...BRACE, chest: [-20, -30, 0], spine: [-10, -6, 0], weaponR: [20, -10, -29] },
  },
  /** A blessing: the left hand opens above somebody. */
  bless: {
    soft: 1,
    wind: { armL: [-30, 0, 10], foreL: [-124, 0, 0], chest: [10, 10, 0], spine: [6, 4, 0], head: [10, -8, 0] },
    go: { armL: [-126, 0, 10], foreL: [-12, 0, 0], handL: [-30, 0, 0], chest: [-6, -22, 0], spine: [-4, -8, 0], head: [-14, 24, 0] },
  },
  /** Lean back, then spit something out. */
  spit: {
    wind: { chest: [-22, 0, 0], spine: [-16, 0, 0], head: [-26, 0, 0], armL: [30, 0, 40], foreL: [-60, 0, 0], armR: [30, 0, -40], foreR: [-60, 0, 0] },
    go: { chest: [28, 0, 0], spine: [20, 0, 0], hips: [6, 0, 0], head: [-34, 0, 0], jaw: [38, 0, 0], armL: [46, 0, 34], foreL: [-30, 0, 0], armR: [46, 0, -34], foreR: [-30, 0, 0], legL: [-30, 0, 6], shinL: [30, 0, 0], legR: [18, 0, -6] },
  },
  /** Once around with whatever is in his hands. */
  spin: {
    both: 1, live: 'around',
    wind: { armR: [-60, 0, -84], foreR: [-40, 0, 0], weaponR: [60, -40, 0], armL: [-60, 0, 20], foreL: [-60, 0, 0], chest: [10, -40, 0], spine: [8, -14, 0], head: [-6, 40, 0] },
    go: { armR: [-82, 0, -50], foreR: [-6, 0, 0], weaponR: [84, -10, 0], armL: [-40, 0, 40], foreL: [-60, 0, 0], chest: [18, 20, 0], spine: [14, 8, 0], head: [-18, -10, 0] },
  },
  /** Floats, and the storm floats with her. */
  weave: {
    soft: 1,
    live: 'weave',
    wind: { armL: [-50, 0, 20], foreL: [-90, 0, 0], armR: [-50, 0, -20], foreR: [-90, 0, 0], chest: [14, 0, 0], head: [6, 0, 0] },
    go: { armL: [-104, 0, 34], foreL: [-44, 0, 0], armR: [-104, 0, -34], foreR: [-44, 0, 0], chest: [-6, 0, 0], head: [-12, 0, 0], legL: [6, 0, 5], legR: [14, 0, -5], shinL: [16, 0, 0], shinR: [34, 0, 0], footL: [34, 0, 0], footR: [40, 0, 0] },
  },
  /** Both hands full and dinner on the table. */
  bite: {
    live: 'bite',
    wind: { spine: [10, 0, 0], chest: [6, 0, 0], armL: [-96, 0, 40], foreL: [-10, 0, 0], armR: [-96, 0, -40], foreR: [-10, 0, 0], jaw: [30, 0, 0] },
    go: { spine: [30, 0, 0], chest: [24, 0, 0], head: [-14, 0, 0], armL: [-84, 0, 20], foreL: [-34, 0, 0], armR: [-84, 0, -20], foreR: [-34, 0, 0] },
  },
  /** Down on one knee to put something on the ground. */
  plant: {
    down: 15,
    wind: { armL: [-50, 0, 14], foreL: [-90, 0, 0], armR: [-60, 0, -14], foreR: [-90, 0, 0], chest: [6, 0, 0], head: [6, 0, 0] },
    go: { armL: [-58, 0, 4], foreL: [-10, 0, 0], armR: [-58, 0, -4], foreR: [-10, 0, 0], chest: [34, 0, 0], spine: [30, 0, 0], hips: [10, 0, 0], head: [-20, 0, 0], legL: [-84, 0, 10], shinL: [96, 0, 0], legR: [-14, 0, -8], shinR: [96, 0, 0], footL: [-22, 0, 0], footR: [30, 0, 0] },
  },
  /** The detonator up high, the thumb comes down, and he likes what he hears. */
  detonate: {
    up: 3, live: 'cackle',
    wind: { armL: [-168, 0, 22], foreL: [-30, 0, 0], handL: [-10, 0, 0], armR: [-30, 0, -60], foreR: [-70, 0, 0], chest: [14, 0, 0], spine: [8, 0, 0], head: [14, 0, 0], legL: [-20, 0, 8], shinL: [34, 0, 0], legR: [-20, 0, -8], shinR: [34, 0, 0] },
    go: { armL: [-138, 0, 34], foreL: [-52, 0, 0], handL: [-44, 0, 0], armR: [-44, 0, -76], foreR: [-40, 0, 0], chest: [-20, 0, 0], spine: [-14, 0, 0], head: [-24, 0, 0], legL: [-14, 0, 10], legR: [8, 0, -10], shinL: [18, 0, 0], shinR: [8, 0, 0] },
  },
  /** Folds up, then bursts open. */
  burst: {
    soft: 1,
    up: 4,
    wind: { armL: [-58, 0, -34], foreL: [-104, 0, 0], armR: [-58, 0, 34], foreR: [-104, 0, 0], chest: [28, 0, 0], spine: [20, 0, 0], head: [20, 0, 0], legL: [-22, 0, 6], shinL: [38, 0, 0], legR: [-22, 0, -6], shinR: [38, 0, 0] },
    go: { armL: [-64, 0, 88], foreL: [-10, 0, 0], armR: [-64, 0, -88], foreR: [-10, 0, 0], chest: [-20, 0, 0], spine: [-14, 0, 0], head: [-14, 0, 0] },
  },
  /** Arms crossed, head bowed: there is nobody here. */
  shroud: {
    soft: 1,
    up: 6,
    wind: { armL: [-70, 0, 60], foreL: [-60, 0, 0], armR: [-70, 0, -60], foreR: [-60, 0, 0], chest: [-10, 0, 0], head: [-8, 0, 0] },
    go: { armL: [-56, 0, -40], foreL: [-116, 0, 0], armR: [-56, 0, 40], foreR: [-116, 0, 0], chest: [20, 0, 0], spine: [12, 0, 0], head: [24, 0, 0], footL: [30, 0, 0], footR: [30, 0, 0] },
  },
  /** Your time has come. */
  harvest: {
    both: 1, up: 10,
    wind: { armR: [-172, 0, -10], foreR: [-20, 0, 0], weaponR: [10, 0, 0], armL: [-60, 0, 30], foreL: [-30, 0, 0], chest: [-20, -14, 0], spine: [-14, -6, 0], head: [-6, 14, 0] },
    go: { armR: [-66, 0, 14], foreR: [-8, 0, 0], weaponR: [58, 0, 0], armL: [30, 0, 40], foreL: [-40, 0, 0], chest: [34, 24, 0], spine: [26, 12, 0], hips: [10, 8, 0], head: [-34, -26, 0], legL: [-48, 0, 6], shinL: [48, 0, 0], legR: [28, 0, -6], footR: [22, 0, 0] },
  },
  /** Both axes come down from as high as he can jump. */
  /** Axe's Culling Blade: up in the air with both axes behind his head, and down on the neck with all his weight. */
  cull: {
    up: 14, down: 18, rise: 0.7, live: 'leap',
    wind: { armR: [-176, 0, -34], foreR: [-78, 0, 0], weaponR: [-44, 0, 0], armL: [-176, 0, 34], foreL: [-78, 0, 0], weaponL: [-44, 0, 0], chest: [-34, 0, 0], spine: [-26, 0, 0], hips: [-10, 0, 0], head: [18, 0, 0], legL: [-78, 0, 10], shinL: [112, 0, 0], legR: [-44, 0, -10], shinR: [124, 0, 0], footL: [24, 0, 0], footR: [34, 0, 0] },
    go: { armR: [-46, 0, 10], foreR: [-4, 0, 0], weaponR: [4, 0, 0], armL: [-46, 0, -10], foreL: [-4, 0, 0], weaponL: [4, 0, 0], chest: [46, 0, 0], spine: [36, 0, 0], hips: [14, 0, 0], head: [-48, 0, 0], legL: [-74, 0, 18], shinL: [82, 0, 0], legR: [26, 0, -18], shinR: [48, 0, 0], footR: [30, 0, 0] },
  },
  /** Axe's Battle Hunger: both axes clash over his head, then one is thrust at the victim while he bellows. */
  hunger: {
    rise: 0.56, live: 'tremble', down: 7,
    wind: { armR: [-158, 0, 30], foreR: [-58, 0, 0], weaponR: [-8, -38, 0], armL: [-158, 0, -30], foreL: [-58, 0, 0], weaponL: [-8, 38, 0], chest: [-24, 0, 0], spine: [-16, 0, 0], head: [-26, 0, 0], legL: [-18, 0, 14], shinL: [22, 0, 0], legR: [-4, 0, -14], shinR: [20, 0, 0] },
    go: { armR: [-98, 0, 4], foreR: [-4, 0, 0], weaponR: [92, 0, 0], armL: [44, 0, 82], foreL: [-34, 0, 0], weaponL: [12, -20, 0], chest: [20, 26, 0], spine: [14, 10, 0], head: [-24, -30, 0], legL: [-48, 0, 10], shinL: [44, 0, 0], legR: [38, 0, -10], shinR: [8, 0, 0], footR: [18, 0, 0] },
  },
  /** Arms up and from one leg to the other: what he has planted dances better if he does. */
  jig: {
    down: 4, live: 'jig',
    wind: { armL: [-50, 0, 10], foreL: [-100, 0, 0], armR: [-60, 0, -14], foreR: [-90, 0, 0], weaponR: [30, 0, 0], chest: [34, 0, 0], spine: [22, 0, 0], head: [-14, 0, 0], legL: [-52, 0, 16], shinL: [78, 0, 0], legR: [-52, 0, -16], shinR: [78, 0, 0] },
    go: { armL: [-150, 0, 40], foreL: [-34, 0, 0], handL: [-20, 0, 0], armR: [-146, 0, -40], foreR: [-30, 0, 0], weaponR: [86, 0, 0], chest: [-4, 0, 0], spine: [2, 0, 0], head: [-16, 0, 0], jaw: [22, 0, 0] },
  },
  /** A quick hand to the belt and up: potions, wands, boots. */
  use: {
    small: 1,
    wind: { armL: [-10, 0, 20], foreL: [-80, 0, 0], chest: [4, 8, 0] },
    go: { armL: [-70, 0, 14], foreL: [-86, 0, 0], handL: [-10, 0, 0], chest: [-2, -6, 0], head: [2, 6, 0] },
  },
  /** An axe comes down from as high as he can jump. */
  execute: {
    both: 1, up: 24, down: 12,
    wind: { armR: [-170, 0, -12], foreR: [-56, 0, 0], weaponR: [-30, 0, 0], chest: [-22, -12, 0], spine: [-16, -6, 0], hips: [-6, 0, 0], head: [16, 12, 0], legL: [-54, 0, 6], shinL: [80, 0, 0], legR: [10, 0, -6], shinR: [70, 0, 0], footL: [20, 0, 0], footR: [30, 0, 0] },
    go: { armR: [-58, 0, 12], foreR: [-6, 0, 0], weaponR: [-25, 0, 0], chest: [36, 18, 0], spine: [28, 8, 0], hips: [12, 6, 0], head: [-40, -18, 0], legL: [-66, 0, 8], shinL: [70, 0, 0], legR: [20, 0, -8], shinR: [40, 0, 0], footR: [30, 0, 0] },
  },
};

/**
 * The same for somebody with two heads: how much the cold (left) and the hot (right) head do, how high he rears up first, how low the heads go.
 * What is not listed gets a nod of both.
 */
export const TWO_HEADS = {
  dual_breath: { cold: 1, hot: 1, rear: 0.35, low: 0 },
  ice_path: { cold: 1.1, hot: -0.35, rear: 0.25, low: 1 },
  macropyre: { cold: 0.75, hot: 1.15, rear: 1, low: 0.7 },
};

/** Which gesture goes with which ability. 'strike', 'aim' and 'burst' use the weapon. Items, and whatever is not listed, get 'use'. */
export const GESTURE = {
  warlords_taunt: 'shout', blood_hunger: 'hunger', headsman: 'cull',
  chain_hook: 'throw', devour: 'bite',
  storm_hammer: 'throw', war_cry: 'shout', gods_might: 'power',
  fissure: 'slam', titan_grip: 'power', echo_slam: 'slam',
  healing_totem: 'plant', omnislash: 'strike',
  grapeshot: 'skyshot', assassinate: 'deadeye',
  shadow_dagger: 'throw', phantom_strike: 'strike',
  gust: 'gust', multishot: 'burst',
  frost_nova: 'smite', frostbite: 'claw', blizzard: 'weave',
  flame_wave: 'push', pillar_of_flame: 'raise', soulfire_bolt: 'point',
  bone_spikes: 'slam', hex: 'point', mana_leech: 'claw', finger_of_doom: 'claw',
  purifying_light: 'bless', dawn_shield: 'bless', guardian_angel: 'power',
  buried_pot: 'plant', sticky_stew: 'throw', boil_over: 'burst', dinner_is_served: 'detonate',
  spore_ring: 'burst', dormancy: 'shroud', back_to_the_soil: 'harvest',
  firecracker: 'throw', treacle: 'throw', pep_pie: 'bless',
  skipping_spark: 'strike', sky_needle: 'smite', whole_sky: 'raise',
  hot_wax: 'throw',
  brine_jet: 'spit', barnacled_shell: 'roar', claw_sweep: 'spin', undertow: 'slam',
  ink_cloud: 'fart', tongue_snatch: 'strike',
  nettle_patch: 'spit', deep_thorn: 'spit',
  ground_pound: 'slam', frenzy: 'roar', too_angry: 'roar',
  lucent_beam: 'smite', curtain_call: 'raise',
  paralyzing_cask: 'throw', voodoo_restoration: 'bless', maledict: 'claw', death_ward: 'jig',
  dual_breath: 'spit', ice_path: 'spit', macropyre: 'spit',
  tp: 'raise',
};

/** Where a first look (shared/looks.js) makes another gesture than the one above. */
export const GESTURE_OF = {
  korgath_classic: { blood_hunger: 'point', headsman: 'execute' },
  boltz_classic: { grapeshot: 'aim', assassinate: 'aim' },
  sylara_classic: { gust: 'push', multishot: 'aim' },
};
