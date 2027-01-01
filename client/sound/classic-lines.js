// What the heroes with more than one look (shared/looks.js) say with their first figure. The recordings of these lines are in
// voices/<hero>_classic.bank. They are kept as they are: tools/build-sounds.js does not make them.
export const CLASSIC_LINES = {
  korgath_classic: {
    start: ['Who dies first?', 'Axe is hungry!'], order: ['I walk where I want.', 'Hrm. Fine.', 'Lead me to a fight.', 'Move, or be moved.'], attack: ['Come here!', 'Stand still!', 'Mine!'],
    kill: ['Weak!', 'Next!', 'Axe wins. Again.', 'Ha! Was that all?'], ult: ['Heads up!', 'One clean cut!'], death: ['Not... enough... blood...', 'A good fight.'], respawn: ['Again! Again!', 'Now I am angry.'],
  },
  boltz_classic: {
    start: ['Bets are open!', 'Everybody duck!'], order: ['On my way, boss!', 'Short legs, long gun.', 'Got a better spot?', 'Keep your boots on!'], attack: ['Eyes on me!', 'Bang!', 'Say cheese!'],
    kill: ['Right between the ears!', 'Did you see that?', 'Easy money!', 'Next target, please!'], ult: ['Do not move. Perfect.', 'Hold that pose!'], death: ['Lucky... shot...', 'My... whiskers...'], respawn: ['Missed me?', 'Reloaded!'],
  },
  sylara_classic: {
    start: ['The north wind is up.', 'My quiver is full.'], order: ['Light feet.', 'I see the way.', 'Swift as snow.', 'Follow the wind.'], attack: ['I never miss.', 'Marked!', 'Let it fly!'],
    kill: ['Straight and true.', 'Winter got you.', 'One arrow left.', 'Cold, is it not?'], ult: ['Every arrow counts!', 'Feel the north!'], death: ['The snow... covers me...', 'My bow...'], respawn: ['Spring comes, and so do I.', 'New string, new luck.'],
  },
};
