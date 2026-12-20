// The Theater's sample story: The Last Bus. Original to Lo-PDA, MIT. tools/make-theater-demo.mjs compiles it, adds the
// pictures and packs it as runtime/samples/theater-demo.lostory.
# title: The Last Bus
# author: Lo-PDA
# chapter: The Last Bus / 11 pm
# bg: pics/stop.png
# music: night
# ambience: rain 0.5
# weather: rain 2
It had rained all evening. I was the only one left at the stop.
The phone buzzed in my pocket.
# sms: Mum
Home yet?
* [Reply: nearly]
  I typed one word: nearly.
  -> bus
* [Don't reply yet]
  I put the phone back in my pocket.
  -> bus

=== bus ===
# show: Driver right slide
# weather: rain 1
Two lights grew brighter down the road, and the last bus stopped in front of me.
Driver: Getting on? This is the last one tonight.
# dim: Driver
I looked at the bus, then at the rain.
* [Get on] -> ride
* [Wait a bit] -> wait

=== ride ===
# hide: Driver
# bg: pics/bus.png
# weather: none
# ambience: off
# music: warm
It was warm inside. Drops ran back along the window, one after another.
Driver: Hold on tight.
I leaned on the glass and my eyes slowly closed.
# end: Home
By my stop, the rain had stopped.
-> END

=== wait ===
# hide: Driver slide
# music: sad
The bus pulled away. Its tail lights stretched long in the rain.
# sms: Mum
Then I'll come and get you.
# end: Someone came
Ten minutes later, a familiar umbrella stopped under the sign.
-> END
