// The Theater's sample story: Rain Station. Lo-PDA original, MIT. Rewritten from the store app Rain Station's
// src/story.js (registry/apps/rain-station); its src/scenes.js draws the pictures and tools/make-theater-demo.mjs packs them.
# title: Rain Station
# author: Lo-PDA

VAR phones = false
VAR sat = false
VAR open = false
VAR glass = false

# bg: pics/outside.en.png
# ambience: rain 0.7
# weather: rain 3
# chapter: Prologue / Running Late
The end of August. It has rained all day.
Dad brought you on the motorbike. One raincoat over the two of you.
And the suitcase, wrapped three times in plastic.
Qingshi is a small station. Two trains stop a day, one in the morning, one at night.
You are taking the night one, to university in the city.
# bg: pics/waiting-1.png
# ambience: rain 0.45
# weather: none
On the little board by the ticket window, in chalk: K728, about fifty minutes late.
Dad: No hurry.
He sits and grips the suitcase between his knees, as if someone might take it.
No one else is here but Old Zhou behind the ticket window, listening to the radio.
Dad: Ticket?
You: In my pocket.
A while passes.
Dad: ID card?
You: Also in my pocket.
He nods. Later he reaches over and presses your coat pocket until he feels the card.
You: Dad.
Dad: Mm. As long as it's there.
Mum didn't come. She said she would cry, on the platform, in front of people.
So it's only Dad. Dad doesn't cry. Dad doesn't say much either.
You look at the clock on the wall. Fifty minutes will be long.
* [Put on headphones]
    ~ phones = true
* [Sit with him]
    ~ sat = true
- 
{ phones:
    # bg: pics/waiting-2.png
    # ambience: rain 0.1
    You put on your headphones. The songs were saved weeks ago, for the train.
    The rain is gone. The waiting room becomes a film with no sound.
    # bg: pics/waiting-3.png
    Dad sits a while, then gets up and goes to the ticket window to talk to Old Zhou.
    After every sentence he looks back at you. Old Zhou laughs and looks over too.
    You turn away and pretend to watch the window.
    # bg: pics/waiting-4.png
    When you look back he is crouched by your backpack, slipping something into the side pocket.
    He sees you watching, as if caught, and stands up brushing off his trousers.
    # bg: pics/waiting-5.png
    # ambience: rain 0.45
    You take out one earphone.
}
{ sat:
    You don't move. Neither does he.
    Rain on the tin roof, heavy, then light, then heavy.
    Dad: The canteen at school... is it expensive?
    You: I haven't been there yet.
    Dad: Oh.
    He takes an egg from his nylon bag, cracks it on the armrest and starts to peel it.
    His hands are big. He peels slowly, bit by bit, until it is perfectly clean.
    Dad: Eat.
    You: I'm not hungry. We just ate.
    Dad: You'll be hungry on the train.
    You don't take it. He holds the egg out a while longer.
    Then he wraps it in a tissue, pushes it into the side pocket of your backpack and zips it shut.
}
Dad: I'll go and look for the train.
# bg: pics/waiting-6.png
He goes out. His raincoat stays on the bench.
# bg: pics/waiting-7.png
# chapter: Chapter One / Old Zhou
Old Zhou comes out from behind the window with an enamel mug and sets it down by your hand.
Old Zhou: Have something hot.
Old Zhou: Your dad was here yesterday, you know.
You: Yesterday?
Old Zhou: In the afternoon, in the rain. Forty minutes on that bike, just to ask when the train comes.
Old Zhou: I said he could have phoned. He said you can't get it right on the phone.
Old Zhou: Then he asked me where carriage seven stops.
Your ticket is for carriage seven. You hadn't even remembered that.
Old Zhou: I said mid-shelter, roughly. They never stop in quite the same spot. Depends on the driver.
Old Zhou: So he walked up and down the platform a few times. Counting his steps.
Old Zhou: Then he asked what a platform ticket costs.
Old Zhou: We stopped selling those years ago. I told him to just walk in.
Old Zhou: He wouldn't. He pushed two yuan at me.
Old Zhou: I took it. He wouldn't have rested otherwise.
{ phones:
    Old Zhou: Just now he came over and told me again.
    You: Told you what?
    Old Zhou: That his kid got into university.
    Old Zhou: Three times yesterday. That was the fourth.
}
{ sat:
    Old Zhou: He also told me his kid got into university.
    Old Zhou: Three times.
}
Old Zhou laughs.
Old Zhou: I said I know. I know.
You look down into the mug. The tea leaves sink, one by one.
# bg: pics/waiting-8.png
The door opens. Dad comes in, soaked through at the shoulders.
Dad: Nearly here. They said it's left the last station.
# bg: pics/waiting-9.png
Old Zhou picks up his mug and goes back behind the window. Dad doesn't ask.
# bg: pics/platform-1.png
# ambience: rain 0.8
# weather: rain 3
# chapter: Chapter Two / Carriage Seven
Before the train comes, Dad picks up the suitcase.
You: I can carry it.
Dad: You take the bag.
He walks ahead, straight to the middle of the shelter, and stops.
# bg: pics/platform-2.png
He looks down at his feet, then moves half a step to the left.
Dad: Here.
# bg: pics/platform-3.png
# sfx: sounds/horn.mml
Beyond the hill, a light. First the light, then the sound.
# bg: pics/platform-4.png
The green train is long. It slides past you carriage by carriage, slower and slower.
Five. Six.
# bg: pics/platform-5.png
Seven doesn't stop.
# sfx: sounds/brake.mml
It slides on another twenty metres before it stops.
Dad: ...It's off.
# bg: pics/platform-6.png
He grabs the suitcase and runs.
You run after him. The rain slants in under the shelter and hits his back.
He isn't fast. The suitcase knocks against his leg with every step. He runs as if it matters.
# bg: pics/platform-7.png
Attendant: Easy, easy, there's four minutes yet!
# bg: pics/platform-8.png
Dad hauls the suitcase aboard, all the way to your berth, and heaves it onto the rack.
Out of breath, he wipes the water off it with his sleeve.
Dad: Keep an eye on it.
Attendant: Visitors off, we're leaving!
# bg: pics/window-1.png
# ambience: rain 0.6
# weather: none
He gets off and stands outside your window, an arm's length away.
On the pillar above him, a white number, painted: 3.
* [Open the window]
    ~ open = true
* [Stay behind the glass]
    ~ glass = true
- 
{ open:
    # bg: pics/window-2.png
    You push the window up. It sticks. You push again and it opens halfway.
    The rain rushes in, cold.
    You want to say something. It all crowds up at once, and nothing comes out.
    You: Dad, go home. It's pouring.
    Dad: Mm.
    He doesn't move.
    Dad: Call when you get there.
    You: Mm.
}
{ glass:
    You look at him through the glass. The rain runs down it and cuts him into strips.
    He holds a hand to his ear, then points at you. Call when you get there. You nod.
    Then he says something else, something long. His mouth keeps moving for a while.
    You can't make it out. You nod anyway.
}
{ open:
    # bg: pics/window-3.png
    # sfx: sounds/horn.mml
    The train moves.
- else:
    # bg: pics/window-4.png
    # sfx: sounds/horn.mml
    The train moves.
}
{ open:
    # bg: pics/window-5.png
    He doesn't run after it. He stands under that pillar and gets smaller, little by little.
- else:
    # bg: pics/window-6.png
    He doesn't run after it. He stands under that pillar and gets smaller, little by little.
}
# bg: pics/berth-1.png
# ambience: rain 0.25
# chapter: Last Chapter / Pillar Three
The carriage lights are low. Someone in the bottom berth is snoring.
In the middle of the night, hunger wakes you.
In the side pocket of your backpack your hand finds a soft paper bundle.
The egg. Peeled, and cold right through.
You sit in the dark and eat it. It's dry. It sticks in your throat.
# bg: pics/berth-2.png
# sfx: sounds/buzz.mml
Your phone lights up. The mountain signal comes and goes; the texts arrive all at once.
The first is from Mum.
# sms: Mum
Your dad is home, soaked to the skin.
# sms: Mum
He says carriage seven stopped in the wrong place and he ran twenty metres with the suitcase.
{ open:
    # sms: Mum
    And that you opened the window and got your face all wet. Silly.
}
{ glass:
    # sms: Mum
    And that he told you a whole lot through the window and you just kept nodding.
}
# sms: Mum
He wants me to ask if you ate the egg.
You reply: I ate it.
# bg: pics/berth-1.png
A long time later, the phone lights up again.
# bg: pics/berth-2.png
# sfx: sounds/buzz.mml
It's Dad. He hardly ever texts. Every letter has been pressed out one by one.
# sms: Dad
carriage 7 stops at pillar 3
# sms: Dad
next time ill stand there
# bg: pics/berth-3.png
# ambience: off
You hold the phone face down against your chest.
Outside it is dark, and the train keeps going. At some point, the rain has stopped.
# music: music/pillar.mml
# end: Pillar Three
Next time I'll stand there.
-> END
