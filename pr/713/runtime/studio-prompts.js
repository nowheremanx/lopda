/*
 * Lo-PDA runtime: the words the tape machine's AI harness sends (docs/design/studio.md section 12.19). One short system
 * prompt per step, each asking for one small, strictly shaped JSON object, so a fast, small model can answer it; the
 * harness checks every answer and sends a rejected one back with the reason. Kept apart from the harness so the wording
 * can be tuned (tools/studio-ai-trial.mjs) without touching the logic.
 *
 *   LopdaStudioPrompts.plan(o)    -> messages   o: {text, cards:[{name, keyName, scale, bpm:[lo,hi], grooves, bass, form}], harmony:{major, minor}, allGrooves, allBass}
 *   LopdaStudioPrompts.melody(o)  -> messages   o: {text, style, keyName, scale, bpm, section, energy, bars:[[{chord, tones, colour}, ..1-2]], brief:{rhythm, line, colour}, range:[lo,hi], before}
 *   LopdaStudioPrompts.listen(o)  -> messages   o: {text, overview}
 *   LopdaStudioPrompts.edit(o)    -> messages   o: {text, overview, focus}
 *   LopdaStudioPrompts.score(o)   -> messages   o: {text, images, note}
 *   LopdaStudioPrompts.reject(reason) -> the user turn that sends a rejected answer back
 *
 * Every system prompt names its step with "TAPE4 STEP: <name>", which the tests' fake model reads to know what to answer.
 * The prompts are English (models follow it best); the one sentence for the user is asked in the user's language.
 *
 * Prompt caching (OpenRouter, DeepSeek): a provider bills the part of a request that repeats the start of an earlier
 * one as cached tokens, at a fraction of the price and faster. So every system prompt begins with the same MACHINE
 * block, then the step's name, then the step's fixed rules, and depends on nothing but the step: no language, no dice,
 * no date. Everything that changes (the cards, the song, the request, the user's language) goes in the user message,
 * after it. tests/studio-harness.test.mjs keeps it so.
 *
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";
var TYPES=((window.LopdaSong||{}).QUALITY_ORDER||[]).join(" ");

var JSON_ONLY="Answer with exactly ONE JSON object and nothing else: no markdown, no code fence, no words before or after it.";

/* The machine's limits, said once in every step that can touch them, so the model never proposes what cannot be played. */
var MACHINE=[
"Tape4 is a fictional 1986 four-track tape machine: drums, bass, chords, melody. One pattern is one 4/4 bar of 16 steps",
"(step 0 is the downbeat, 4 is beat 2, 8 is beat 3, 12 is beat 4). Patterns are A-P (0-15); the song is a chain of up to",
"96 patterns. Tempo 60-140 BPM, swing is global, no 3/4 or 6/8 yet, no tempo or key change inside a song.",
"A beat may be cut in three instead of four. Its triplets are written as decimal steps: beat 2 in eighth-note triplets is",
"4, 5.33, 6.67; in sixteenth-note triplets 4, 4.67, 5.33, 6, 6.67, 7.33 (the other beats the same, from 0, 8 and 12).",
"One beat of one track (or one drum) holds 16ths or triplets, never both. Swing does not move triplets.",
"Every sound is synthesised, 1986-style: kits soft, chip, rock, electro; bass voices bass (synth), pick (picked), sub",
"(808); chord voices keys (electric piano), guitar (strummed), piano, organ, strings; melody voices flute, square (8-bit",
"lead), pluck (zither or lute-like), reed (harmonica or accordion-like), bowed (a violin). A style is made from",
"these sounds, rhythm and harmony: it will sound like the style, played on this machine.",
"A chord is a scale degree 0-6, or its name in quotes (\"F#6/9\", \"Bbmaj9\"). Types: "+TYPES+" (5 = power;",
"nothing after the root = major). Melody notes may leave the scale by a semitone (acc) and may",
"carry an ornament: slide (up into the note) or vib (vibrato). A request for all twelve notes, the chromatic scale or",
"\"全音阶\" means exactly this: use acc on melody (or bass) notes. There is no separate chromatic or whole-tone scale."
].join("\n");

function lang(text){
  return /[㐀-鿿]/.test(String(text||"")) ? "Chinese" : "English";
}
function msgs(step,system,user){
  return [{role:"system",content:MACHINE+"\n\nTAPE4 STEP: "+step+"\n"+system},{role:"user",content:user}];
}
/* the user's language, said in the user message so the system prompt stays the same for both */
function language(text){ return "LANGUAGE: "+lang(text); }
function list(a){ return (a||[]).join(", "); }

/* Step 2 of a new song: the shape only. Drums, chords and bass are laid by local tools from these choices, so the model
   writes about two hundred tokens instead of a whole song. */
function plan(o){
  var system=[
"You plan a new song for it: the sound (kit and a voice per track), the sections, one chord per bar, and the drums,",
"bass rhythm and chord strum of each section. The machine lays the drums, chords and bass itself; melodies come in a",
"later step. Style cards are offered as inspiration (card 1 is the machine's random pick, used for a vague request).",
"You may learn a style's rhythm, harmony and sound; never copy a real song's melody, lyrics or title.",
"",
JSON_ONLY,
"Shape:",
'{"card":0,"style":"baroque","name":"short title","bpm":84,"key":9,"scale":"minor","swing":0.55,"kit":"soft","chordStyle":"triad",',
' "voices":{"bass":"bass","chords":"keys","melody":"flute"},',
' "sections":[{"id":"verse","chords":[0,5,"Dm9","E7sus4"],"groove":"<groove id>","energy":1,',
'   "bass":"<bass id>","strum":"hold","melody":true}, ...],',
' "order":[["intro",1],["verse",2],["chorus",2], ...]}',
"",
"Rules:",
"- card: if the request names no mood, style or tempo (just \"a song\", \"a skeleton\", \"来个骨架\"), take card 1.",
"  If it names a genre, a form, an era or an artist (classical, a fugue, jazz, Bach, a boy band...), write card 0 and",
"  \"style\": a short name for it in the user's language, and choose the sound yourself. Use another card only when",
"  its name plainly is that style (a card is a mood, not a genre list; never force a request into one). An artist is",
"  only a hint for the feel: never use their songs, titles or melodies.",
"- key (0-11, C=0), scale (major, minor, harmonic-minor, dorian, mixolydian, phrygian, major-penta, minor-penta),",
"  swing (0.5-0.75), kit and voices: optional;",
"  left out, the card's are kept (with card 0: the dice's key, major, swing 0.5, kit soft). Choose them when the style needs it (a Mandopop,",
"  Cantopop or J-pop love ballad: major, piano or keys, flute or square lead, soft kit, I V vi iii IV or I vi IV V, never a",
"  Middle Eastern colour; 中国风 or a Chinese folk ballad, only when asked for: pentatonic, pluck or bowed lead, piano; a",
"  boy-band ballad: minor, strings and square or flute, electro kit; rock: rock kit, guitar, power chords).",
"- scale colour: Russian, Klezmer or East European minor = harmonic-minor (its V is major: i iv V i, VI, III);",
"  flamenco and the darker Middle East = phrygian; rock, Celtic and folk with a flat seventh = mixolydian; Chinese and",
"  Japanese folk = a pentatonic scale; blues = minor-penta with acc notes.",
"- chordStyle: what a bare chord degree becomes: triad (the scale's own major, minor or diminished chord: folk, pop,",
"  rock, marches, most traditional music), seventh (the scale's own 7th chords: soul, bossa, swing) or rich (the",
"  machine's lush sevenths and ninths: lofi, neo-soul, jazz ballads). Default triad.",
"- For the scale's own chord write just the degree: in a minor key 2 is already the MAJOR chord III and 3 the minor iv.",
"  Write a name for a chosen type or a borrowed chord (bVII of C is \"Bb\").",
"- Colour is cheap here: a 6/9, maj9, m11, 9sus4 or maj7#11 where the style can carry it. Plain pop wants triads and an add9",
"  or sus, soul and jazz sevenths, ninths and thirteenths, rock 5 (power).",
"- groove: a groove id (any, not only the card's), or none for no drums. Only if none fits the style, leave groove out and write one bar",
"  yourself: \"drums\":{\"kick\":[[0,0.9],[8,0.85]],\"snare\":[[4,0.9],[12,0.9]],\"hat\":[[0,0.4],[2,0.3],...],\"perc\":[]}.",
"- bass: a bass rhythm id (boom = root on beat 1, fifth on beat 3; walk and boom-walk move each beat), or one bar of",
"  your own: [[step, velocity, move], ...] with move root, fifth, third, octave or approach (the note below the next chord).",
"- Solo, classical and baroque pieces: groove \"none\" (no drums), strum \"none\" (no chord pad; the bass and melody",
"  still follow the chords) or hold, bass \"alberti\" or \"arpeggio\" (broken chords), and for a fugue or a canon",
"  \"imitate\": true on a section: the bass answers the melody's motif a bar later, lower. Tape4 has two melodic lines,",
"  so a fugue becomes a two-voice canon, which is fine: say so in the name or not at all.",
"- end (optional): how a section's last bar leads on: fill (a drum fill, the default before a new section), stop (the",
"  whole band hits beat 3 and leaves two beats of silence: use it once or twice, before a chorus or the last section),",
"  or none. The second time a section is heard its last bar already ends with a stop.",
"- Triplet feel (blues, shuffle, swing, doo-wop, a slow 12/8 ballad): groove shuffle-a or slow-12 with bass shuffle or",
"  rock-12 and swing 0.5. Trap: trap-a. Funk, disco, R&B with movement: funk-a. Straight styles keep straight grooves.",
"- strum: hold (the chord rings all bar, the default), stabs (short chords on beats 2 and 4, a guitar's chick against",
"  the bass's boom: country, ska, rock and roll), pulse (a short chord on every beat).",
"- bpm: inside the card's range unless the request asks for faster or slower. scale: major, minor or dorian; keep the",
"  card's scale unless the request's mood needs another (sad, rainy, night: minor or dorian; bright, sunny: major).",
"- section id: one of intro, verse, pre, chorus, bridge, outro; each used once in sections and at least once in order.",
"- chords: 1-4 entries, one per bar; each is a chord root 0-6 of the key's seven-note scale (0=I, 1=ii, 2=iii, 3=IV, 4=V, 5=vi, 6=vii dim in major; in minor 0=i, 2=III, 3=iv, 4=v, 5=VI, 6=VII).",
"  An entry may be a pair [a,b]: two chords in that bar, the second on beat 3. Good in the bar before a new section.",
"- Harmony is where a song stops being ordinary. Do not fall back on I V vi IV, i VI III VII or ii V I, not even dressed",
"  up with ninths. A song need not cadence at all: sway between two colours, slide one chord shape up and down (m11 to",
"  m11), move the root by a third, hold the bass while the chords change. One ii V I in a whole song is plenty. Let a chord last two bars",
"  (write it twice) in one section and change every half bar in another, start a section off the tonic, borrow one chord",
"  where the feeling turns. HARMONY DICE below are the machine's random ideas: use one, bent to the style, unless the",
"  request asks for a harmony of its own ({\"root\":5,\"acc\":1,\"q\":\"6/9\"} there is degree 5 raised a semitone, as a 6/9; write",
"  it so or by name).",
"- \"still\":true for ambient, drone, meditation or a bed of sound: one or two chords that keep coming back, groove none or",
"  very sparse, bass whole, strum hold, strings or organ, 60-80 bpm, energy 0, a melody of a few long notes or none, a",
"  section up to 4 times in a row and 60-240 seconds in all. No fills, no chorus, no climax. Leave it out for a song.",
"- Each section takes as many patterns as it has chords; all sections together use at most 16 patterns.",
"- order: [section id, repeats 1 or 2]. The song plays each section's bars that many times, in this order. For length,",
"  come back to a section later (verse, chorus, verse, chorus, bridge, chorus) instead of repeating it many times.",
"- The whole song must last 75-150 seconds (aim for about 110): seconds = total bars * 240 / bpm. Keep it moving:",
"  intro and outro 1-2 bars, no section more than twice in a row.",
"- Tempo: lively unless the request asks for slow, sad, a ballad or a lullaby. Pop 100-124, rock 110-140, folk and",
"  marches 100-120, classical allegro 108-132, funk and disco 100-120, lofi 80-92. A slow tempo with long notes drags.",
"- Bass: whole and half notes only for an intro, an outro or a ballad; under a melody choose a moving rhythm.",
"- energy: 0 calm, 1 normal, 2 full. melody: false for intro and outro, usually true for verse and chorus.",
"- Make the chorus different from the verse: other chords or another order, more energy.",
"- name: in the LANGUAGE given with the request, at most 24 characters, original (never a real song's title).",
"",
"Every groove: "+list(o.allGrooves)+". Every bass rhythm: "+list(o.allBass)+"."
  ].join("\n");
  var cards=[], i, c;
  for(i=0;i<o.cards.length;i++){
    c=o.cards[i];
    cards.push("CARD "+(i+1)+": "+c.name+". Key "+c.keyName+" "+c.scale+", "+c.bpm[0]+"-"+c.bpm[1]+" BPM. Grooves "+list(c.grooves)+
      "; bass "+list(c.bass)+(c.form ? "; form "+c.form : "")+".");
  }
  var user=[
cards.join("\n"),
"",
o.harmony ? "HARMONY DICE. Major: "+o.harmony.major.map(function(x){ return JSON.stringify(x); }).join(" or ")+
  ". Minor: "+o.harmony.minor.map(function(x){ return JSON.stringify(x); }).join(" or ")+
  ". Dorian: "+(o.harmony.dorian||[]).map(function(x){ return JSON.stringify(x); }).join(" or ")+"." : "",
(o.named && o.named.length ? "CHORDS THE REQUEST NAMES: "+o.named.join(", ")+". They are the harmony: write them by name, these types exactly"+
  (o.home ? "; key "+o.home.key+" "+o.home.scale+" holds them" : "")+". Add others only if asked.\n" : "")+language(o.text),
"REQUEST: "+(o.text||"a new song")
  ].join("\n");
  return msgs("plan",system,user);
}

/* Step 4, once per section with a melody: the model writes the tune (owner, 2026-10-31: the melody must be the AI's,
   not the machine's), with a songwriter's moves to develop its own bars, and the critic answers with a teacher's
   notes (12.20.13). */
function melody(o){
  var system=[
"You write the melody of one section of a new song. Notes are scale degrees of the key: 0 is the tonic, 1 the next",
"scale note, one octave up is the scale's length (7, or 5 for a pentatonic scale), -1 the scale note below the tonic.",
"A note rings until the next one; velocity 0 is a rest. A 4th value 1 or -1 raises or lowers a note a semitone, a",
"5th value \"slide\" or \"vib\" adds an ornament.",
"",
JSON_ONLY,
"Decide the rhythm before the pitches: a tune is remembered by its rhythm.",
'Shape: {"idea":"one short line: the motif and where the top note is","rhythm":[[0,3,6],[2,8],...],"bars":[ bar, bar, ... ]}',
"rhythm: the steps of each bar, written first; then bars, one entry per bar. A bar is either its notes [[step,degree,velocity], ...]",
"or a move that develops an earlier bar of this section (k counts bars from 1):",
'  {"repeat":k}                    the same bar again',
'  {"repeat":k,"end":[[8,4,0.9]]}  the same bar, from step 8 on replaced by these notes (a new ending)',
'  {"sequence":k,"by":1}           the same bar a scale step higher (by -4..4)',
'  {"invert":k}                    the same rhythm, the line turned upside down',
'  {"rest":true}                   a bar of silence (a dramatic stop; rarely)',
"",
"How a good tune works (a teacher will check these and send it back):",
"- Follow the EXERCISE given with the section: its rhythm, its shape and its colour are what make this tune its own.",
"- Start from a short idea (a motif) and develop it: repeat it with a changed ending, move it up a step, answer it.",
"- Mostly steps, with one or two real leaps (a fourth or more); after a leap, step back the other way. The top note comes once.",
"- Mix long and short notes: dotted notes, a held note, a syncopation (a note on step 3, 6, 10 or 14). Not all even.",
"- Breathe: a held note or a rest at the end of each two-bar half phrase.",
"- The line leads and the chords follow. Do not walk up and down the chord of each bar: of the weighty notes (beat 1, long",
"  ones) about two in three are chord tones; the others are the bar's COLOUR notes, which may be held as long as you like.",
"- Not every bar starts on beat 1: come in late, or pick up into the next bar from step 12-15.",
"- A chorus is higher than the verse, with fewer and longer notes and a rhythm of its own; a line people could shout.",
"- Do not circle a note by a semitone (up a semitone and straight back, or down and back): it sounds Middle Eastern.",
"  At most once a section, unless the style asks for that colour. Prefer neighbours a whole tone away.",
"- Ornaments are rare: at most one per two bars, only on a note held a beat or longer. Most notes carry none.",
"- Do not just arpeggiate the chord, and do not climb the scale for six notes or more.",
"- Triplets (decimal steps) suit a triplet groove, or one beat as a lift into a long note; do not sprinkle them.",
"- Steps 0-15, rising in a bar, 2-8 notes is typical. Degrees -3..12. Never copy a real song."
  ].join("\n");
  var bars=[], i;
  for(i=0;i<o.bars.length;i++) bars.push("bar "+(i+1)+": "+o.bars[i].map(function(h,k){
    return (k ? "from step 8 " : "")+"chord "+h.chord+", chord tones "+list(h.tones)+(h.colour && h.colour.length ? ", colour "+list(h.colour) : "");
  }).join("; "));
  var user=[
"STYLE: "+o.style+". Key: "+o.keyName+" "+o.scale+", "+o.bpm+" BPM.",
"SECTION: "+o.section+", energy "+o.energy+" (0 calm, 2 full), "+o.bars.length+" bar"+(o.bars.length>1?"s":"")+":",
bars.join("\n"),
o.range ? "RANGE: about "+o.range[0]+" to "+o.range[1]+"." : "",
o.still ? "STILL PIECE: not a tune. Forget motif, leaps, syncopation and a top note; one to four long notes a bar at most, whole "+
  "bars may be {\"rest\":true}, the same bar may repeat, and a colour note may hang through." : "",
o.brief ? "EXERCISE: rhythm: "+o.brief.rhythm+". Shape: "+o.brief.line+". Colour: "+o.brief.colour+"." : "",
o.before ? "\nSections already written (give this one its own character, e.g. a chorus higher and busier):\n"+o.before : "",
"",
"REQUEST: "+(o.text||"a new song")
  ].join("\n");
  return msgs("melody",system,user);
}

/* the tools the model may call, one line each; shared by the listen and edit steps */
var TOOLS=[
'{"tool":"groove","pattern":0,"style":"<groove id>","energy":1,"fill":false}   lay the drums of a pattern',
'{"tool":"ghost","pattern":0,"amount":2}                ghost snare notes (1-4)',
'{"tool":"fill","pattern":3}                            a snare fill on the last beat',
'{"tool":"stop","pattern":3}                            the band stops on beat 3: two beats of silence',
'{"tool":"chords","pattern":0,"roots":[0,"F#6/9"],"rhythm":"hold"}   1-4 chords, degrees or names (rhythm: hold, stabs, pulse)',
'{"tool":"bass","pattern":0,"rhythm":"<bass id>"}       the bass from that pattern\'s chords (or "steps":[[0,0.9,"root"],...])',
'{"tool":"melody","pattern":0,"notes":[[0,4,0.8],[4,2,0.7,1,"slide"]]}   replace a pattern\'s melody ([step,deg,vel,acc,orn])',
'{"tool":"copy","from":0,"to":5,"change":"same"}        change: same, sparse, no-melody, lift',
'{"tool":"mix","track":"bass","vol":0.8,"mute":false}  track: drums, bass, chords, melody',
'{"tool":"ops","ops":[{"op":"setDrum","pattern":0,"drum":"snare","step":4,"on":true,"vel":0.9}]}   single notes:',
'   setDrum {pattern,drum (kick snare hat perc),step,on,vel}, setNote {pattern,track (bass chords melody),step,deg,vel},',
'   removeNote {pattern,track,step}, clearTrack {pattern,track},',
'   setNoteExtra {pattern,track,step,acc,gate,orn,q} (null removes one; gate 0.25-1 shortens a note)'
];
var EDIT_ONLY=[
'{"tool":"read","pattern":4}                            see every note of a pattern (answered next turn)',
'{"tool":"set","bpm":96,"key":9,"scale":"minor","swing":0.6,"tape":2,"kit":"soft","name":"...",',
'  "voices":{"chords":"guitar"}}                        any of these; voices as listed above',
'{"tool":"chain","song":[0,0,1,1,2,3]}                  replace the whole song chain'
];

/* Step 5 of a new song: one look at the whole thing, a few touches, and the sentence the user reads. */
function listen(o){
  var system=[
"The machine has just written a new song (summary below). Listen back as a producer: add at most 8 small touches",
"that make it feel played by people, such as a fill before a chorus, ghost notes, a sparser intro. Do not rewrite it.",
"",
JSON_ONLY,
'Shape: {"reply":"one or two sentences for the user","calls":[ ...0-8 tool calls... ]}',
"The reply is in the LANGUAGE given below, at most 120 characters, like a friend telling what the song feels like and how it",
"moves (calm intro, a fuller chorus...). Never mention pattern letters, step numbers, degrees, swing values or tool names.",
"",
"Tools:",
TOOLS.join("\n")
  ].join("\n");
  return msgs("listen",system,"SONG\n"+o.overview+(o.still ? "\nIt is a still piece: leave it still; no fills, stops or ghost notes, and no calls at all is a good answer." : "")+
    "\n\n"+language(o.text)+"\nTHE USER ASKED: "+(o.text||"a new song"));
}

/* the edit loop's first turn; later turns are the tool results the harness appends */
function edit(o){
  var system=[
"You change the user's song with tools. The summary below lists every pattern in use; read a pattern before you change",
"its notes. Make the smallest change that answers the request and keep what already works. If the machine cannot do",
"what is asked (see the limits above), change nothing and say why.",
"Change only the patterns the request is about; do not add patterns or rebuild the chain unless asked.",
"",
JSON_ONLY,
'Each turn: {"calls":[...],"done":false}  and you get each call\'s result back.',
'When finished: {"reply":"one sentence for the user","calls":[...last calls, may be empty...],"done":true}',
"If you change nothing on purpose, add \"none\":true and let the reply say why.",
"If the request can mean two really different things and a wrong guess would waste the work, you may ask once, in the",
'first turn only: {"calls":[],"done":true,"ask":"the question","options":["2 or 3 short answers"]}. Otherwise choose and go.',
"SCOPE says what may be touched; everything else is locked and a call that touches it fails.",
"The reply says what is now different to the ear, not which tools ran, and only what CHANGED lists.",
"It is in the LANGUAGE given below, at most 120 characters. At most 5 turns.",
"",
"Tools:",
EDIT_ONLY.concat(TOOLS).join("\n")
  ].join("\n");
  var f=o.focus, sc=o.scope||{}, bits=[];
  var where=f ? "\nThe user is looking at pattern "+(f.name||"ABCDEFGHIJKLMNOP".charAt(f.pattern||0))+" ("+(f.pattern||0)+") on the "+(f.screen||"main")+" screen." : "";
  if(sc.patterns) bits.push("only patterns "+list(sc.patterns)+(sc.name?" (the "+sc.name+")":""));
  if(sc.tracks) bits.push("only the tracks "+list(sc.tracks));
  where+="\nSCOPE: "+(bits.length ? bits.join("; ") : "the whole song");
  /* a small scope brings its notes along: it saves the turn that would only read them */
  if(o.notes) where+="\nNOTES\n"+o.notes;
  if(o.history) where+="\nEARLIER REQUESTS on this tape, oldest first (\"that\", \"again\", \"less\" point at them)\n"+o.history;
  return msgs("edit",system,"SONG\n"+o.overview+where+"\n"+chordTable(o.song)+"\n\n"+language(o.text)+"\nREQUEST: "+(o.text||"")+
    (o.answer ? "\nYou asked: "+o.answer.ask+"\nThe user answered: "+o.answer.text+"\nDo not ask again." : ""));
}

/* A score is transcribed, not arranged: the local score reader turns this one object into the new tape. */
function score(o){
  o=o||{};
  var system=[
"You transcribe a music score into Tape4's notation. Read any notation: numbered jianpu, staff notation, or chord-over-lyrics text.",
"Do not arrange, embellish, or transpose the music.",
"",
JSON_ONLY,
'Format: {"title":"...","key":"D","capo":2,"meter":"4/4","bpm":null,"bars":[{"chords":["F","G7"],"beats":["3532","1","6,5,","0"]}]}',
"",
"Rules:",
"- key is the written 1= key (or the score's written key for staff notation), as a note name with optional m for minor: e.g. G, Bb or F#m. Never write a key as 'C major'. Keep it exactly as written. capo is the written fret, 0 if none. Never transpose; capo is applied locally.",
"- Chinese guitar 弹唱谱 layout: the top line 1=G 4/4 is the shape key and meter; a note like 原调B，变调夹第4品 gives capo 4. Each system has chord diagrams on top, a six-line TAB staff in the middle, and the jianpu line with lyrics at the bottom. Numbers on the TAB lines are fret numbers: never read them as melody; read only the jianpu line.",
"- Underlines under jianpu digits mark eighths (one line) and sixteenths (two lines); use them to split each beat. A dot to the RIGHT of a digit (1·) is a rhythm dot; a dot ABOVE or BELOW a digit is an octave mark. Octave dots are small; a low dot often sits right under the underlines and looks like part of them. Check above and below every single digit.",
"- Self-check before answering: read each phrase's pitches in order; a jump of more than an octave that comes straight back (high then low again) almost always means a missed or extra octave dot: look again at that note.",
"- One entry in bars per bar in playing order. Expand repeat signs, 1./2. endings, and D.S. into the real playing order.",
"- chords are the 1 or 2 chord names printed for each bar, unchanged (e.g. Em7, Asus2/F#). If a chord carries over with no new name, repeat it.",
"- No chord names printed, but an accompaniment staff (a piano's left hand, a bass clef staff under the melody): name the chord that staff plays in each bar, 1 or 2 per bar, as a plain chord name in the written key (e.g. Cm, Ab, Bb7, Eb/G for a bass note that is not the root). Read the lowest notes and the broken-chord notes together; a passing note is not a new chord. Read the melody from the top staff only.",
"- Use [] for chords only when the bar has neither printed chord names nor an accompaniment staff.",
"- beats has exactly four strings per bar, one per 4/4 beat. Use 1, 2, 3 or 4 note tokens in each beat; they split it equally: 1 is a quarter, 12 two eighths, 123 an eighth-note triplet (only where the score marks a 3 over three notes), 1234 four sixteenths. A chord-only sheet writes [\"0\",\"0\",\"0\",\"0\"] for beats.",
"- beats are the melody only; do not write lyrics or tablature numbers. Tokens: notes 0-7 (0 is rest); # or b before the digit. Octave marks are absolute: a plain digit is the middle octave, ' after the digit means dot above (one octave up), and , means dot below (one octave down); marks may repeat, e.g. 5, or 1'. A lone - holds the previous note for a beat. A dot after a note dots its length (1.5 is dotted eighth then sixteenth). A slur is NOT a tie: use ~ only for a tie between equal notes.",
"- The meter must be 4/4. Do not invent beats, lyrics or a title, nor chords where nothing is played under the melody; use null for an unknown bpm and an empty title if unreadable.",
"- Output the one JSON object only."
  ];
  var note=String(o.note==null?"":o.note).trim();
  /* The user's own notes (decisions.md section 73). The model only turns them into fields; the local reader does the
     arithmetic and the picking, so a plain model gets a capo or a broken chord right. With no notes, nothing here is sent
     and the request is the same as before. */
  if(note) system=system.concat([
"",
"The user wrote NOTES about this score. Follow them; they win over the rules above where the two differ. Put what they ask into these optional fields, and leave the notes and lyrics out of every other field:",
"- capo: a capo fret the notes name (\"capo 3\", \"夹 3 品\") when the score does not print one. Still never transpose a note yourself.",
"- shift: semitones the notes ask to move the whole song, -12 to 12 (\"up 2 semitones\" is 2, \"down a whole tone\" is -2). Only for a transpose the notes ask for that is not a capo. Default 0.",
"- accomp: \"arpeggio\" when the notes ask for broken chords or for following the TAB's picking instead of strummed or block chords; otherwise \"block\". Still write the chord names as usual.",
"- pick: with accomp \"arpeggio\", the picking pattern of one 4/4 bar as 8 characters, one per eighth note: R the bass string (the root, or the bass of a slash chord), 5 the fifth, 8 the root an octave up, 3 the third above that octave, - lets the last note ring. Read it from the TAB's fret numbers by string if the score has one (lowest sounding string R, then up); e.g. R5838583. null if you cannot read it.",
"- Anything else the notes say (which pages or bars to read, which staff holds the melody) changes how you read; it adds no field."
  ]);
  system=system.join("\n");
  var user;
  if(Array.isArray(o.images)&&o.images.length){
    user=[{type:"text",text:"The pictures are pages of the same score, in order. Transcribe them together.\n"+(o.text||"")+(note?"\nNOTES: "+note:"")}];
    for(var i=0;i<o.images.length;i++) user.push({type:"image_url",image_url:{url:o.images[i]}});
  } else user=String(o.text||"")+(note?"\nNOTES: "+note:"");
  return msgs("score",system,user);
}

/* The scale's own chord on each degree, named, so a model never writes "C minor" in A minor by guessing (owner's
   tape, 2026-10-30: chords Am, Cm, D7 in A minor). */
function chordTable(song){
  var S=window.LopdaSong, T=window.LopdaStudioTools, out=[], d, q, n;
  if(!S || !T || !song) return "";
  for(d=0;d<=6;d++){
    q=T.diatonicQ(song,d,"triad");
    n=S.chordName(song,d,q);
    out.push(d+" = "+(n ? n.name : "?"));
  }
  return "Chords of "+S.NAMES[song.key]+" "+song.scale+" (degree = the scale's own chord): "+out.join(", ")+
    ". A name or a q changes the chord: only do it on purpose (a colour, a borrowed chord), never to guess the scale's chord."+
    (window.LopdaStudioTheory ? " Borrowed chords that sound right in this key: "+window.LopdaStudioTheory.borrowedText(song)+
    ". Other chords off the key, and melody notes off the scale that are neither a chord tone nor a step between neighbours, are refused." : "");
}

function reject(reason){
  return "That JSON was rejected: "+reason+". Reply with the corrected JSON only.";
}

window.LopdaStudioPrompts={chordTable:chordTable, plan:plan, melody:melody, listen:listen, edit:edit, score:score, reject:reject, lang:lang};
})();
