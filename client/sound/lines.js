// What the heroes say. It is shown in a speech bubble while the recording from voices/<hero>.bin plays: after a change here,
// record the new line with tools/sound/voices.py and run node tools/build-sounds.js voices/<hero>. How they speak is in tools/sound/cast.js.
// start: the match begins, order: sent somewhere, attack: sent to fight, kill, ult: biggest ability, death, respawn

export const LINES = {
  korgath: {
    start: ['Who took my bottle?', 'Axe had only one glass!', 'Raskolnikov had only one axe!'], order: ['I walk straight. Mostly.', 'Fine, fine.', 'Which way is the road?', 'One more, and I go.', 'Am I a trembling creature?'], attack: ['Come here, my friend!', 'Who looked at me funny?', 'Why are there two of you?', 'Old pawnbroker, open up!'],
    kill: ['Nap time.', 'Next! Pour another.', 'That was for my tooth.', 'And you said I am drunk!', 'A crime! No punishment.'], ult: ['Hold my bottle!', 'Time to chop wood!', 'Raskolnikov, watch and learn!'], death: ['Not... the bottle...', 'The floor... is spinning...'], respawn: ['Who put me to bed?', 'Oh, my head...', 'Was that the punishment?'],
  },
  morg: {
    start: ['Dinner time.', 'Pudge smells fresh meat.'], order: ['Slowly, slowly.', 'Pudge waddles.', 'Is there food?', 'All right, all right.'], attack: ['Come to Pudge!', 'Tenderize!', 'Hold still, snack.'],
    kill: ['Delicious.', 'Needs salt.', 'One for the pot!', 'Burp.'], ult: ['Open wide!', 'All you can eat!'], death: ['Pudge... is full...', 'Bad oysters...'], respawn: ['Seconds, please.', 'Pudge never misses lunch.'],
  },
  aldric: {
    start: ['For the storm!', 'Hold the line, friends.'], order: ['Onward.', 'As duty commands.', 'The storm walks with me.', 'Understood.'], attack: ['Have at you!', 'Face the storm!', 'Steel and thunder!'],
    kill: ['Rest now.', 'The storm has passed.', 'You fought well.', 'Yield? Too late.'], ult: ['Thunder, fill my arms!', 'Now I stop holding back!'], death: ['My watch... ends...', 'Hold... without me...'], respawn: ['A knight stands up again.', 'Where was I?'],
  },
  terrok: {
    start: ['The mountain wakes.', 'Stone remembers.'], order: ['Rolling.', 'The ground agrees.', 'I am in no hurry.', 'Hmm. Uphill.'], attack: ['Crumble!', 'Feel the weight.', 'Rock beats all.'],
    kill: ['Gravel.', 'You were sand.', 'Flat.', 'Buried.'], ult: ['The earth answers!', 'Shake, little ones!'], death: ['To dust...', 'Only... erosion...'], respawn: ['Mountains grow back.', 'I was only resting.'],
  },
  ryuken: {
    start: ['One cut at a time.', 'The road leads here.'], order: ['The path is clear.', 'Like water.', 'I go.', 'A short walk.'], attack: ['Draw!', 'Be still.', 'One cut.'],
    kill: ['It is done.', 'You blinked.', 'Clean.', 'The blade sleeps.'], ult: ['Every wind at once!', 'You will not see it!'], death: ['A leaf... falls...', 'The road... ends...'], respawn: ['The road goes on.', 'Another breath.'],
  },
  boltz: {
    start: ['Airborne is here!', 'Nobody but us!'], order: ['Moving out!', 'Copy that, commander.', 'Boots on the ground.', 'On the double.'], attack: ['Target in sight.', 'Bang!', 'Hold still, friend.'],
    kill: ['One shot, one less.', 'Did you see that?', 'Clean work.', 'Next target!'], ult: ['Do not move. Perfect.', 'Breathe out. Fire.'], death: ['Tell the boys... I jumped...', 'My... beret...'], respawn: ['Back in the drop zone!', 'Reloaded!'],
  },
  vesper: {
    start: ['They will never see me.', 'Hush. It begins.'], order: ['Quietly.', 'I was never here.', 'Through the dark.', 'As you wish.'], attack: ['Behind you.', 'Shh.', 'Close your eyes.'],
    kill: ['Sweet dreams.', 'You heard nothing.', 'A kiss goodnight.', 'Too slow.'], ult: ['One last kiss.', 'Fade away!'], death: ['The dark... takes me...', 'So... quiet...'], respawn: ['Shadows always return.', 'Did you miss me?'],
  },
  sylara: {
    start: ['Comrades, the Maxim is warmed up.', 'The revolution has a full belt.'],
    order: ['On the march.', 'Two wheels, no brakes.', 'Right away, comrade.', 'I’ll put my shoulder into it.'],
    attack: ['Frost on the house!', 'The Maxim has a word.', 'Hold still. It’s cold out.'],
    kill: ['That’s one way to break the ice.', 'Add that to the minutes.', 'The Maxim rests its case.', 'Next on the agenda?'],
    ult: ['The people have the floor!', 'Consider this my final argument!'],
    death: ['Keep the wheels turning...', 'Someone... take the belt.'],
    respawn: ['Did someone call a roll?', 'New belt. Same revolution.'],
  },
  elsyn: {
    start: ['A cold day for them.', 'Shall we chill the river?'], order: ['Gladly.', 'Mind the ice.', 'Where the frost goes.', 'A brisk walk.'], attack: ['Freeze!', 'Cool down.', 'Ice to meet you.'],
    kill: ['How brittle.', 'Shattered!', 'Stay frosty.', 'You looked warm.'], ult: ['Winter, now!', 'Let it snow!'], death: ['So... warm...', 'I am... melting...'], respawn: ['Fresh as snow.', 'Refrozen!'],
  },
  ignia: {
    start: ['Who wants to burn?', 'Finally, some fuel!'], order: ['Hot on it!', 'I burn to go.', 'Make way!', 'Watch the grass!'], attack: ['Burn!', 'Ashes to ashes!', 'Too hot for you?'],
    kill: ['Well done!', 'Crispy!', 'Up in smoke!', 'Who is next?'], ult: ['Burn it all!', 'Fire from above!'], death: ['Only... embers...', 'The flame... dims...'], respawn: ['You cannot put me out!', 'Rekindled!'],
  },
  maleth: {
    start: ['The hand is hungry.', 'Such lovely eyes.'], order: ['Patience, patience.', 'The hand knows the way.', 'If I must.', 'Something rots there.'], attack: ['A little curse.', 'Your name, please?', 'Hop, little toad.'],
    kill: ['Another soul.', 'I told you so.', 'One more for the hand.', 'Such a short tale.'], ult: ['You. Yes, you.', 'The finger points!'], death: ['I foresaw... this...', 'My... hand...'], respawn: ['Death is a door.', 'Hell sent me back.'],
  },
  thalia: {
    start: ['Stand with me!', 'The light is with us.'], order: ['As the light commands.', 'Light the way.', 'I will be there.', 'Have faith.'], attack: ['Be gone, shadow!', 'Dawn breaks!', 'See the light!'],
    kill: ['Forgive me.', 'Light wins.', 'Go in peace.', 'The day is ours.'], ult: ['Wings of the morning!', 'Stand up, all of you!'], death: ['The light... fades...', 'Keep... shining...'], respawn: ['A new day!', 'The light always returns.'],
  },
  kettle: {
    start: ['Mind your step!', 'Who wants fireworks?'], order: ['Barefoot and quiet.', 'Where do I bury it?', 'Do not shake me.', 'I smell powder.'], attack: ['Catch!', 'Hot, hot, hot!', 'Here, hold this!'],
    kill: ['You stepped in it.', 'Boom! Again!', 'That was a short fuse.', 'Anybody left?'], ult: ['Cover your ears!', 'Tick, tock, tick!'], death: ['Wrong... string...', 'Oh. That one... was mine...'], respawn: ['I have more powder!', 'You missed a fuse!'],
  },
  mycel: {
    start: ['The doctor is in.', 'Who feels unwell?'], order: ['Softly now.', 'I drift.', 'Show me where it hurts.', 'Do not touch.'], attack: ['Breathe in.', 'Be still.', 'This will sting.'],
    kill: ['There is no cure.', 'Rest now.', 'Next patient, please.', 'It was too late for you.'], ult: ['Your time is up!', 'The harvest begins!'], death: ['Who will... heal me...', 'A small... fever...'], respawn: ['Cured.', 'Death is an old friend.'],
  },
  hulda: {
    start: ['I feel lucky today!', 'Who wants to bet?'], order: ['Big steps!', 'Off we go!', 'Why not?', 'Heads or tails? Heads!'], attack: ['Catch!', 'Magic! Or club!', 'Boom, boom, boom!'],
    kill: ['Did I do that?', 'Lucky me!', 'Twice, just to be sure!', 'You lose, friend.'], ult: ['And again!', 'Double or nothing!'], death: ['My luck... ran out...', 'One more... roll...'], respawn: ['Best of three?', 'The book says I live!'],
  },
  straw: {
    start: ['A storm is coming.', 'Look up, little ones.'], order: ['The sky moves with me.', 'I walk. Stone walks.', 'Make way for thunder.', 'So be it.'], attack: ['Thunder!', 'Feel that tingle?', 'Stand still!'],
    kill: ['Lights out!', 'Burnt toast.', 'The sky answers.', 'A little spark was enough.'], ult: ['The whole sky is mine!', 'Look up!'], death: ['A crack... in the stone...', 'The sky... fades...'], respawn: ['Good as new. Better!', 'Lightning does strike twice!'],
  },
  tallow: {
    start: ['Your king is here. Kneel.', 'Nobody wears this crown.'], order: ['I shall go ahead.', 'A king is in no hurry.', 'My robe knows the way.', 'So be it.'], attack: ['Face your king!', 'Kneel!', 'Cold, is it not?'],
    kill: ['One less.', 'You may go.', 'Good night, sir.', 'Ashes and smoke.'], ult: ['I am not done!', 'Not even death keeps me!'], death: ['Empty... again...', 'Hold... my crown...'], respawn: ['The king is back.', 'Where is my crown?'],
  },
  barnacle: {
    start: ['I smell blood in the water.', 'The tide sent me.'], order: ['Aye, aye.', 'With the tide.', 'Slow and salty.', 'Out of my sea!'], attack: ['Anchor down!', 'Get off my beach!', 'Taste the sea!'],
    kill: ['Fish food.', 'Washed away.', 'That is one for the gulls.', 'Back to the deep.'], ult: ['The sea wants a word!', 'Down you go!'], death: ['The tide... goes out...', 'Throw me... back in...'], respawn: ['Back with the tide.', 'Sharks never sleep!'],
  },
  zilk: {
    start: ['Yebushki vorobushki, we got a fight!', 'Oh, blyat. Who called me?'], order: ['Ladno, I go.', 'No basar, bratan.', 'Why you rush me, blyat?', 'First I finish my seeds.'], attack: ['Come here, suka!', 'Wrong district, fraer!', 'I stick you, blyat!'],
    kill: ['Rest, fraer.', 'Give me your mobile, suka.', 'Yebushki vorobushki, so easy.', 'Who is boss on this block?'], ult: ['Shukher! Now you do not see me.', 'Atas, blyat! I am a ghost!'], death: ['Blyat... my beer...', 'Suka... my seeds...'], respawn: ['Back from the zona, blyat.', 'Who took my cardboard, suka?'],
  },
  bryony: {
    start: ['Yellow says stay away.', 'Who wants a kiss?'], order: ['I slide.', 'Through the grass.', 'No legs, no hurry.', 'Yes, yes.'], attack: ['This will sting!', 'One drop is enough.', 'Hold still, snack.'],
    kill: ['Look, do not touch.', 'So slow. So sweet.', 'You should see your face.', 'Sleep now.'], ult: ['To the bone!', 'All my poison!'], death: ['My last... skin...', 'So... cold...'], respawn: ['New skin, same teeth.', 'Did you miss me?'],
  },
  grimbrok: {
    start: ['Who wakes the bear?', 'The stars are angry.'], order: ['What now?', 'Out of my way!', 'I am not shouting!', 'Moving, moving.'], attack: ['Left! Right!', 'Say that again!', 'Come to the bear!'],
    kill: ['Stay down!', 'Was that your face?', 'I feel better.', 'Who else?'], ult: ['Now I am really angry!', 'I feel nothing!'], death: ['I just need... a nap...', 'The stars... go out...'], respawn: ['A good winter sleep.', 'Round two!'],
  },
  hopscotch: {
    start: ['The moon is up.', 'Ride with me.'], order: ['Follow the light.', 'Up and over!', 'The moon knows the way.', 'Swift as night.'], attack: ['Catch the moon!', 'They always come back.', 'Watch closely!'],
    kill: ['Good night.', 'Cut by moonlight.', 'The night is mine.', 'Sweet dreams.'], ult: ['Now it is night!', 'Goodnight, sun!'], death: ['The moon... goes down...', 'So... dark...'], respawn: ['The moon will rise again.', 'A new moon!'],
  },
  witch_doctor: {
    start: ['Something is brewing today.', 'Come closer, I do not bite!'], order: ['Off we go, hee hee.', 'The bones say yes.', 'My knees smell rain.', 'Wait for an old man!'], attack: ['Hold still, little one.', 'A pinch of this!', 'Catch the cask!'],
    kill: ['Straight into the soup!', 'I had a potion for that.', 'Stuck like a pin.', 'He looked so healthy!'], ult: ['Look into its eyes!', 'Dance for my ward!'], death: ['My mask... my good mask...', 'Who spilled... my medicine...'], respawn: ['Old bones dance again!', 'My own cure. It works!'],
  },
  // his heads take turns: the first line of each list belongs to the cold one, the second to the hot one, and so on
  jakiro: {
    start: ['Breathe in, brother. Slowly.', 'Finally! Something dry to burn!'], order: ['We go left.', 'We go right!', 'Patience, brother.', 'Faster, I am freezing!'], attack: ['Stand still and shiver.', 'My turn!', 'Ice first. Then fire.'],
    kill: ['Frozen to the bone.', 'Smells like dinner!', 'That one was mine.', 'No, that one was mine!'], ult: ['Now, brother. Breathe.', 'Everything burns!'], death: ['So this... is cold...', 'My fire... goes out...'], respawn: ['We wake as one.', 'Two heads, nine lives!'],
  },
};
