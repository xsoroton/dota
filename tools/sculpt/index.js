// All models by name. A function each, because building one takes seconds.
import * as buildings from './buildings.js';
import * as creeps from './creeps.js';
import aldric from './heroes/aldric.js';
import barnacle from './heroes/barnacle.js';
import boltz from './heroes/boltz.js';
import boltz_classic from './heroes/boltz_classic.js';
import bryony from './heroes/bryony.js';
import elsyn from './heroes/elsyn.js';
import grimbrok from './heroes/grimbrok.js';
import hopscotch from './heroes/hopscotch.js';
import hulda from './heroes/hulda.js';
import ignia from './heroes/ignia.js';
import jakiro from './heroes/jakiro.js';
import kettle from './heroes/kettle.js';
import korgath from './heroes/korgath.js';
import korgath_classic from './heroes/korgath_classic.js';
import maleth from './heroes/maleth.js';
import morg from './heroes/morg.js';
import mycel from './heroes/mycel.js';
import ryuken from './heroes/ryuken.js';
import straw from './heroes/straw.js';
import sylara from './heroes/sylara.js';
import sylara_classic from './heroes/sylara_classic.js';
import tallow from './heroes/tallow.js';
import terrok from './heroes/terrok.js';
import thalia from './heroes/thalia.js';
import vesper from './heroes/vesper.js';
import witch_doctor from './heroes/witch_doctor.js';
import zilk from './heroes/zilk.js';
import * as monsters from './monsters.js';
import * as nature from './nature.js';
import * as things from './things.js';

export const MODELS = {
  korgath, morg, aldric, terrok, ryuken, boltz, vesper, sylara, elsyn, ignia, maleth, thalia,
  kettle, mycel, hulda, straw, tallow, barnacle, zilk, bryony, grimbrok, hopscotch, witch_doctor, jakiro,
  korgath_classic, boltz_classic, sylara_classic,
  ...creeps, ...monsters, ...buildings, ...nature, ...things,
};
