set -x
L=$2; W=/tmp/lv
HERO=lost-deck,fake-yu,kana-cards,luck-compass,clockwork,string-tuner,zhenyao-tower
if [ "$1" = gallery ]; then
  # midlife's and night-market's films are drawn by hand in Node (see gallery.js): not filmed here
  for id in odd-word chord-book rain-station daily-box lao-zhang crossing whack-a-mole gomoku sisyphus shanjiao-diner paper-tower klotski photo-puzzle guitar-strum ear-drills metronome kegel-crew english-travel chinese-travel; do
    node tools/gallery-shots.mjs --only=$id --lang=$L || echo "FAILED $id"
  done
  exit 0
fi
node tools/gallery-shots.mjs --only=werewolf,$HERO --lang=$L || echo "FAILED hero"
node tools/launch-video.mjs record $W --lang=$L --only=boot,camera,pet,studio,reader,tuner,cardbox,theater,ai-add,app:fake-yu || echo "FAILED launch"
node tools/gallery-builtins.mjs $W || echo "FAILED builtins"
O=docs/images; [ $L = zh ] && O=docs/images/zh
node tools/readme-shots.mjs --lang=$L || echo "FAILED readme"
node tools/readme-hero-gif.mjs $W || echo "FAILED gif"
rm -rf $O/raw
ffmpeg -v error -y -sseof -0.5 -i $W/clips-$L/ai-add.mp4 -vf "crop=780:1180:0:0,split[a][b];[a]palettegen=max_colors=48:stats_mode=single[p];[b][p]paletteuse=dither=none" -frames:v 1 events/img/ai-lines-$L.png
true
