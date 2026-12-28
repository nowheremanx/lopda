/*
 * Lo-PDA runtime: the song data of the four-track tape machine (docs/design/studio.md sections 3, 11 and 12). Pure functions,
 * no DOM, so Node tests run them: the format constants and the demo beat, a fresh song, validate (what a song from storage
 * or a file must look like), drum steps on and off, notes and rests, the pattern chain, the events the player schedules
 * (with swing), scale degrees and the example tape.
 * Copyright (c) 2026 Haowei Wu. MIT License, see LICENSE.
 */
(function(){
"use strict";

/* ---------- the format ----------
   Ticks, not seconds or step numbers: 96 per beat and 24 per 16th step, so a piano roll, a free note length or a slower
   tempo later needs no migration. A pattern is measured in 16th steps for the grid. */
var V=1, TPB=96, STEP=24, STEPS=16;

var BPM_MIN=60, BPM_MAX=140, BPM_DEFAULT=82, BPM_STEP=2;

var DRUMS=["kick","snare","hat","perc"], KITS=["chip","soft","rock","electro"], KINDS=["drum","note","chord","voice"];

/* Track ids are the keys of a pattern's notes and of the editor's state, so they are a plain slug: lower-case letters,
   digits and "-", starting with a letter. That keeps "__proto__" and friends out of plain objects used as maps. */
var TRACK_ID=/^[a-z][a-z0-9-]{0,15}$/;

/* A pattern's optional name (12.22): one capital letter, or a capital plus one digit 1-9. The shape is a 1986
   label, not a free title: it must read at two characters in a 44 px button. */
var PAT_NAME=/^[A-Z][1-9]?$/;

/* How many cells a beat is cut into (12.26): four 16ths, three eighth-note triplets or six sixteenth-note triplets.
   96 ticks a beat divide by all three, so a triplet is an exact tick and playback, MIDI and WAV need nothing new. */
var DIVS=[4,3,6];
/* what can be cut on its own: each drum, the bass and the melody. The chords keep their two half bars. */
var LANES=DRUMS.concat(["bass","melody"]);

/* a pattern is 16 steps in 1a; four bars of off-grid notes are far below this, and a broken file cannot make validate
   walk millions of notes */
var NOTES_MAX=1024;

/* "4 instruments + 1 voice" is this constant, not a rule of the format: the stored song keeps its own track list, so a
   file from another writer (or a later version) may carry other tracks. vol is the mixer's level (0-1, in tenths on
   screen) and mute its switch; a 1b-1 file without them reads as vol 1, mute off (12.14). */
var TRACKS=[
  {id:"drums", kind:"drum", vol:1, mute:false},
  {id:"bass", kind:"note", vol:1, mute:false},
  {id:"chords", kind:"chord", vol:1, mute:false},
  {id:"melody", kind:"note", vol:1, mute:false},
  {id:"voice", kind:"voice", vol:1, mute:false}
];

var SCALES={
  "minor-penta":[0,3,5,7,10],
  "major-penta":[0,2,4,7,9],
  "minor":[0,2,3,5,7,8,10],
  "major":[0,2,4,5,7,9,11],
  "dorian":[0,2,3,5,7,9,10],
  /* 12.20.8: the colours a folk tune or a film cue needs. Harmonic minor has the raised seventh (a major V, the
     Russian and East European minor); mixolydian the flat seventh (rock, folk); phrygian the flat second (flamenco,
     the darker East). Each is its own parent, so chords stack in thirds on it. */
  "harmonic-minor":[0,2,3,5,7,8,11],
  "mixolydian":[0,2,4,5,7,9,10],
  "phrygian":[0,1,3,5,7,8,10]
};

/* The seven-note scale behind each grid scale (12.5): chords are stacked in thirds of the seven-note scale, so a
   five-note pad borrows its parent. */
var PARENT={"minor-penta":"minor","major-penta":"major","minor":"minor","major":"major","dorian":"dorian",
  "harmonic-minor":"harmonic-minor","mixolydian":"mixolydian","phrygian":"phrygian"};

/* Pitch classes the way the note and chord labels write them: the sharps and flats this machine shows, not a key
   signature. */
var NAMES=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];

/* The demo beat as it reads on the 16-step grid (1-based), with the velocity of each drum row. Original, so no licence. */
var DEMO={
  kick:[1,8,11],
  snare:[5,13],
  hat:[1,3,5,7,9,11,13],
  perc:[16],
  vel:{kick:1, snare:0.9, hat:0.55, perc:0.7}
};

/* The demo's bass and chords, same 1-based grid as DEMO (12.9); the drum beat is untouched, so 1a songs play the same. */
var DEMO_BASS=[[1,0],[9,2],[11,3]], DEMO_CHORDS=[[1,0],[9,3]];

/* The example tape (12.12, rewritten after the owner's second try): a neo-soul tune in A dorian, original. Eight one-bar
   patterns make two four-bar phrases, so the song moves by phrase instead of repeating each bar: a verse (A-D: Am9 |
   D9 | Cmaj9 Bm7 | Em9 D9) and a chorus (E-H: Cmaj9 | Bm7 Em9 | Am9 F#m7b5 | D9 with a fill), played verse, verse,
   chorus, chorus, verse, chorus. Dorian's major sixth (F#) gives the i9 - IV9 sound the style leans on.
   What makes it lean rather than square: the bass lands on the next chord's root a 16th early (step 8 or 16) and
   leaves holes with rests; the melody starts off the beat and breathes; ghost snares and soft 16th hats sit under a
   heavier swing (0.62). Every number is here so the tape can be read and changed. Drum rows are 1-based steps, or
   [step, velocity] for a ghost or an accent; note rows are [step, degree] or [step, degree, velocity], with degrees of
   the grid's own scale (dorian: 0 A, 1 B, 2 C, 3 D, 4 E, 5 F#, 6 G, 7 A) for bass and melody, of the scale for chords
   (0 Am9, 1 Bm7, 2 Cmaj9, 3 D9, 4 Em9, 5 F#m7b5), and a null degree is a rest. The chords play at 0.65: a soft
   pad under the flute, and the whole tape stays below the soft clip's knee most of the time. */
var R=null;
var GROOVE={                                   /* the verse: kick 1, the "and" before 3, a push on 11; ghosts on 10 and 16 */
  kick:[1,[8,0.75],[11,0.9]], snare:[5,[10,0.22],13,[16,0.28]],
  hat:[1,[3,0.35],5,[7,0.35],[8,0.2],9,[11,0.35],13,[15,0.4]], perc:[],
  vel:{kick:0.85, snare:0.9, hat:0.5, perc:0.35}
};
var GROOVE_D={                                 /* the verse's last bar: the ghosts walk up into the next phrase */
  kick:[1,[8,0.75],[11,0.9]], snare:[5,13,[14,0.3],[15,0.4],[16,0.55]],
  hat:[1,[3,0.35],5,[7,0.35],9,[11,0.35]], perc:[], vel:GROOVE.vel
};
var GROOVE_C={                                 /* the chorus: more 16ths, a wood block answering the snare */
  kick:[1,[7,0.8],[11,0.9],[12,0.5]], snare:[[3,0.2],5,[10,0.22],13,[15,0.25]],
  hat:[1,[2,0.25],3,5,[6,0.25],7,9,[10,0.25],11,13,[14,0.25],15], perc:[[4,0.35],[12,0.35]],
  vel:{kick:0.85, snare:0.9, hat:0.45, perc:0.35}
};
var GROOVE_H={                                 /* the turnaround: a snare roll that climbs back to the top */
  kick:[1,[8,0.75]], snare:[5,[9,0.3],[11,0.35],[13,0.45],[14,0.55],[15,0.7],[16,0.85]],
  hat:[1,[3,0.35],5,[7,0.35]], perc:[], vel:GROOVE.vel
};
var DEMO_SONG={
  bpm:78, scale:"dorian", swing:0.62,
  patterns:[
    /* A  Am9 */
    {drums:GROOVE, chords:[[1,0,0.65]],
     bass:[[1,0],[3,R],[4,0,0.6],[7,4],[8,R],[11,6],[13,7],[15,6]],
     melody:[[3,4],[4,6,0.6],[6,7],[9,6],[10,R],[11,4],[13,6],[15,R]]},
    /* B  D9 */
    {drums:GROOVE, chords:[[1,3,0.65]],
     bass:[[1,3],[3,R],[4,3,0.6],[7,5],[8,R],[11,7],[13,6],[16,2]],
     melody:[[2,5],[4,4],[5,3],[7,R],[9,5],[10,6,0.6],[11,5],[12,3],[14,4],[16,R]]},
    /* C  Cmaj9 Bm7 */
    {drums:GROOVE, chords:[[1,2,0.65],[9,1,0.65]],
     bass:[[1,2],[4,R],[5,2,0.6],[7,4],[8,1],[11,R],[12,3],[14,5],[16,4]],
     melody:[[3,1],[4,2,0.6],[5,4],[7,6],[8,5],[11,3],[12,R],[13,1],[15,R]]},
    /* D  Em9 D9 */
    {drums:GROOVE_D, chords:[[1,4,0.65],[9,3,0.65]],
     bass:[[1,4],[3,R],[4,4,0.6],[6,6],[8,3],[11,R],[12,5],[14,3],[16,0]],
     melody:[[1,6],[3,5],[4,4,0.6],[6,R],[9,5],[11,4],[12,3,0.6],[13,0],[15,R]]},
    /* E  Cmaj9 */
    {drums:GROOVE_C, chords:[[1,2,0.65]],
     bass:[[1,2],[2,R],[3,2,0.5],[5,4],[7,6],[8,R],[9,2],[11,R],[12,4],[14,6],[16,1]],
     melody:[[1,6],[2,7,0.6],[4,6],[5,4],[7,R],[9,1],[11,2],[12,4,0.6],[13,6],[15,R]]},
    /* F  Bm7 Em9 */
    {drums:GROOVE_C, chords:[[1,1,0.65],[9,4,0.65]],
     bass:[[1,1],[3,R],[4,1,0.6],[7,3],[8,4],[11,R],[12,4,0.6],[14,6],[16,0]],
     melody:[[1,5],[3,3],[4,1,0.6],[6,R],[8,6],[10,5],[11,4],[13,R],[14,3,0.6],[15,4],[16,R]]},
    /* G  Am9 F#m7b5 */
    {drums:GROOVE_C, chords:[[1,0,0.65],[9,5,0.65]],
     bass:[[1,0],[3,R],[4,0,0.6],[7,2],[8,5],[11,R],[12,5,0.6],[14,2],[16,3]],
     melody:[[1,7],[3,6],[5,4],[6,6,0.6],[8,R],[9,5],[11,2],[12,0,0.6],[13,2],[15,R]]},
    /* H  D9, the fill */
    {drums:GROOVE_H, chords:[[1,3,0.65]],
     bass:[[1,3],[3,R],[5,3,0.7],[7,5],[9,7],[11,6],[13,5],[14,4],[15,3],[16,2]],
     melody:[[1,5],[3,4],[5,3],[7,R]]}
  ],
  /* verse, verse, chorus, chorus, verse, chorus: 24 bars, about 74 seconds */
  song:[0,1,2,3, 0,1,2,3, 4,5,6,7, 4,5,6,7, 0,1,2,3, 4,5,6,7]
};

/* The straight pop example (12.15): C major, 96 BPM, no swing, I-V-vi-IV. A short intro, two verses, two choruses,
   a last verse and chorus, then an outro: 64 bars, about 2 minutes 40 seconds. It is the answer to "can this machine make an
   ordinary pop backing?" - a four-piece band sketch, not a production. */
var POP_VERSE={
  kick:[1,[3,0.82]], snare:[2,4], perc:[],
  hat:[[1,0.4],[3,0.32],[5,0.4],[7,0.32],[9,0.4],[11,0.32],[13,0.4],[15,0.32]],
  vel:{kick:0.85,snare:0.85,hat:0.4,perc:0.3}
};
var POP_CHORUS={
  kick:[1,[3,0.9],[7,0.55]], snare:[2,4,[10,0.22]],
  hat:[[1,0.45],[3,0.35],[5,0.45],[7,0.35],[9,0.45],[11,0.35],[13,0.45],[15,0.35]],
  perc:[[4,0.3],[12,0.3]], vel:{kick:0.88,snare:0.88,hat:0.42,perc:0.32}
};
var POP_FILL={
  kick:[1,[3,0.9]], snare:[2,4,[10,0.2],[13,0.3],[14,0.45],[15,0.6],[16,0.75]],
  hat:[[1,0.45],[3,0.35],[5,0.45],[7,0.35],[9,0.45],[11,0.35],[13,0.45]],
  perc:[], vel:{kick:0.88,snare:0.88,hat:0.42,perc:0.32}
};
var POP_INTRO={
  kick:[1,[3,0.8]], snare:[2,4],
  hat:[[1,0.38],[3,0.3],[5,0.38],[7,0.3],[9,0.38],[11,0.3],[13,0.38],[15,0.3]],
  perc:[], vel:{kick:0.82,snare:0.82,hat:0.38,perc:0.3}
};
var POP_EMPTY_DRUMS={kick:[],snare:[],hat:[],perc:[]};
function popBass(deg,busy){
  return busy
    ? [[1,deg],[3,deg],[5,deg],[7,deg+7],[9,deg],[11,deg],[13,deg+7],[15,deg]]
    : [[1,deg],[5,deg],[9,deg],[13,deg]];
}
var POP_SONG={
  name:"白日流行", bpm:96, key:0, scale:"major", swing:0.5, tape:1,
  patterns:[
    /* A-D: verse, C G Am F */
    {drums:POP_VERSE, chords:[[1,0,0.65]], bass:popBass(0,false), melody:[[7,2],[15,4]]},
    {drums:POP_VERSE, chords:[[1,4,0.65]], bass:popBass(4,false), melody:[[7,6],[15,1]]},
    {drums:POP_VERSE, chords:[[1,5,0.65]], bass:popBass(5,false), melody:[[7,0],[15,2]]},
    {drums:POP_VERSE, chords:[[1,3,0.65]], bass:popBass(3,false), melody:[[7,5],[15,0]]},
    /* E-H: chorus, the same four chords with an eight-note bass and a hook */
    {drums:POP_CHORUS, chords:[[1,0,0.65]], bass:popBass(0,true), melody:[[3,2],[6,4],[11,2],[14,1]]},
    {drums:POP_CHORUS, chords:[[1,4,0.65]], bass:popBass(4,true), melody:[[3,6],[6,1],[11,6],[14,5]]},
    {drums:POP_CHORUS, chords:[[1,5,0.65]], bass:popBass(5,true), melody:[[3,0],[6,2],[11,0],[14,6]]},
    {drums:POP_FILL, chords:[[1,3,0.65]], bass:popBass(3,true), melody:[[3,5],[6,0],[11,5],[14,4]]},
    /* I: intro, drums and a C bass, no chords or melody */
    {drums:POP_INTRO, chords:[], bass:popBass(0,false), melody:[]},
    /* J: outro, chords and bass only */
    {drums:POP_EMPTY_DRUMS, chords:[[1,0,0.65]], bass:[[1,0],[9,0]], melody:[]}
  ],
  /* a four-bar intro, verse x4, chorus x4, verse x4, chorus x2, a four-bar outro: 64 bars, about 2:40 */
  song:[8,8,8,8, 0,1,2,3, 0,1,2,3, 0,1,2,3, 0,1,2,3, 4,5,6,7, 4,5,6,7, 4,5,6,7, 4,5,6,7,
        0,1,2,3, 0,1,2,3, 0,1,2,3, 0,1,2,3, 4,5,6,7, 4,5,6,7, 9,9,9,9]
};


var SWING_MIN=0.5, SWING_MAX=0.75, SWING_DEFAULT=0.55, TAPE_MAX=4, PATTERNS_MAX=64, SONG_MAX=96, NAME_MAX=40;

/* Which synth voice a track plays (12.6): a constant, not a song field, so a later version can revoice a track without
   migrating files. 12.12 moved the melody from the bright pluck to the flute. 12.20 lets a track carry its own optional
   `voice`; SOUND stays the default for a song that does not. */
var SOUND={bass:"bass", chords:"keys", melody:"flute"};

/* The voices each melodic track offers (12.20.1), and the kits in the mixer's cycle order (soft, chip, rock, electro).
   A voice or kit outside these lists is still a valid file shape; voiceOf and kitOf fall back to the default when the
   player meets an id this version does not know. */
var VOICE_CHOICES={
  bass:["bass","pick","sub"],
  chords:["keys","guitar","piano","organ","strings"],
  melody:["flute","square","pluck","reed","bowed"]
}, KIT_CHOICES=["soft","chip","rock","electro"];
var NOTE_VEL=0.8;
/* A "stop" on the note/chord screens is a rest: the format has no rest field, only a note that does not sound, so a rest
   is {t, len, deg:0, vel:0} and every player simply skips it (12.12). */
var REST_VEL=0;
/* The two chord cells of a bar start on step 1 and step 9 (12.5). */
var CHORD_STEPS=[0,8];

/* The chord qualities of 12.20.5: intervals in semitones above the root, and the order the keyboard lists them in.
   A note's optional `q` names one of these; a q this version does not know is kept (a later writer's) but plays as if
   it were absent, so an old tape still opens. The fourteen after "5" came with 12.31, from the chord book's list
   (registry/apps/chord-book, the ones people do play). A big chord keeps the four notes that make it what it is: the
   fifth goes first (the bass has the root anyway), then the ninth of a thirteenth, as a guitarist would leave them out. */
var QUALITIES={
  maj:[0,4,7], m:[0,3,7], "7":[0,4,7,10], maj7:[0,4,7,11], m7:[0,3,7,10],
  "9":[0,4,10,14], m9:[0,3,10,14], "6":[0,4,7,9], m6:[0,3,7,9], add9:[0,4,7,14],
  sus2:[0,2,7], sus4:[0,5,7], dim:[0,3,6], dim7:[0,3,6,9], aug:[0,4,8],
  m7b5:[0,3,6,10], "5":[0,7,12],
  "6/9":[0,4,9,14], madd9:[0,3,7,14], maj9:[0,4,11,14], m11:[0,3,10,17], "13":[0,4,10,21], m13:[0,3,10,21],
  "maj7#11":[0,4,11,18], "7sus4":[0,5,7,10], "9sus4":[0,5,10,14], mmaj7:[0,3,7,11],
  "7b9":[0,4,10,13], "7#9":[0,4,10,15], "7b5":[0,4,6,10], "7#5":[0,4,8,10]
};
/* the picker's rows of kin; read in a line they are the order everything else lists them in */
var QUALITY_GROUPS=[
  {id:"triad", list:["maj","m","5","sus2","sus4","dim","aug"]},
  {id:"six", list:["6","m6","6/9","add9","madd9"]},
  {id:"seven", list:["7","maj7","m7","m7b5","dim7","mmaj7","7sus4"]},
  {id:"nine", list:["9","maj9","m9","9sus4","m11","13","m13","maj7#11"]},
  {id:"alt", list:["7b9","7#9","7b5","7#5"]}
];
var QUALITY_ORDER=QUALITY_GROUPS.reduce(function(all,g){ return all.concat(g.list); },[]);
/* the qualities whose roman numeral is written in lower case */
var LOWER_QUALITIES={m:true, m7:true, m9:true, m6:true, dim:true, dim7:true, m7b5:true, madd9:true, m11:true, m13:true, mmaj7:true};
/* how a quality is written after a root, where that is not its id */
var QUALITY_SHOW={maj:"", mmaj7:"m(maj7)"};
/* other ways people write the same chord, after readQuality has evened out the signs */
var QUALITY_ALIASES={"":"maj", M:"maj", major:"maj", min:"m", minor:"m", "-":"m", M7:"maj7", "7M":"maj7", M9:"maj9", min7:"m7", "-7":"m7",
  "69":"6/9", "6add9":"6/9", "maj6/9":"6/9", maj69:"6/9", M6:"6", maj6:"6", add2:"add9", "2":"sus2", sus:"sus4", "4":"sus4",
  sus4add9:"9sus4", "7sus":"7sus4", "9sus":"9sus4", "11":"9sus4", o:"dim", o7:"dim7", "+":"aug", "+7":"7#5", "7+":"7#5", aug7:"7#5",
  "7aug":"7#5", "7alt":"7#9", mM7:"mmaj7", mmaj:"mmaj7", mMaj7:"mmaj7", madd2:"madd9", "maj9#11":"maj7#11", "M7#11":"maj7#11", maj13:"maj9", "7-9":"7b9",
  "m7-5":"m7b5", "7-5":"7b5", "7+5":"7#5", "7+9":"7#9", "13sus4":"9sus4"};

function knownQ(q){ return typeof q==="string" && Object.prototype.hasOwnProperty.call(QUALITIES,q); }
function accOf(acc){ return acc===-1 || acc===1 ? acc : 0; }

/* ---------- small checks and a copy ---------- */
/* a plain object, not an array, a Date or a boxed primitive: the song is JSON-shaped data */
function plain(x){ return !!x && typeof x==="object" && Object.prototype.toString.call(x)==="[object Object]"; }
function int(n){ return typeof n==="number" && isFinite(n) && Math.floor(n)===n; }
function num(n){ return typeof n==="number" && isFinite(n); }

/* validate hands back a copy, and toggle copies the song before touching it: the editor must never edit the document
   it loaded by accident, and unknown fields from a newer minor writer have to survive a load and a save. */
function clone(x){
  var i, k, out;
  if(Array.isArray(x)){
    out=[];
    for(i=0;i<x.length;i++) out.push(clone(x[i]));
    return out;
  }
  if(x && typeof x==="object"){
    out={};
    for(k in x) if(Object.prototype.hasOwnProperty.call(x,k)) out[k]=clone(x[k]);
    return out;
  }
  return x;
}

/* the drum list is stable: by time, then by the row of the drum, so the grid reads straight down and a removed and
   re-added hit comes back where it was */
function order(a,b){
  var d=a.t-b.t;
  return d || DRUMS.indexOf(a.key)-DRUMS.indexOf(b.key);
}

/* a drum row set (a kit's DEMO shape) as notes, sorted by the grid */
function drumNotes(spec){
  var out=[];
  for(var i=0;i<DRUMS.length;i++){
    var drum=DRUMS[i], steps=spec[drum], vel=(spec.vel&&spec.vel[drum]!=null)?spec.vel[drum]:DEMO.vel[drum];
    for(var j=0;j<steps.length;j++){
      /* a bare step plays at the row's velocity; [step, vel] is a ghost note or an accent */
      var hit=steps[j], step=Array.isArray(hit)?hit[0]:hit, v=Array.isArray(hit)?hit[1]:vel;
      out.push({t:(step-1)*STEP, len:STEP, key:drum, vel:v});
    }
  }
  out.sort(order);
  return out;
}

/* the DEMO steps as notes, sorted once at load */
function demoNames(){ return drumNotes(DEMO); }

/* ---------- a fresh song ---------- */
/* The demo's note tracks: [step, degree] pairs run through the same tie the editor uses, so a fresh song already holds
   the lengths the editor would compute. */
function demoTrack(pairs){
  var out=[];
  for(var i=0;i<pairs.length;i++){
    var rest=pairs[i][1]==null;
    out.push({t:(pairs[i][0]-1)*STEP, len:STEP, deg:rest?0:pairs[i][1],
      vel:rest?REST_VEL:(pairs[i][2]!=null?pairs[i][2]:NOTE_VEL)});
  }
  return tie(out, STEPS*STEP);
}

/* "A note sounds until the next note" (12.4): sort first, then every len is the distance to the next start, the last
   one reaching the end of the pattern. Every add, remove or pitch change on a note or chord track ends here. */
function tie(list,end){
  list.sort(function(a,b){ return a.t-b.t; });
  for(var i=0;i<list.length;i++) list[i].len=(i+1<list.length?list[i+1].t:end)-list[i].t;
  return list;
}

function newSong(now){
  var tracks=[];
  for(var i=0;i<TRACKS.length;i++) tracks.push({id:TRACKS[i].id, kind:TRACKS[i].kind, vol:TRACKS[i].vol, mute:TRACKS[i].mute});
  return {
    v:V, name:"", folder:"", bpm:BPM_DEFAULT, key:9, scale:"minor-penta", swing:SWING_DEFAULT, tape:2, kit:"soft",
    tracks:tracks,
    patterns:[{len:STEPS, notes:{drums:demoNames(), bass:demoTrack(DEMO_BASS), chords:demoTrack(DEMO_CHORDS), melody:[]}}],
    song:[0], clips:[], updated:now||0
  };
}

/* The example tape in the menu (12.12): newSong's key and soft kit with DEMO_SONG's tempo, scale and swing, its eight
   patterns and its chain. A fresh song and the example are separate: "new tape" stays the single demo bar. */
function demoSong(now){
  var song=newSong(now), i, d;
  song.bpm=DEMO_SONG.bpm; song.scale=DEMO_SONG.scale; song.swing=DEMO_SONG.swing;
  song.patterns=[];
  for(i=0;i<DEMO_SONG.patterns.length;i++){
    d=DEMO_SONG.patterns[i];
    song.patterns.push({len:STEPS, notes:{drums:drumNotes(d.drums), bass:demoTrack(d.bass),
      chords:demoTrack(d.chords), melody:demoTrack(d.melody)}, part:i<4 ? "verse" : "chorus"});
  }
  song.song=DEMO_SONG.song.slice();
  return song;
}

/* The straight pop example (12.15): popSong() and demoSong() share the builder; only the notes and the settings differ. */
function popSong(now){
  var song=newSong(now), i, d;
  song.name=POP_SONG.name; song.bpm=POP_SONG.bpm; song.key=POP_SONG.key; song.scale=POP_SONG.scale;
  song.swing=POP_SONG.swing; song.tape=POP_SONG.tape; song.kit="soft";
  song.patterns=[];
  for(i=0;i<POP_SONG.patterns.length;i++){
    d=POP_SONG.patterns[i];
    song.patterns.push({len:STEPS, notes:{drums:drumNotes(d.drums), bass:demoTrack(d.bass),
      chords:demoTrack(d.chords), melody:demoTrack(d.melody)}});
  }
  song.song=POP_SONG.song.slice();
  return song;
}

/* ---------- a compact draft, for the AI and for templates (12.16) ----------
   A full v1 song is verbose: every note needs t and len in ticks, and a model is likely to get the ties wrong. A draft
   names steps (0-15), degrees and velocities instead; this turns it into the stored format, ties every note track and
   runs the same validate() as storage. It is also the shape the built-in templates use. */
function fromDraft(draft,now){
  if(!plain(draft)) return {error:"draft"};
  var song=newSong(now), i, j, d, p, list, hit, e, tr, tracks, m;
  song.name=typeof draft.name==="string" ? draft.name : "AI 磁带";
  if(typeof draft.bpm!=="undefined") song.bpm=draft.bpm;
  if(typeof draft.key!=="undefined") song.key=draft.key;
  if(typeof draft.scale!=="undefined") song.scale=draft.scale;
  if(typeof draft.swing!=="undefined") song.swing=draft.swing;
  if(typeof draft.tape!=="undefined") song.tape=draft.tape;
  if(typeof draft.kit!=="undefined") song.kit=draft.kit;
  if(!Array.isArray(draft.patterns) || draft.patterns.length<1 || draft.patterns.length>PATTERNS_MAX) return {error:"draft"};
  song.patterns=[];
  for(i=0;i<draft.patterns.length;i++){
    d=draft.patterns[i];
    if(!plain(d)) return {error:"draft"};
    p={len:STEPS, notes:{drums:[], bass:[], chords:[], melody:[]}};
    list=[];
    if(d.drums!=null){
      if(!Array.isArray(d.drums) || d.drums.length>64) return {error:"draft"};
      for(j=0;j<d.drums.length;j++){
        e=d.drums[j];
        if(!Array.isArray(e) || e.length<2 || !int(e[0]) || e[0]<0 || e[0]>=STEPS || DRUMS.indexOf(e[1])<0) return {error:"draft"};
        hit={t:e[0]*STEP, len:STEP, key:e[1], vel:e.length>2?e[2]:1};
        if(!num(hit.vel) || hit.vel<0 || hit.vel>1) return {error:"draft"};
        list.push(hit);
      }
      list.sort(order);
      p.notes.drums=list;
    }
    for(m=0;m<3;m++){
      var track=["bass","chords","melody"][m], src=d[track];
      list=[];
      if(src!=null){
        if(!Array.isArray(src) || src.length>64) return {error:"draft"};
        for(j=0;j<src.length;j++){
          e=src[j];
          if(!Array.isArray(e) || e.length<2 || !int(e[0]) || e[0]<0 || e[0]>=STEPS || !int(e[1])) return {error:"draft"};
          if(track==="chords" && (e[1]<0 || e[1]>5)) return {error:"draft"};
          hit={t:e[0]*STEP, len:STEP, deg:e[1], vel:e.length>2?e[2]:NOTE_VEL};
          if(!num(hit.vel) || hit.vel<0 || hit.vel>1) return {error:"draft"};
          list.push(hit);
        }
        tie(list,STEPS*STEP);
      }
      p.notes[track]=list;
    }
    song.patterns.push(p);
  }
  if(draft.song!=null){
    if(!Array.isArray(draft.song) || draft.song.length<1 || draft.song.length>SONG_MAX) return {error:"draft"};
    song.song=draft.song.slice();
  } else {
    song.song=[];
    for(i=0;i<song.patterns.length;i++) song.song.push(i);
  }
  if(draft.tracks!=null){
    var mix=null;
    if(Array.isArray(draft.tracks)){
      mix={};
      for(i=0;i<draft.tracks.length;i++){
        if(!plain(draft.tracks[i]) || typeof draft.tracks[i].id!=="string") return {error:"draft"};
        mix[draft.tracks[i].id]=draft.tracks[i];
      }
    } else if(plain(draft.tracks)) mix=draft.tracks;
    else return {error:"draft"};
    for(i=0;i<song.tracks.length;i++){
      tr=song.tracks[i];
      tracks=mix[tr.id];
      if(tracks==null) continue;
      if(!plain(tracks)) return {error:"draft"};
      if(typeof tracks.vol!=="undefined"){
        if(!num(tracks.vol) || tracks.vol<0 || tracks.vol>1) return {error:"draft"};
        tr.vol=Math.round(tracks.vol*10)/10;
      }
      if(typeof tracks.mute!=="undefined"){
        if(typeof tracks.mute!=="boolean") return {error:"draft"};
        tr.mute=tracks.mute;
      }
    }
  }
  return validate(song);
}

/* ---------- validate: the one gate between storage / a file and the editor ----------
   A too-new file is refused as too new before its fields are judged: the fields we do not know may be the ones that
   changed, and reporting "broken" would invite a silent overwrite. Same rule as the backup.
   A document that blows the stack (a 20 000-deep unknown field) or throws from a getter is refused rather than allowed
   to take the editor down: to us it is a document we cannot read, which is "type". */
function validate(x){
  try { return check(x); }
  catch(e){ return {error:"type"}; }
}

function check(x){
  if(!plain(x)) return {error:"type"};
  if(int(x.v) && x.v>V) return {error:"newer"};
  if(!int(x.v) || x.v<1) return {error:"version"};

  if(!num(x.bpm) || x.bpm<BPM_MIN || x.bpm>BPM_MAX) return {error:"bpm"};
  if(!int(x.key) || x.key<0 || x.key>11) return {error:"key"};
  if(!Object.prototype.hasOwnProperty.call(SCALES,x.scale)) return {error:"scale"};
  if(!num(x.swing) || x.swing<SWING_MIN || x.swing>SWING_MAX) return {error:"swing"};
  if(!int(x.tape) || x.tape<0 || x.tape>TAPE_MAX) return {error:"tape"};
  /* a kit id is only checked for shape (12.20.1): a newer version's kit opens normally and plays as soft */
  if(typeof x.kit!=="string" || !TRACK_ID.test(x.kit)) return {error:"kit"};

  var i, j, tr, note, list, keys, owner, max, k;
  if(!Array.isArray(x.tracks) || x.tracks.length<1 || x.tracks.length>8) return {error:"tracks"};
  /* ids are the keys of a pattern's notes; "$" keeps even an allowed "constructor" a harmless map key */
  var byId={};
  for(i=0;i<x.tracks.length;i++){
    tr=x.tracks[i];
    if(!plain(tr) || typeof tr.id!=="string" || !TRACK_ID.test(tr.id)) return {error:"tracks"};
    if(KINDS.indexOf(tr.kind)<0) return {error:"tracks"};
    if(typeof tr.voice!=="undefined" && (typeof tr.voice!=="string" || !TRACK_ID.test(tr.voice))) return {error:"voice"};
    if(typeof tr.vol!=="undefined" && (!num(tr.vol) || tr.vol<0 || tr.vol>1)) return {error:"tracks"};
    if(typeof tr.mute!=="undefined" && typeof tr.mute!=="boolean") return {error:"tracks"};
    if(Object.prototype.hasOwnProperty.call(byId,"$"+tr.id)) return {error:"tracks"};
    byId["$"+tr.id]=tr;
  }

  if(!Array.isArray(x.patterns) || x.patterns.length<1 || x.patterns.length>PATTERNS_MAX) return {error:"patterns"};
  /* the names a listener sees: a pattern's own valid name, else its default letter. They must be unique, so a
     renamed pattern cannot hide another one (12.22). A tape with no name fields passes exactly as before. */
  var names={};
  for(i=0;i<x.patterns.length;i++){
    var p=x.patterns[i];
    if(!plain(p) || !int(p.len) || p.len<1 || p.len>64 || !plain(p.notes)) return {error:"patterns"};
    if(typeof p.name!=="undefined" && (typeof p.name!=="string" || !PAT_NAME.test(p.name))) return {error:"patterns"};
    var effective=patName(x,i);
    if(Object.prototype.hasOwnProperty.call(names,"$"+effective)) return {error:"patterns"};
    names["$"+effective]=true;
    if(typeof p.div!=="undefined" && !divShape(p.div)) return {error:"patterns"};
    /* a part this version does not know (a later one's) is kept and shown as none */
    if(typeof p.part!=="undefined" && (typeof p.part!=="string" || p.part.length>12)) return {error:"patterns"};
    max=p.len*STEP;
    keys=Object.keys(p.notes);
    for(j=0;j<keys.length;j++){
      k=keys[j];
      owner=byId["$"+k];
      /* a voice track holds clips, not notes; a notes key with no track is a song this build cannot play */
      if(!owner || owner.kind==="voice") return {error:"notes"};
      list=p.notes[k];
      if(!Array.isArray(list) || list.length>NOTES_MAX) return {error:"notes"};
      for(var n=0;n<list.length;n++){
        note=list[n];
        if(!plain(note) || !int(note.t) || note.t<0 || note.t>=max ||
           !int(note.len) || note.len<1 || note.len>max ||
           !num(note.vel) || note.vel<0 || note.vel>1) return {error:"notes"};
        if(owner.kind==="drum"){
          if(DRUMS.indexOf(note.key)<0) return {error:"notes"};
          if(typeof note.acc!=="undefined" || typeof note.gate!=="undefined" ||
             typeof note.orn!=="undefined" || typeof note.q!=="undefined") return {error:"notes"};
        } else if(owner.kind==="chord"){
          if(!int(note.deg) || note.deg<-32 || note.deg>32) return {error:"notes"};
          if(note.vel===REST_VEL){
            /* a rest has no pitch or decoration of its own */
            if(typeof note.acc!=="undefined" || typeof note.gate!=="undefined" ||
               typeof note.orn!=="undefined" || typeof note.q!=="undefined") return {error:"notes"};
          } else {
            if(typeof note.acc!=="undefined" && note.acc!==-1 && note.acc!==1) return {error:"notes"};
            /* a q this version does not know is a later writer's: valid, and treated as absent */
            if(typeof note.q!=="undefined" && typeof note.q!=="string") return {error:"notes"};
            if(typeof note.gate!=="undefined" || typeof note.orn!=="undefined") return {error:"notes"};
          }
        } else {
          if(!int(note.deg) || note.deg<-32 || note.deg>32) return {error:"notes"};
          if(note.vel===REST_VEL){
            if(typeof note.acc!=="undefined" || typeof note.gate!=="undefined" ||
               typeof note.orn!=="undefined" || typeof note.q!=="undefined") return {error:"notes"};
          } else {
            if(typeof note.acc!=="undefined" && note.acc!==-1 && note.acc!==1) return {error:"notes"};
            if(typeof note.gate!=="undefined" && (!num(note.gate) || note.gate<0.1 || note.gate>1)) return {error:"notes"};
            if(typeof note.orn!=="undefined"){
              if(note.orn!=="slide" && note.orn!=="vib") return {error:"notes"};
              if(note.orn==="vib" && owner.id==="bass") return {error:"notes"};
            }
            if(typeof note.q!=="undefined") return {error:"notes"};
          }
        }
      }
    }
  }

  if(!Array.isArray(x.song) || x.song.length<1 || x.song.length>SONG_MAX) return {error:"song"};
  for(i=0;i<x.song.length;i++) if(!int(x.song[i]) || x.song[i]<0 || x.song[i]>=x.patterns.length) return {error:"song"};
  if(!Array.isArray(x.clips)) return {error:"clips"};
  /* code points, not UTF-16 units; the length check first keeps a huge string from being copied into an array */
  if(typeof x.name!=="string" || x.name.length>NAME_MAX*2 || Array.from(x.name).length>NAME_MAX) return {error:"name"};
  if(typeof x.folder!=="undefined" && (typeof x.folder!=="string" || x.folder.length>NAME_MAX*2 || Array.from(x.folder).length>NAME_MAX)) return {error:"folder"};
  if(typeof x.template!=="undefined" && (typeof x.template!=="string" || x.template.length>NAME_MAX*2 || Array.from(x.template).length>NAME_MAX)) return {error:"template"};
  if(!num(x.updated) || x.updated<0) return {error:"updated"};

  return {song:mixDefaults(clone(x))};
}

/* A 1b-1 tape has no mixer fields. They are additive inside v 1, so an old song reads with every track at full volume
   and unmuted; validate fills them in, and every save from then on carries them (12.14). */
function mixDefaults(song){
  var tracks=song && song.tracks, i, tr;
  if(!Array.isArray(tracks)) return song;
  for(i=0;i<tracks.length;i++){
    tr=tracks[i];
    if(typeof tr.vol==="undefined") tr.vol=1;
    if(typeof tr.mute==="undefined") tr.mute=false;
  }
  if(typeof song.folder==="undefined") song.folder="";
  return song;
}

/* ---------- beats cut in three (12.26) ----------
   pattern.div is optional: {lane:[4,3,4,6]}, one number a beat, only for lanes that have a beat not cut in four. A
   note's place is still its tick, so the field only says how many cells to draw; a lane whose notes sit on triplets
   needs no field at all (the AI's notes, a tape from elsewhere). A number this version does not know, from a later one,
   reads as four. A runtime from before 12.26 opens such a tape and plays it; it only cannot draw the triplets. */
function divShape(d){
  if(!plain(d)) return false;
  var keys=Object.keys(d), i, j, list;
  for(i=0;i<keys.length;i++){
    list=d[keys[i]];
    if(!TRACK_ID.test(keys[i]) || !Array.isArray(list) || list.length>16) return false;
    for(j=0;j<list.length;j++) if(!int(list[j]) || list[j]<1 || list[j]>96) return false;
  }
  return true;
}

function laneNotes(pat,lane){
  var drum=DRUMS.indexOf(lane)>=0, list=pat && plain(pat.notes) && pat.notes[drum ? "drums" : lane], out=[], i;
  if(!Array.isArray(list)) return out;
  for(i=0;i<list.length;i++) if(list[i] && (!drum || list[i].key===lane)) out.push(list[i]);
  return out;
}

function beatNotes(song,p,lane,beat){
  return clone(laneNotes(song && song.patterns && song.patterns[p],lane).filter(function(n){ return Math.floor(n.t/TPB)===beat; }));
}

/* The cells of one beat in one lane: what the pattern says, unless a note there would fall between the cells; then the
   cut that shows the most of them, so a note that sounds can always be seen when any cut can show it. */
function divOf(song,p,lane,beat){
  var pat=song && song.patterns && song.patterns[p], own=pat && plain(pat.div) && pat.div[lane], want=4, best, bestN=-1, i, j, n, d;
  if(!pat || LANES.indexOf(lane)<0) return 4;
  if(Array.isArray(own) && DIVS.indexOf(own[beat])>=0) want=own[beat];
  var at=[], all=laneNotes(pat,lane);
  for(i=0;i<all.length;i++) if(Math.floor(all[i].t/TPB)===beat) at.push(all[i].t%TPB);
  best=want;
  for(i=-1;i<DIVS.length;i++){
    d=i<0 ? want : DIVS[i];
    n=0;
    for(j=0;j<at.length;j++) if(at[j]%(TPB/d)===0) n++;
    if(n>bestN){ best=d; bestN=n; }
  }
  return best;
}

/* Every cell of a lane in order: {t, beat, i, div}. Without triplets this is the 16 steps. */
function cells(song,p,lane){
  var pat=song && song.patterns && song.patterns[p], len=pat && int(pat.len) && pat.len>=1 ? pat.len : STEPS, out=[], b, i, d, t;
  for(b=0;b*4<len;b++){
    d=divOf(song,p,lane,b);
    for(i=0;i<d;i++){
      t=b*TPB+i*TPB/d;
      if(t<len*STEP) out.push({t:t, beat:b, i:i, div:d});
    }
  }
  return out;
}

/* Cut one beat of one lane in 4, 3 or 6. Its notes move to the nearest new cell; where two meet, the louder stays.
   from (optional) is the beat's notes to start from instead of the ones there now: a key that goes round 4, 3, 6, 4 always
   starts from the notes it found, so coming back to 4 gives back exactly what was there. */
function setDiv(song,p,lane,beat,div,from){
  var out=clone(song), was, pat, list, drum, i, n, t, at={}, keep=[], beats, own;
  if(!plain(out) || LANES.indexOf(lane)<0 || DIVS.indexOf(div)<0 || !int(p) || p<0 || p>=PATTERNS_MAX || !int(beat) || beat<0) return out;
  out=ensureInto(out,p);
  pat=out.patterns[p];
  if(!plain(pat) || !int(pat.len) || beat*4>=pat.len) return out;
  beats=Math.ceil(pat.len/4);
  drum=DRUMS.indexOf(lane)>=0;
  was=[];
  for(i=0;i<beats;i++) was.push(i===beat ? div : divOf(out,p,lane,i));
  list=plain(pat.notes) && pat.notes[drum ? "drums" : lane];
  if(Array.isArray(list)){
    if(Array.isArray(from)){
      for(i=list.length-1;i>=0;i--) if(list[i] && (!drum || list[i].key===lane) && Math.floor(list[i].t/TPB)===beat) list.splice(i,1);
      for(i=0;i<from.length;i++) list.push(clone(from[i]));
    }
    for(i=0;i<list.length;i++){
      n=list[i];
      if(!n || (drum && n.key!==lane) || Math.floor(n.t/TPB)!==beat){ keep.push(n); continue; }
      t=Math.min(div-1,Math.round((n.t%TPB)*div/TPB))*TPB/div+beat*TPB;
      if(at["$"+t]){ if(n.vel>at["$"+t].vel) copyOver(at["$"+t],n,t); continue; }
      n.t=t;
      at["$"+t]=n;
      keep.push(n);
    }
    list.length=0;
    for(i=0;i<keep.length;i++) list.push(keep[i]);
    if(drum) list.sort(order);
    else tie(list,pat.len*STEP);
  }
  own=false;
  for(i=0;i<beats;i++) if(was[i]!==4) own=true;
  if(own){ if(!plain(pat.div)) pat.div={}; pat.div[lane]=was; }
  else dropDiv(pat,[lane]);
  return out;
}
function copyOver(to,from,t){
  var k;
  for(k in to) if(Object.prototype.hasOwnProperty.call(to,k)) delete to[k];
  for(k in from) if(Object.prototype.hasOwnProperty.call(from,k)) to[k]=from[k];
  to.t=t;
}
function dropDiv(pat,lanes){
  if(!plain(pat.div)) return;
  for(var i=0;i<lanes.length;i++) delete pat.div[lanes[i]];
  if(!Object.keys(pat.div).length) delete pat.div;
}

/* A step number as the AI writes it: 0-15 for the 16ths, and a third of a beat with two decimals (5.33 and 6.67 are the
   second and third eighth-note triplets of beat 2; 4.67 is a sixteenth-note triplet). stepTick gives the exact tick, or
   null when the number is on no cell; tickStep is the way back. */
function stepTick(step){
  if(!num(step) || step<0 || step>=STEPS) return null;
  if(int(step)) return step*STEP;
  var third=TPB/6, k=Math.round(step*STEP/third)*third;
  return Math.abs(step*STEP-k)<=3 && k<STEPS*STEP ? k : null;
}
function tickStep(t){ return t%STEP===0 ? t/STEP : Math.round(t/STEP*100)/100; }

/* "" when every beat can be drawn; else the first beat whose notes need two cuts at once, in words the AI can act on. */
function mixedBeat(song,p){
  var pat=song && song.patterns && song.patterns[p], i, b, d, all, j;
  if(!pat) return "";
  for(i=0;i<LANES.length;i++){
    all=laneNotes(pat,LANES[i]);
    for(j=0;j<all.length;j++){
      b=Math.floor(all[j].t/TPB); d=divOf(song,p,LANES[i],b);
      if((all[j].t%TPB)%(TPB/d)!==0) return LANES[i]+" beat "+(b+1)+" mixes 16ths and triplets; use one or the other within a beat";
    }
  }
  return "";
}

/* ---------- the drum grid ---------- */
function has(song,p,track,key,step){ return hasAt(song,p,track,key,step*STEP); }
function hasAt(song,p,track,key,at){
  var pat=song && song.patterns && song.patterns[p];
  var list=pat && pat.notes && pat.notes[track];
  if(!Array.isArray(list)) return false;
  for(var i=0;i<list.length;i++) if(list[i] && list[i].key===key && list[i].t===at) return true;
  return false;
}

function toggle(song,p,track,key,step,vel){ return toggleAt(song,p,track,key,step*STEP,vel); }
function toggleAt(song,p,track,key,at,vel){
  var out=clone(song);
  var pat=out && out.patterns && out.patterns[p];
  if(!pat) return out;
  if(!plain(pat.notes)) pat.notes={};
  var list=pat.notes[track];
  if(!Array.isArray(list)) list=pat.notes[track]=[];
  var i;
  for(i=0;i<list.length;i++) if(list[i] && list[i].key===key && list[i].t===at) break;
  if(i<list.length) list.splice(i,1);
  else {
    list.push({t:at, len:at%STEP ? TPB/6 : STEP, key:key, vel:vel==null?1:vel});
    list.sort(order);
  }
  return out;
}

/* An explicit drum hit on or off, for the AI's edits and the editor: toggle() is the tap, this is "set it to this".
   A hit is one cell long, like the grid's (a sixteenth-note triplet off the 16ths); step may be a triplet's (stepTick). vel lets a ghost note be written. */
function setDrum(song,p,drum,step,on,vel){
  var out=clone(song);
  if(!plain(out) || DRUMS.indexOf(drum)<0 || !int(p) || p<0 || p>=PATTERNS_MAX || stepTick(step)===null) return out;
  var pat=out.patterns && out.patterns[p];
  if(pat && (!plain(pat) || !int(pat.len) || pat.len<1)) return out;
  var v=vel==null ? 1 : vel;
  if(!num(v) || v<0 || v>1) return out;
  out=ensureInto(out,p);
  pat=out.patterns[p];
  if(!plain(pat.notes)) pat.notes={};
  var list=pat.notes.drums;
  if(!Array.isArray(list)) list=pat.notes.drums=[];
  var at=stepTick(step), i;
  for(i=0;i<list.length;i++) if(list[i] && list[i].key===drum && list[i].t===at) break;
  if(on===false){
    if(i<list.length) list.splice(i,1);
  } else {
    if(i<list.length) list[i].vel=v;
    else { list.push({t:at, len:at%STEP ? TPB/6 : STEP, key:drum, vel:v}); list.sort(order); }
  }
  return out;
}

/* ---------- scheduling ---------- */
/* Swing: the second 16th of each pair (step index odd) is pushed later by (swing - 0.5) * 2 * STEP ticks; the first keeps
   its place. That is the whole formula; the default 0.55 delays an odd step by 2.4 of its 24 ticks. A triplet is a swing
   of its own and is never pushed (12.26). */
function swingTicks(swing){
  return (swing-0.5)*2*STEP;
}
function swung(t){ return Math.floor(t/STEP)%2===1 && !(t%(TPB/6)===0 && t%(TPB/2)!==0); }

/* The optional note fields of 12.20.5 travel with the event. An unknown q is a later writer's and is left out, so it
   is absent to the player, chordNotes and chordName exactly as validate makes it absent. */
function copyNoteExtra(e,note){
  if(typeof note.acc!=="undefined") e.acc=note.acc;
  if(typeof note.gate!=="undefined") e.gate=note.gate;
  if(typeof note.orn!=="undefined") e.orn=note.orn;
  if(knownQ(note.q)) e.q=note.q;
  return e;
}

/* Events are in loop time, not pattern time: loop n places a pattern tick t at n * patternTicks + t + swing, with
   patternTicks = len * STEP. The player keeps one clock across loops, so a range can start mid-loop, span any number of
   loops, or be empty. Voice tracks (and tracks a later version muted) make no notes. */
function events(song,p,fromTick,toTick){
  var out=[];
  if(!(toTick>fromTick)) return out;
  var pat=song && song.patterns && song.patterns[p];
  if(!pat || !int(pat.len) || pat.len<1 || !plain(pat.notes)) return out;
  var P=pat.len*STEP, off=swingTicks(song.swing);
  var tracks=song.tracks || [], place={}, i;
  for(i=0;i<tracks.length;i++) place["$"+tracks[i].id]=i;

  var first=Math.floor(fromTick/P), last=Math.floor(toTick/P);
  /* one loop back too: an off-grid odd step (t up to P-1) swung by 0.75 can land in the next loop, so a range that
     starts there must still see it. Its earlier events are below fromTick and are dropped by the test below. */
  for(var loop=first-1;loop<=last;loop++){
    var base=loop*P;
    for(i=0;i<tracks.length;i++){
      var tr=tracks[i];
      if(tr.kind==="voice" || tr.mute) continue;
      var list=pat.notes[tr.id];
      if(!Array.isArray(list)) continue;
      for(var n=0;n<list.length;n++){
        var note=list[n];
        var tick=base+note.t+(swung(note.t) ? off : 0);
        if(tick<fromTick || tick>=toTick) continue;
        var e={tick:tick, track:tr.id};
        if(tr.kind==="drum") e.key=note.key;
        else e.deg=note.deg;
        e.vel=note.vel;
        e.len=note.len;
        copyNoteExtra(e,note);
        out.push(e);
      }
    }
  }

  /* tick, then the song's track order, then the drum row; within one chord track the degrees rise, so a chord reads up */
  out.sort(function(a,b){
    if(a.tick!==b.tick) return a.tick-b.tick;
    var d=place["$"+a.track]-place["$"+b.track];
    if(d) return d;
    var da=DRUMS.indexOf(a.key), db=DRUMS.indexOf(b.key);
    if(da>=0 || db>=0) return da-db;
    return (a.deg||0)-(b.deg||0);
  });
  return out;
}

function ticksToSec(ticks,bpm){
  return ticks*60/(bpm*TPB);
}

/* Where a live tap lands on the grid (12.24): the seconds on the audio clock, the tick the pattern's timeline starts at,
   the tempo, the lane's cells (cells(), so a beat cut in three takes triplets) and the pattern's ticks. The latency
   (output + touch) is taken off the tap first, then the nearest cell wins, round the loop's end too, so a tap just
   before the loop ends lands on the first cell. Returns the cell's tick. Pure: no state, no clock of its own. */
function recTick(tapSec,startAt,bpm,list,patTicks,latencySec){
  if(!Array.isArray(list) || !list.length || !(patTicks>0)) return 0;
  if(!num(tapSec) || !num(startAt) || !num(bpm) || !(bpm>0)) return list[0].t;
  var lat=num(latencySec) ? latencySec : 0, tick=(tapSec-lat-startAt)*bpm*TPB/60, best=list[0].t, far=Infinity, i, d;
  tick=(tick%patTicks+patTicks)%patTicks;
  for(i=0;i<list.length;i++){
    d=Math.abs(tick-list[i].t);
    d=Math.min(d,patTicks-d);
    /* halfway goes to the later cell, as rounding does */
    if(d<far-1e-6 || (Math.abs(d-far)<=1e-6 && list[i].t>best)){ far=d; best=list[i].t; }
  }
  /* halfway between the last cell and the loop's start is the start */
  if(best!==0 && list[0].t===0 && Math.abs(patTicks-tick-far)<=1e-6) best=0;
  return best;
}

/* A recorded note ends where the finger lifted (12.24.2): a rest on the lane's cell nearest to heldTicks after the note,
   at least the next one, round the loop's end, so a short tap is a short note instead of ringing until the next one.
   Nothing is written when another note or rest already sits on the cells in between or on that cell (the next note ends
   it anyway), or when the hold reaches round to the note itself. Pure: returns the song unchanged when there is nothing
   to do. */
function releaseRest(song,p,track,t,heldTicks){
  var pat=song && song.patterns && song.patterns[p], list, i, at=-1, k, d, best=-1, far=Infinity;
  if(!pat || !int(t) || !num(heldTicks) || !(heldTicks>0)) return song;
  list=cells(song,p,track);
  var end=(int(pat.len) && pat.len>=1 ? pat.len : STEPS)*STEP;
  for(i=0;i<list.length;i++) if(list[i].t===t) at=i;
  if(at<0) return song;
  for(k=1;k<=list.length;k++){
    d=k===list.length ? end : (list[(at+k)%list.length].t-t+end)%end;
    if(Math.abs(heldTicks-d)<far-1e-6 || (Math.abs(Math.abs(heldTicks-d)-far)<=1e-6)){ far=Math.abs(heldTicks-d); best=k; }
  }
  if(best>=list.length) return song;
  for(k=1;k<=best;k++) if(noteAt(song,p,track,list[(at+k)%list.length].t)) return song;
  return setRest(song,p,track,list[(at+best)%list.length].t);
}

/* ---------- pitch ---------- */
/* MIDI 60 is C4, so octave oct starts at 12*(oct+1). A degree outside the scale's length wraps a whole octave at a time,
   both ways: degree -1 of A minor penta is the G below A4 (67), not the G of two octaves down. */
function degreeToMidi(key,scale,deg,oct){
  var steps=SCALES[scale];
  if(!steps || !int(deg) || !int(key) || !int(oct)) return null;
  var n=steps.length, q=Math.floor(deg/n), r=deg-q*n;
  return 12*(oct+1)+key+12*q+steps[r];
}

/* ---------- the grid's pitch ----------
   The bass sits in E2..D#3 (MIDI 40..51) and the melody one octave above it (12.12; it was two octaves in 1b-1's first
   draft), so the tonic places the key's pitch class in that window and noteMidi walks the scale from there. A minor
   puts the bass on A2 45 and the melody on A3 57. */
function tonic(track,key){
  if(!int(key)) return null;
  var base=40+((key-4+12)%12);
  if(track==="bass") return base;
  if(track==="melody") return base+12;
  return null;
}

function noteMidi(song,track,deg,acc){
  var steps=song && Object.prototype.hasOwnProperty.call(SCALES,song.scale) ? SCALES[song.scale] : null;
  var base=tonic(track, song && song.key);
  if(!steps || base==null || !int(deg)) return null;
  var n=steps.length, q=Math.floor(deg/n), r=deg-q*n;
  return base+12*q+steps[r]+accOf(acc);
}

function noteName(midi){
  if(!int(midi)) return null;
  return NAMES[((midi%12)+12)%12];
}

/* ---------- chords ----------
   A chord root is a degree of the seven-note parent scale. Stacking thirds there (not on the five notes of the pad)
   gives the seventh and ninth; when the ninth is a major second above the root, the fifth is dropped (12.5). */
function scaleAt(steps,d){
  var n=steps.length, q=Math.floor(d/n), r=d-q*n;
  return steps[r]+12*q;
}

function chordOf(song,deg){
  var parent=song && Object.prototype.hasOwnProperty.call(PARENT,song.scale) ? PARENT[song.scale] : null;
  var steps=parent && SCALES[parent];
  if(!steps || !int(song.key) || !int(deg)) return null;
  var d=((deg%7)+7)%7;
  var root=48+(((song.key+steps[d])%12)+12)%12;
  var third=scaleAt(steps,deg+2)-scaleAt(steps,deg);
  var fifth=scaleAt(steps,deg+4)-scaleAt(steps,deg);
  var seventh=scaleAt(steps,deg+6)-scaleAt(steps,deg);
  var ninth=scaleAt(steps,deg+8)-scaleAt(steps,deg);
  /* a major second above the root: the ninth replaces the fifth, which would only crowd the voicing */
  var addNine=ninth-12===2;
  var notes=addNine
    ? [root, root+third, root+seventh, root+ninth]
    : [root, root+third, root+fifth, root+seventh];
  return {d:d, root:root, third:third, fifth:fifth, seventh:seventh, ninth:ninth, addNine:addNine, notes:notes};
}

function chordNotes(song,deg,q,acc){
  var c=chordOf(song,deg);
  if(!c) return null;
  var shift=accOf(acc), i, out;
  if(knownQ(q)){
    var root=c.root+shift;
    out=[];
    for(i=0;i<QUALITIES[q].length;i++) out.push(root+QUALITIES[q][i]);
    return out;
  }
  /* no known q: today's automatic voicing, moved by acc when a root is shifted */
  if(!shift) return c.notes;
  out=[];
  for(i=0;i<c.notes.length;i++) out.push(c.notes[i]+shift);
  return out;
}

function chordName(song,deg,q,acc){
  var c=chordOf(song,deg);
  if(!c) return null;
  var shift=accOf(acc), roman=["I","II","III","IV","V","VI","VII"][c.d], suffix, root=c.root+shift;
  if(knownQ(q)){
    if(Object.prototype.hasOwnProperty.call(LOWER_QUALITIES,q)) roman=roman.toLowerCase();
    suffix=Object.prototype.hasOwnProperty.call(QUALITY_SHOW,q) ? QUALITY_SHOW[q] : q;
  } else {
    if(c.third===3) roman=roman.toLowerCase();
    if(c.fifth===6) roman+="ø";
    if(c.third===4 && c.seventh===11) suffix=c.addNine?"maj9":"maj7";
    else if(c.third===3 && c.seventh===10 && c.fifth===7) suffix=c.addNine?"m9":"m7";
    else if(c.third===4 && c.seventh===10) suffix=c.addNine?"9":"7";
    else if(c.fifth===6) suffix="m7b5";
    else suffix="";
  }
  if(shift<0) roman="\u266d"+roman;
  else if(shift>0) roman="\u266f"+roman;
  return {roman:roman, name:NAMES[((root%12)+12)%12]+suffix};
}

/* ---------- chords by name (12.31) ----------
   "F#69", "Bbmaj7", "C♯m7♭5" as people write them, so a request or the AI can say a chord the way a player would.
   A slash bass is read and left out: the bass track has its own notes. */
function readQuality(text){
  var t=String(text||"").replace(/\u266f/g,"#").replace(/\u266d/g,"b").replace(/[()\s]/g,"")
    .replace(/\u0394/g,"maj7").replace(/\u00f8/g,"m7b5").replace(/\u00b0/g,"dim").replace(/^(maj7)7/,"$1").replace(/^(m7b5)7/,"$1")
    .replace(/^Maj/,"maj").replace(/^min(?=.)/,"m");
  if(knownQ(t)) return t;
  return Object.prototype.hasOwnProperty.call(QUALITY_ALIASES,t) ? QUALITY_ALIASES[t] : null;
}
var LETTER_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function letterPc(letter,sign){
  return (LETTER_PC[letter]+(sign==="#" || sign==="\u266f" ? 1 : sign ? -1 : 0)+12)%12;
}
function readChordName(name){
  var m=/^\s*([A-G])([#b\u266f\u266d]?)(.*?)(?:\/[A-G][#b\u266f\u266d]?)?\s*$/.exec(String(name||"")), q;
  if(!m) return null;
  q=readQuality(m[3]);
  return q===null ? null : {pc:letterPc(m[1],m[2]), q:q};
}
/* A pitch class as a chord root of this key: the degree that has it, else the one a semitone below, raised. */
function placeRoot(song,pc){
  var steps=SCALES[PARENT[song.scale]], accs=[0,1,-1], a, i;
  if(!steps) return null;
  for(a=0;a<accs.length;a++) for(i=0;i<steps.length;i++)
    if((((song.key+steps[i]+accs[a]-pc)%12)+12)%12===0) return accs[a] ? {root:i, acc:accs[a]} : {root:i};
  return null;
}
function chordFromName(song,name){
  var c=readChordName(name), at=c && placeRoot(song,c.pc);
  if(!at) return null;
  at.q=c.q;
  return at;
}
/* The chords a request names, in order, each once: [{pc, q, name}]. A letter alone is too often a word, a key or a
   pattern ("a song in A", "pattern B"), so a bare root counts only in a row with a chord that is plainly one, and a
   lone sharp or flat only beside another chord. */
var CHORD_WORD="([A-G])([#b\u266f\u266d]?)((?:maj|Maj|min|mMaj|mmaj|sus|add|dim|aug|alt|m|M|\u0394|\u00f8|\u00b0|\\+|[0-9#b\u266f\u266d()]|\\/(?=9))*)(?:\\/[A-G][#b\u266f\u266d]?)?";
function chordsIn(text){
  var re=new RegExp("(^|[^A-Za-z0-9#\u266f\u266d])"+CHORD_WORD+"(?![A-Za-z0-9#\u266f\u266d])","g"), s=String(text||""), all=[], out=[], seen={}, m, i, j, end, q, run, strong;
  while((m=re.exec(s))){
    end=m.index+m[0].length; q=readQuality(m[4]);
    /* the separator after this word may be the one before the next */
    re.lastIndex=end;
    if(q===null || /^\s*(?:-?\s*(?:major|minor|flat|sharp)\b|[大小]调|调)/i.test(s.slice(end))) continue;
    all.push({pc:letterPc(m[2],m[3]), q:q, name:m[2]+m[3]+(q==="maj" ? "" : QUALITY_SHOW[q]||q), at:m.index+m[1].length, end:end,
      strong:!!m[4], sharp:!!m[3]});
  }
  for(i=0;i<all.length;i=j){
    for(j=i+1;j<all.length;j++) if(!/^[\s\-\u2013\u2014\u2192>|,\uff0c\u3001~\u5230\u548c\/]*$/.test(s.slice(all[j-1].end,all[j].at))) break;
    run=all.slice(i,j);
    strong=run.some(function(c){ return c.strong; }) || run.length>1 && run.some(function(c){ return c.sharp; });
    if(strong) run.forEach(function(c){
      if(seen[c.pc+c.q] || out.length>=8) return;
      seen[c.pc+c.q]=true;
      out.push({pc:c.pc, q:c.q, name:c.name});
    });
  }
  /* "Am I ..." */
  return out.length===1 && out[0].name==="Am" ? [] : out;
}

function clampBpm(bpm){
  var n=Math.round(bpm);
  if(!isFinite(n)) return BPM_DEFAULT;
  return Math.max(BPM_MIN, Math.min(BPM_MAX, n));
}

/* ---------- patterns A-P, then A1-P3 (12.3, 12.22) ---------- */
/* A pattern is created on demand up to 64; an empty one is the shape every screen expects. */
function emptyPattern(){
  return {len:STEPS, notes:{drums:[], bass:[], chords:[], melody:[]}};
}

/* The letters the grid has always shown, extended in rounds of 16: 0-15 A-P, 16-31 A1-P1, 32-47 A2-P2,
   48-63 A3-P3. */
function defaultPatName(i){
  var n=int(i) ? i : 0;
  if(n<0) n=0;
  if(n>=PATTERNS_MAX) n=PATTERNS_MAX-1;
  var letter=String.fromCharCode(65+(n%16)), round=Math.floor(n/16);
  return round ? letter+round : letter;
}

/* What the user sees: its own valid name, else the name it has (or would get) by default. A pattern just past the
   end is the one the panel offers next, so it shows the free name newPatName would give it (12.22). */
function patName(song,i){
  var pat=song && song.patterns && song.patterns[i];
  if(pat && typeof pat.name==="string" && PAT_NAME.test(pat.name)) return pat.name;
  var len=song && Array.isArray(song.patterns) ? song.patterns.length : 0;
  if(i===len) return newPatName(song,i);
  return defaultPatName(i);
}

/* The name a new pattern at index n gets: its own default when free, else the first free default name. Only existing
   patterns count, so a custom name may use a default that no pattern has taken yet. */
function newPatName(song,n){
  var used={}, i, len=song && Array.isArray(song.patterns) ? song.patterns.length : 0, own=defaultPatName(n), cand;
  for(i=0;i<len;i++) used["$"+patName(song,i)]=true;
  if(!used["$"+own]) return own;
  for(i=0;i<PATTERNS_MAX;i++){
    cand=defaultPatName(i);
    if(!used["$"+cand]) return cand;
  }
  return own;
}

/* true, "bad" (the shape) or "taken" (another existing pattern already answers to it). */
function nameOk(song,i,name){
  if(!int(i) || i<0 || i>=PATTERNS_MAX) return "bad";
  if(typeof name!=="string" || !PAT_NAME.test(name)) return "bad";
  var len=song && Array.isArray(song.patterns) ? song.patterns.length : 0;
  for(var j=0;j<len;j++){
    if(j===i) continue;
    if(patName(song,j)===name) return "taken";
  }
  return true;
}

/* A rename is an ordinary edit: copy-on-write, and a name that fails leaves the song as it was. Naming a pattern
   its own default removes the field instead of storing a redundant one. The check runs after the pattern is made,
   so a name that clashes with one of the patterns created on the way is refused too. */
function renamePattern(song,i,name){
  if(!plain(song) || !int(i) || i<0 || i>=PATTERNS_MAX) return song;
  if(typeof name!=="string" || !PAT_NAME.test(name)) return song;
  var out=ensureInto(clone(song),i);
  if(nameOk(out,i,name)!==true) return song;
  if(defaultPatName(i)===name) delete out.patterns[i].name;
  else out.patterns[i].name=name;
  return out;
}

/* Fills on the copied song, so callers that already hold a clone do not clone twice. A pattern made next gets its
   default name unless that is taken, then the first free default (12.22). */
function ensureInto(out,i){
  if(!plain(out)) return out;
  if(!Array.isArray(out.patterns)) out.patterns=[];
  while(out.patterns.length<=i){
    var n=out.patterns.length, p=emptyPattern(), free=newPatName(out,n);
    if(free!==defaultPatName(n)) p.name=free;
    out.patterns.push(p);
  }
  return out;
}

function ensurePattern(song,i){
  var out=clone(song);
  if(!int(i) || i<0 || i>=PATTERNS_MAX) return out;
  return ensureInto(out,i);
}

function hasNotes(song,p,track){
  var pat=song && song.patterns && song.patterns[p];
  var list=pat && pat.notes && pat.notes[track];
  return Array.isArray(list) && list.length>0;
}

function patternEmpty(song,p){
  var pat=song && song.patterns && song.patterns[p];
  if(!pat || !plain(pat.notes)) return true;
  var keys=Object.keys(pat.notes);
  for(var i=0;i<keys.length;i++) if(Array.isArray(pat.notes[keys[i]]) && pat.notes[keys[i]].length) return false;
  return true;
}

function copyPattern(song,from,to){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!int(from) || !int(to) || from===to) return out;
  if(from<0 || from>=PATTERNS_MAX || to<0 || to>=PATTERNS_MAX) return out;
  var src=out.patterns && out.patterns[from];
  if(!plain(src) || !int(src.len) || src.len<1 || !plain(src.notes)) return out;
  out=ensureInto(out,to);
  var dst=out.patterns[to];
  if(!plain(dst)) dst=out.patterns[to]={len:STEPS, notes:{drums:[], bass:[], chords:[], melody:[]}};
  dst.len=src.len;
  /* the notes move; the target keeps its own name (12.22) */
  dst.notes=clone(src.notes);
  if(plain(src.div)) dst.div=clone(src.div); else delete dst.div;
  /* a new pattern is a variation of the one it came from, so it is the same part; one that has a part keeps it */
  if(!dst.part && src.part) dst.part=src.part;
  return out;
}

/* What a pattern is in the song (12.28): an optional `part`, for the song screen's labels and for the AI. It changes no
   sound. songRows() cuts the chain into rows of four that start anew where the part changes. */
var PARTS=["intro","verse","pre","chorus","bridge","outro"];
function partOf(song,i){
  var p=song && song.patterns && song.patterns[i];
  return p && PARTS.indexOf(p.part)>=0 ? p.part : "";
}
function setPart(song,i,part){
  var out=clone(song);
  if(!int(i) || i<0 || i>=PATTERNS_MAX || (part && PARTS.indexOf(part)<0)) return out;
  out=ensureInto(out,i);
  if(part) out.patterns[i].part=part; else delete out.patterns[i].part;
  return out;
}
function songRows(song,chain){
  var out=[], i, part, last=null;
  for(i=0;i<chain.length;i++){
    part=partOf(song,chain[i]);
    if(!last || last.part!==part){ last={part:part, from:i, n:0}; out.push(last); }
    last.n++;
  }
  return out;
}

/* one track of a pattern onto another pattern: its notes, its triplet cuts, nothing else (12.27) */
function copyTrack(song,from,to,track){
  var out=copyPattern(song,from,to), keep=song && song.patterns && song.patterns[to], src=out.patterns && out.patterns[to], i, lanes, dst, div={}, any=false;
  if(from===to || !plain(src) || !plain(src.notes) || ["drums","bass","chords","melody"].indexOf(track)<0) return out;
  /* the target's own bar, or an empty one, with this track laid over it */
  dst=plain(keep) && plain(keep.notes) ? clone(keep) : {len:src.len, notes:{drums:[], bass:[], chords:[], melody:[]}};
  if(plain(keep) && dst.len!==src.len) return clone(song);
  if(src.name!=null && dst.name==null) dst.name=src.name;
  dst.notes[track]=clone(src.notes[track]||[]);
  lanes=track==="drums" ? DRUMS : [track];
  for(i=0;i<LANES.length;i++){
    var use=lanes.indexOf(LANES[i])>=0 ? src.div : dst.div;
    if(plain(use) && use[LANES[i]]){ div[LANES[i]]=clone(use[LANES[i]]); any=true; }
  }
  if(any) dst.div=div; else delete dst.div;
  out.patterns[to]=dst;
  return out;
}

/* ---------- notes on the grid (12.4, 12.5) ----------
   A note's tick is its position; its len is only a consequence ("sounds until the next note"), so every edit re-ties the
   track. Drum hits stay on the step grid and keep their own length rule, so setNote/removeNote ignore that track. */
function trackKind(song,id){
  var tracks=song && song.tracks;
  if(!Array.isArray(tracks)) return null;
  for(var i=0;i<tracks.length;i++) if(tracks[i] && tracks[i].id===id) return tracks[i].kind;
  return null;
}

function editable(song,track){
  var kind=trackKind(song,track);
  return kind==="note" || kind==="chord";
}

function noteAt(song,p,track,t){
  var pat=song && song.patterns && song.patterns[p];
  var list=pat && pat.notes && pat.notes[track];
  if(!Array.isArray(list)) return null;
  for(var i=0;i<list.length;i++) if(list[i] && list[i].t===t) return clone(list[i]);
  return null;
}

/* A rest is stored as a note that does not sound (12.12): vel 0 is what every player and the synth skip. */
function isRest(note){ return !!note && note.vel===REST_VEL; }

/* The optional fields of 12.20.5, checked the way validate checks them. `q` is a chord's quality; a string this
   version does not know is kept, because it is a later writer's and plays as absent. */
function validExtra(kind,id,key,value){
  if(key==="acc") return value===-1 || value===1;
  if(key==="gate") return kind==="note" && num(value) && value>=0.1 && value<=1;
  if(key==="orn") return kind==="note" && (value==="slide" || (value==="vib" && id!=="bass"));
  if(key==="q") return kind==="chord" && typeof value==="string";
  return false;
}
var EXTRA_KEYS=["acc","gate","orn","q"];

function applyExtra(note,kind,id,extra){
  if(!plain(extra)) return note;
  for(var i=0;i<EXTRA_KEYS.length;i++){
    var k=EXTRA_KEYS[i];
    if(!Object.prototype.hasOwnProperty.call(extra,k)) continue;
    if(validExtra(kind,id,k,extra[k])) note[k]=extra[k];
  }
  return note;
}

function setNote(song,p,track,t,deg,vel,extra){
  var out=clone(song);
  if(!editable(out,track)) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX || !int(t) || t<0) return out;
  var src=song.patterns && song.patterns[p];
  /* an existing pattern with a broken len cannot be tied: refuse it instead of writing NaN lengths. A missing pattern is
     different, it is created with the default length below. */
  if(src && (!plain(src) || !int(src.len) || src.len<1)) return out;
  var len=src ? src.len : STEPS;
  if(t>=len*STEP || !int(deg) || deg<-32 || deg>32) return out;
  var v=vel==null ? NOTE_VEL : vel;
  if(!num(v) || v<0 || v>1) return out;
  var kind=trackKind(out,track);

  out=ensureInto(out,p);
  var pat=out.patterns[p];
  if(!plain(pat.notes)) pat.notes={};
  var list=pat.notes[track];
  if(!Array.isArray(list)) list=pat.notes[track]=[];
  var found=null;
  for(var i=0;i<list.length;i++) if(list[i] && list[i].t===t){ found=list[i]; break; }
  /* an existing note keeps its velocity: the pitch keys change the degree, not how hard it is played. A rest at the tick
     becomes a real note at NOTE_VEL instead: a key sets a pitch, it does not keep the rest's silence. */
  if(found){
    found.deg=deg;
    if(isRest(found)) found.vel=NOTE_VEL;
    if(!isRest(found)) applyExtra(found,kind,track,extra);
  }
  else {
    found={t:t, len:1, deg:deg, vel:v};
    /* a new rest keeps no extra fields (12.20.5) */
    if(v!==REST_VEL) applyExtra(found,kind,track,extra);
    list.push(found);
  }
  tie(list, pat.len*STEP);
  return out;
}

/* Change only the optional fields of the note at t (12.20.5). A null removes the field; deg, vel and len stay as they
   are. The note must exist, and a rest has no optional fields to change. Any bad value or field leaves the whole song
   unchanged, like the other editors. */
function setNoteExtra(song,p,track,t,patch){
  var out=clone(song);
  if(!editable(out,track) || !plain(patch)) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX || !int(t) || t<0) return out;
  var src=song.patterns && song.patterns[p];
  if(src && (!plain(src) || !int(src.len) || src.len<1)) return out;
  var len=src ? src.len : STEPS;
  if(t>=len*STEP) return out;
  var pat=out.patterns[p];
  var list=pat && plain(pat.notes) && pat.notes[track];
  if(!Array.isArray(list)) return out;
  var found=null, i, k;
  for(i=0;i<list.length;i++) if(list[i] && list[i].t===t){ found=list[i]; break; }
  if(!found || isRest(found)) return out;
  var kind=trackKind(out,track);
  for(i=0;i<EXTRA_KEYS.length;i++){
    k=EXTRA_KEYS[i];
    if(!Object.prototype.hasOwnProperty.call(patch,k)) continue;
    if(patch[k]===null){ delete found[k]; continue; }
    if(!validExtra(kind,track,k,patch[k])) return out;
    found[k]=patch[k];
  }
  return out;
}

/* The "stop" key: a rest at t, replacing a note there. The tie then lets the previous note sound up to the rest and
   gives the rest itself the length the editor would give any note; deg is 0 because a rest has no pitch. */
function setRest(song,p,track,t){
  var out=clone(song);
  if(!editable(out,track)) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX || !int(t) || t<0) return out;
  var src=song.patterns && song.patterns[p];
  if(src && (!plain(src) || !int(src.len) || src.len<1)) return out;
  var len=src ? src.len : STEPS;
  if(t>=len*STEP) return out;

  out=ensureInto(out,p);
  var pat=out.patterns[p];
  if(!plain(pat.notes)) pat.notes={};
  var list=pat.notes[track];
  if(!Array.isArray(list)) list=pat.notes[track]=[];
  var i;
  for(i=0;i<list.length;i++){
    if(list[i] && list[i].t===t){ list[i]={t:t, len:1, deg:0, vel:REST_VEL}; break; }
  }
  if(i>=list.length) list.push({t:t, len:1, deg:0, vel:REST_VEL});
  tie(list, pat.len*STEP);
  return out;
}

function removeNote(song,p,track,t){
  var out=clone(song);
  if(!editable(out,track)) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX || !int(t) || t<0) return out;
  var pat=out.patterns && out.patterns[p];
  if(!plain(pat) || !int(pat.len) || pat.len<1 || t>=pat.len*STEP) return out;
  var list=pat.notes && pat.notes[track];
  if(!Array.isArray(list)) return out;
  for(var i=0;i<list.length;i++) if(list[i] && list[i].t===t){ list.splice(i,1); break; }
  tie(list, pat.len*STEP);
  return out;
}

/* Empty one track in one pattern. The arrangement tool: copy a pattern, then clear the tracks that should drop out,
   rather than deleting notes one at a time (12.15). A missing pattern is created empty; an unknown or voice track is
   refused, like the note editors. keepDiv leaves the beats cut as they are: a take cleared to be played again keeps its
   triplets (12.26). */
function clearTrack(song,p,track,keepDiv){
  var out=clone(song);
  if(!plain(out) || !int(p) || p<0 || p>=PATTERNS_MAX) return out;
  var kind=trackKind(out,track);
  if(kind==="voice" || (kind!=="drum" && kind!=="note" && kind!=="chord")) return out;
  out=ensureInto(out,p);
  if(!plain(out.patterns[p].notes)) out.patterns[p].notes={};
  out.patterns[p].notes[track]=[];
  if(!keepDiv) dropDiv(out.patterns[p],track==="drums" ? DRUMS : [track]);
  return out;
}

/* The mixer's two stored fields (12.14), as one pure edit for the AI and the screens. */
function setTrackMix(song,id,patch){
  var out=clone(song);
  if(!plain(out) || !plain(patch)) return out;
  var i, tr=null;
  for(i=0;i<out.tracks.length;i++) if(out.tracks[i] && out.tracks[i].id===id){ tr=out.tracks[i]; break; }
  if(!tr) return out;
  if(typeof patch.vol!=="undefined"){
    if(!num(patch.vol) || patch.vol<0 || patch.vol>1) return out;
    tr.vol=Math.round(patch.vol*10)/10;
  }
  if(typeof patch.mute!=="undefined"){
    if(typeof patch.mute!=="boolean") return out;
    tr.mute=patch.mute;
  }
  return out;
}

/* ---------- which voice and kit a song plays (12.20.1) ---------- */
/* An unknown id is not an error: the file opens and plays with the track's default voice (SOUND) or the soft kit. */
function voiceOf(song,id){
  if(Object.prototype.hasOwnProperty.call(VOICE_CHOICES,id)){
    var choices=VOICE_CHOICES[id], tracks=song && song.tracks;
    if(Array.isArray(tracks)){
      for(var i=0;i<tracks.length;i++){
        var tr=tracks[i];
        if(tr && tr.id===id && choices.indexOf(tr.voice)>=0) return tr.voice;
      }
    }
  }
  return SOUND[id];
}

function kitOf(song){
  return song && KITS.indexOf(song.kit)>=0 ? song.kit : "soft";
}

/* The mixer's stored per-track voice (12.20.1), one pure edit for the screens and the edit ops: a clone, and a copy is
   returned unchanged when the track has no voice list or the id is not one of its choices. */
function setTrackVoice(song,id,voice){
  var out=clone(song);
  if(!plain(out) || !Array.isArray(out.tracks)) return out;
  if(!Object.prototype.hasOwnProperty.call(VOICE_CHOICES,id)) return out;
  var choices=VOICE_CHOICES[id];
  if(typeof voice!=="string" || choices.indexOf(voice)<0) return out;
  for(var i=0;i<out.tracks.length;i++){
    var tr=out.tracks[i];
    if(tr && tr.id===id){ tr.voice=voice; break; }
  }
  return out;
}

/* ---------- the song chain (12.8) ---------- */
function setSlot(song,i,p){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!Array.isArray(out.song) || !int(i) || i<0 || i>=out.song.length) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX) return out;
  out=ensureInto(out,p);
  out.song[i]=p;
  return out;
}

function addSlot(song,p){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX) return out;
  if(!Array.isArray(out.song)) out.song=[];
  if(out.song.length>=SONG_MAX) return out;
  out=ensureInto(out,p);
  out.song.push(p);
  return out;
}

function dropSlot(song){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!Array.isArray(out.song) || out.song.length<=1) return out;
  out.song.pop();
  return out;
}

/* Insert at i (0..length, so the end is allowed) and remove slot i (never the last remaining one). Both copy, keep
   unknown fields and ensure the inserted pattern; a refused call is an unchanged copy, like addSlot and dropSlot. */
function insertSlot(song,i,p){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!Array.isArray(out.song) || !int(i) || i<0 || i>out.song.length) return out;
  if(!int(p) || p<0 || p>=PATTERNS_MAX) return out;
  if(out.song.length>=SONG_MAX) return out;
  out=ensureInto(out,p);
  out.song.splice(i,0,p);
  return out;
}

function removeSlot(song,i){
  var out=clone(song);
  if(!plain(out)) return out;
  if(!Array.isArray(out.song) || out.song.length<=1) return out;
  if(!int(i) || i<0 || i>=out.song.length) return out;
  out.song.splice(i,1);
  return out;
}

/* ---------- scheduling the chain (12.7) ----------
   A chain entry that names a missing pattern is an empty 16-step bar here too, so a song with a stale slot keeps time
   instead of stopping. The swing offset is decided inside each pattern (odd 16th), and the last odd step of a segment
   may land in the next segment's ticks; the pass loop starts one pass back for that. */
function chainSegments(song,chain){
  var out=[], start=0;
  if(!Array.isArray(chain)) return out;
  for(var i=0;i<chain.length;i++){
    var p=chain[i], pat=song && song.patterns && int(p) ? song.patterns[p] : null;
    var len=pat && int(pat.len) && pat.len>=1 ? pat.len : STEPS;
    out.push({slot:i, p:p, len:len, ticks:len*STEP, start:start});
    start+=len*STEP;
  }
  return out;
}

function chainTicks(song,chain){
  var segs=chainSegments(song,chain), total=0;
  for(var i=0;i<segs.length;i++) total+=segs[i].ticks;
  return total;
}

/* Where a tick falls: the slot, its pattern and the tick inside that pattern. Ticks beyond a pass wrap; a negative tick
   means the start, so a player that asks before the clock starts still has an answer. */
function chainAt(song,chain,tick){
  var segs=chainSegments(song,chain);
  if(!segs.length) return null;
  if(!num(tick) || tick<0) return {slot:0, p:segs[0].p, t:0};
  var total=0, i;
  for(i=0;i<segs.length;i++) total+=segs[i].ticks;
  var m=tick%total;
  for(i=0;i<segs.length;i++){
    if(m<segs[i].ticks) return {slot:i, p:segs[i].p, t:m};
    m-=segs[i].ticks;
  }
  return {slot:segs.length-1, p:segs[segs.length-1].p, t:m};
}

/* The segments are sorted by start; binary searches keep a long chain cheap to narrow to the few bars a window covers. */
function firstEndAfter(segs,tick){
  var lo=0, hi=segs.length, mid;
  while(lo<hi){
    mid=(lo+hi)>>1;
    if(segs[mid].start+segs[mid].ticks>tick) hi=mid;
    else lo=mid+1;
  }
  return lo;
}

function firstStartAtOrAfter(segs,tick){
  var lo=0, hi=segs.length, mid;
  while(lo<hi){
    mid=(lo+hi)>>1;
    if(segs[mid].start>=tick) hi=mid;
    else lo=mid+1;
  }
  return lo;
}

function chainEvents(song,chain,fromTick,toTick){
  var out=[];
  /* the scheduler window must be finite and positive; a window that starts before zero simply starts at zero */
  if(!isFinite(fromTick) || !isFinite(toTick)) return out;
  if(fromTick<0) fromTick=0;
  if(!(toTick>fromTick)) return out;
  var segs=chainSegments(song,chain);
  if(!segs.length) return out;
  var total=0, i, n;
  for(i=0;i<segs.length;i++) total+=segs[i].ticks;
  if(total<=0) return out;

  var pats=song && song.patterns;
  var tracks=(song && song.tracks) || [], place={};
  for(i=0;i<tracks.length;i++) place["$"+tracks[i].id]=i;
  var off=swingTicks(song && song.swing);
  if(!num(off)) off=0;
  /* only a forward swing makes a note leave its own bar; a negative one is outside the format's range */
  var spill=off>0?off:0;

  var first=Math.floor((fromTick-spill)/total), last=Math.floor(toTick/total);
  /* A segment can spill into the next one, so each pass starts one segment early; the pass itself starts early when the
     window is within a swing's reach of the pass boundary. Everything outside the window is dropped below. */
  for(var pass=first;pass<=last;pass++){
    var base=pass*total;
    if(base>=toTick || base+total+spill<=fromTick) continue;
    var lo=fromTick-base, hi=toTick-base;
    if(lo<0) lo=0;
    if(hi>total) hi=total;
    var a=firstEndAfter(segs,lo);
    if(a>0) a--;
    var b=firstStartAtOrAfter(segs,hi)-1;
    for(i=a;i<=b;i++){
      var seg=segs[i];
      var pat=int(seg.p) ? pats && pats[seg.p] : null;
      if(!pat || !plain(pat.notes)) continue;
      var segBase=base+seg.start;
      for(var k=0;k<tracks.length;k++){
        var tr=tracks[k];
        if(tr.kind==="voice" || tr.mute) continue;
        var list=pat.notes[tr.id];
        if(!Array.isArray(list)) continue;
        for(n=0;n<list.length;n++){
          var note=list[n];
          var tick=segBase+note.t+(swung(note.t) ? off : 0);
          if(tick<fromTick || tick>=toTick) continue;
          var e={tick:tick, track:tr.id};
          if(tr.kind==="drum") e.key=note.key;
          else e.deg=note.deg;
          e.vel=note.vel;
          e.len=note.len;
          copyNoteExtra(e,note);
          e.p=seg.p;
          e.slot=seg.slot;
          out.push(e);
        }
      }
    }
  }

  /* the same order as events(): tick, the song's track order, the drum row, then the degrees of a chord */
  out.sort(function(a,b){
    if(a.tick!==b.tick) return a.tick-b.tick;
    var d=place["$"+a.track]-place["$"+b.track];
    if(d) return d;
    var da=DRUMS.indexOf(a.key), db=DRUMS.indexOf(b.key);
    if(da>=0 || db>=0) return da-db;
    return (a.deg||0)-(b.deg||0);
  });
  return out;
}


/* ---------- two public-domain tunes, arranged for the four-track (12.17) ----------
   "When the Saints Go Marching In" (traditional, public domain) and 茉莉花 (Jiangsu folk song, public domain).
   These are original four-track arrangements, not copied recordings: the melody, chords, bass and drums are written
   here so the machine can show what a normal-length song looks like in the pattern grid. Each has eight bars of verse and
   eight bars of a fuller chorus, and the 64-slot chain repeats them four times (about 2.5 and 3 minutes). */
var TUNE_VERSE={
  kick:[1,[3,0.8]], snare:[2,4], perc:[],
  hat:[[1,0.38],[3,0.3],[5,0.38],[7,0.3],[9,0.38],[11,0.3],[13,0.38],[15,0.3]],
  vel:{kick:0.85,snare:0.85,hat:0.38,perc:0.3}
};
var TUNE_CHORUS={
  kick:[1,[3,0.9],[7,0.55]], snare:[2,4,[10,0.2]],
  hat:[[1,0.45],[3,0.35],[5,0.45],[7,0.35],[9,0.45],[11,0.35],[13,0.45],[15,0.35]],
  perc:[[4,0.3],[12,0.3]], vel:{kick:0.88,snare:0.88,hat:0.42,perc:0.32}
};

var SAINTS_SPEC={
  name:"When the Saints", bpm:104, key:0, scale:"major", swing:0.5, tape:1, kit:"soft", octave:7,
  verseDrums:TUNE_VERSE, chorusDrums:TUNE_CHORUS,
  bars:[
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,0],[2,2],[4,3],[6,4]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,4]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,0],[2,2],[4,3],[6,4]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,4]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,0],[2,2],[4,3],[6,4]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,4]]},
    {chords:[[0,4,0.65]], bass:[[0,4],[8,4]], melody:[[0,2],[4,0],[8,2],[12,1]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,0]]}
  ]
};
var JASMINE_SPEC={
  name:"茉莉花", bpm:84, key:0, scale:"major", swing:0.5, tape:2, kit:"soft", octave:7,
  verseDrums:TUNE_VERSE, chorusDrums:TUNE_CHORUS,
  bars:[
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,2],[2,2],[4,4],[6,5],[8,7],[10,7],[12,5],[14,4]]},
    {chords:[[0,5,0.65]], bass:[[0,5],[8,5]], melody:[[0,2],[2,2],[4,4],[6,5],[8,7],[10,7],[12,5],[14,4]]},
    {chords:[[0,3,0.65]], bass:[[0,3],[8,3]], melody:[[0,4],[2,5],[4,7],[6,5],[8,4],[10,2]]},
    {chords:[[0,4,0.65]], bass:[[0,4],[8,4]], melody:[[0,1],[2,2],[4,4],[6,2],[8,1],[10,0]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,2],[2,4],[4,5],[6,7],[8,5],[10,4]]},
    {chords:[[0,5,0.65]], bass:[[0,5],[8,5]], melody:[[0,2],[2,4],[4,5],[6,7],[8,5],[10,4]]},
    {chords:[[0,3,0.65]], bass:[[0,3],[8,3]], melody:[[0,1],[2,2],[4,4],[6,2],[8,1],[10,0]]},
    {chords:[[0,0,0.65]], bass:[[0,0],[8,0]], melody:[[0,0],[8,4]]}
  ]
};

/* one builder for the two tunes: eight bars of verse, eight of chorus (the same bars, melody up an octave and a
   fuller drum pattern), then the 64-slot chain verse verse chorus chorus verse verse chorus chorus (the cap is 96; these two tunes use 64). */
function tuneOne(pairs){
  var out=[], i;
  for(i=0;i<pairs.length;i++) out.push([pairs[i][0]+1,pairs[i][1],pairs[i][2]]);
  return out;
}
function tuneSong(now,spec){
  var song=newSong(now), i, j, bar, chorus, mel, d;
  song.name=spec.name; song.bpm=spec.bpm; song.key=spec.key; song.scale=spec.scale;
  song.swing=spec.swing; song.tape=spec.tape; song.kit=spec.kit;
  song.patterns=[];
  for(i=0;i<16;i++){
    bar=spec.bars[i%8]; chorus=i>=8; mel=[];
    for(j=0;j<bar.melody.length;j++){
      mel.push([bar.melody[j][0],bar.melody[j][1]+(chorus?spec.octave:0),bar.melody[j][2]==null?NOTE_VEL:bar.melody[j][2]]);
    }
    d={drums:chorus?spec.chorusDrums:spec.verseDrums, chords:bar.chords, bass:bar.bass, melody:mel};
    song.patterns.push({len:STEPS,notes:{drums:drumNotes(d.drums),bass:demoTrack(tuneOne(d.bass)),chords:demoTrack(tuneOne(d.chords)),melody:demoTrack(tuneOne(d.melody))}, part:chorus?"chorus":"verse"});
  }
  song.song=[];
  var order=[0,0,1,1,0,0,1,1];                                     /* verse, verse, chorus, chorus, ... */
  for(i=0;i<order.length;i++) for(j=0;j<8;j++) song.song.push(order[i]*8+j);
  return song;
}
function saintsSong(now){ return tuneSong(now,SAINTS_SPEC); }
function jasmineSong(now){ return tuneSong(now,JASMINE_SPEC); }

window.LopdaSong={
  V:V, TPB:TPB, STEP:STEP, STEPS:STEPS,
  BPM_MIN:BPM_MIN, BPM_MAX:BPM_MAX, BPM_DEFAULT:BPM_DEFAULT, BPM_STEP:BPM_STEP,
  DRUMS:DRUMS, KITS:KITS, KINDS:KINDS, TRACKS:TRACKS, SCALES:SCALES, PARENT:PARENT, DEMO:DEMO,
  DEMO_BASS:DEMO_BASS, DEMO_CHORDS:DEMO_CHORDS, DEMO_SONG:DEMO_SONG,
  POP_SONG:POP_SONG, SAINTS_SPEC:SAINTS_SPEC, JASMINE_SPEC:JASMINE_SPEC,
  SOUND:SOUND, VOICE_CHOICES:VOICE_CHOICES, KIT_CHOICES:KIT_CHOICES, voiceOf:voiceOf, kitOf:kitOf,
  NOTE_VEL:NOTE_VEL, REST_VEL:REST_VEL, CHORD_STEPS:CHORD_STEPS, NAMES:NAMES,
  QUALITIES:QUALITIES, QUALITY_ORDER:QUALITY_ORDER, QUALITY_GROUPS:QUALITY_GROUPS, QUALITY_SHOW:QUALITY_SHOW,
  readQuality:readQuality, readChordName:readChordName, chordFromName:chordFromName, chordsIn:chordsIn,
  SWING_MIN:SWING_MIN, SWING_MAX:SWING_MAX, SWING_DEFAULT:SWING_DEFAULT,
  TAPE_MAX:TAPE_MAX, PATTERNS_MAX:PATTERNS_MAX, SONG_MAX:SONG_MAX, NAME_MAX:NAME_MAX,
  newSong:newSong, demoSong:demoSong, popSong:popSong, saintsSong:saintsSong, jasmineSong:jasmineSong, fromDraft:fromDraft, validate:validate, has:has, hasAt:hasAt, toggle:toggle, toggleAt:toggleAt,
  setDrum:setDrum, clearTrack:clearTrack, setTrackMix:setTrackMix, setTrackVoice:setTrackVoice,
  swingTicks:swingTicks, events:events, ticksToSec:ticksToSec, recTick:recTick, releaseRest:releaseRest,
  DIVS:DIVS, LANES:LANES, divOf:divOf, cells:cells, setDiv:setDiv, beatNotes:beatNotes, stepTick:stepTick, tickStep:tickStep, mixedBeat:mixedBeat,
  degreeToMidi:degreeToMidi, clampBpm:clampBpm,
  tonic:tonic, noteMidi:noteMidi, noteName:noteName,
  chordNotes:chordNotes, chordName:chordName,
  emptyPattern:emptyPattern, ensurePattern:ensurePattern, hasNotes:hasNotes, patternEmpty:patternEmpty,
  defaultPatName:defaultPatName, newPatName:newPatName, patName:patName, nameOk:nameOk, renamePattern:renamePattern,
  copyPattern:copyPattern, copyTrack:copyTrack, PARTS:PARTS, partOf:partOf, setPart:setPart, songRows:songRows, noteAt:noteAt, isRest:isRest, setNote:setNote, setNoteExtra:setNoteExtra, setRest:setRest, removeNote:removeNote,
  setSlot:setSlot, addSlot:addSlot, dropSlot:dropSlot, insertSlot:insertSlot, removeSlot:removeSlot,
  chainEvents:chainEvents, chainTicks:chainTicks, chainAt:chainAt
};
})();
