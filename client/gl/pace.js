// Holds 60 pictures per second: while they take longer, the scene is drawn with somewhat fewer dots and enlarged again
// (bars and letters are not, they come afterwards). In quiet moments all dots come back.

const STEPS = [1, 0.93, 0.87, 0.8]; // share of the width and of the height
const SLOW = 1 / 56.5; // seconds
const GOOD = 1 / 58.5;
const WAIT = 2; // seconds it has to be fine before more dots are tried
const PATIENT = 12; // or this long if that was too early several times
const START = 4; // the first seconds are bumpy on every computer and say nothing

export class Pace {
  constructor() {
    this.step = 0;
    this.mean = 1 / 60; // seconds per picture, lately
    this.slow = 0; // for how long it has been too slow
    this.good = 0; // for how long it has been fine
    this.patience = WAIT; // how long it is now
    this.raised = 1e9; // time since they were
    this.rest = START; // time to leave everything as it is
    this.giveUp = 60;
  }

  /** @param {number} dt seconds since the picture before @returns {number} share of the width and height to draw */
  next(dt) {
    const d = Math.min(dt, 0.05); // a single long pause says nothing
    this.mean += (d - this.mean) * 0.06;
    this.raised += d;
    this.rest -= d;
    if (this.raised > 5 && this.raised < 1e8) this.patience = WAIT; // it went well
    if (this.rest > 0) return 1;
    if (this.mean > SLOW) {
      this.good = 0;
      this.slow += d;
      if (this.slow > (this.step === STEPS.length - 1 ? 2 : 0.6)) this.fewer();
    } else {
      this.slow = Math.max(0, this.slow - d);
      this.good += this.mean < GOOD ? d : d / 3; // a hitch now and then need not have to do with the dots
      if (this.good > this.patience && this.step) {
        this.step--;
        this.good = 0;
        this.raised = 0;
      }
    }
    return STEPS[this.step];
  }

  fewer() {
    this.slow = 0;
    if (this.raised < 5) this.patience = Math.min(PATIENT, this.patience * 2); // that was too early
    this.raised = 1e9;
    if (this.step === 0) this.before = this.mean;
    if (this.step < STEPS.length - 1) this.step++;
    else if (this.mean > this.before * 0.94) { // it does not help, so something else is slow: a screen with 50 pictures, for example
      this.step = 0;
      this.rest = this.giveUp;
      this.giveUp *= 4;
    }
  }
}
