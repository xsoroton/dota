// Menu and help for a phone: only what makes sense without mouse and keys.
import { VERSION } from '/shared/constants.js';
import { $, el } from '../dom.js';
import { iconSvg } from '../draw.js';
import { tr } from '../lang.js';

function popup(id, title, extra, content, ...buttons) {
  const box = $(id);
  const close = () => { box.hidden = true; };
  box.replaceChildren(el('div.box', {}, el('div.helphead', {}, el('h2', {}, title), extra), el('div.scroll', {}, content), el('div.buttons', {}, ...buttons)));
  box.onclick = (e) => { if (e.target === box) close(); };
  box.hidden = false;
  return close;
}

export function menu(g, on) {
  const box = $('#menu');
  box.hidden = !on;
  if (!on) return;
  const close = () => { box.hidden = true; };
  const { screen } = g;
  popup('#menu', tr`Menu`, el('div.side', {}, el('small', {}, `LAN MOBA ${VERSION}`), g.languagePicker()), el('div.opts', {},
    el('section', {}, el('h4', {}, tr`Sound and picture`),
      g.slider('volume', tr`Volume`, 0, 1),
      g.slider('music', tr`Music`, 0, 1),
      g.slider('effects', tr`Effects`, 0, 1),
      g.slider('voices', tr`Voices`, 0, 1),
      el('label.opt', {}, el('span', {}, tr`Picture`), g.picturePicker()),
      g.toggle('saver', tr`Save battery`, tr`Fewer pictures per second. The phone stays cooler`)),
    el('section', {}, el('h4', {}, tr`Assistance`),
      g.toggle('autoBuy', tr`Buy recommended items for me`),
      g.toggle('autoSkill', tr`Learn abilities for me`),
      g.toggle('autoCourier', tr`Send the courier automatically`),
      g.toggle('autoAttack', tr`Attack automatically when idle`),
      g.toggle('lastHit', tr`Highlight creeps I can last-hit`),
      g.toggle('announcer', tr`Spoken announcements`),
      g.toggle('talk', tr`Heroes talk`),
      g.toggle('shake', tr`Camera shake`))),
  screen.canFill ? el('button', { onclick: () => { screen.toggleFill(); close(); } }, tr`Full screen`)
    : navigator.standalone ? null : el('small.credits', {}, tr`Without the browser around it: Share > Add to Home Screen`),
  el('button', { onclick: () => help(g) }, tr`How to play`),
  g.state && g.lobby.isHost ? el('button.danger', { onclick: () => { if (confirm(tr`End the match for everyone?`)) g.net.send({ t: 'abort' }); } }, tr`End match`) : null,
  el('button.main', { onclick: close }, g.state ? tr`Continue` : tr`Close`));
}

export function help() {
  const row = (icon, title, text) => el('div.row', {}, el('span', { html: iconSvg(icon) }), el('p', {}, el('b', {}, title), ' ', text));
  const close = popup('#help', tr`How to play`, null, el('div', {},
    el('p.goal', {}, tr`Destroy the enemy Ancient. Creeps walk down three lanes; towers shoot whoever comes close, so let your creeps go first. The last hit on a creep gives you gold, being near gives experience. Spend the gold in the shop, and learn an ability whenever you gain a level.`),
    el('div.cols', {},
      row('walking-boot', tr`Walk`, tr`Put your left thumb down on the left and push. Or tap twice on the ground or the map, and your hero finds the way there.`),
      row('crossed-swords', tr`Attack`, tr`Enemy heroes first, then whatever is closest. Hold the button to go on. To choose yourself, tap an enemy.`),
      row('hatchet', tr`Creeps`, tr`Takes the creep that dies from this blow, also one of your own to deny it.`),
      row('fireball', tr`Abilities and items`, tr`Tap: it aims by itself. Hold and pull: you aim. Let go on the red cross to cancel. The golden plus learns an ability.`),
      row('magic-portal', tr`Town Portal`, tr`Tap the button, then the map. Tap the button twice to go home.`),
      row('expand', tr`Look around`, tr`Pull the battlefield or tap the map. Two fingers make everything larger or smaller.`),
      row('two-coins', tr`Shop`, tr`Tap the gold. Tap an item twice to buy it. Away from the base the courier brings it to you.`),
      row('meeple-group', tr`Your bots`, tr`The six buttons below the map tell them what to do. With the button beside the map you point at a place.`),
      row('help', tr`What is this?`, tr`Hold a finger on a button or picture to read about it. The number of your level opens a page about your hero and what the abilities do.`))),
  el('small.credits', {}, tr`Icons by Lorc, Delapouite and contributors, game-icons.net, CC BY 3.0`),
  el('button.main', { onclick: () => close() }, tr`Got it`));
}
