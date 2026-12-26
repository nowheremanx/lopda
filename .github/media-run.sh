set -x
W=/tmp/lv
fc-match sans-serif:lang=zh-cn; fc-match sans-serif
node tools/gallery-shots.mjs --only=werewolf,odd-word || exit 1
for l in en zh; do node tools/launch-video.mjs record $W --lang=$l --only=theater,ai-add,studio || echo "FAILED $l"; done
mkdir -p _shots; cp $W/clips-*/theater.mp4 _shots/theater.mp4 2>/dev/null
for l in en zh; do for c in theater studio ai-add; do cp $W/clips-$l/$c.mp4 _shots/$l-$c.mp4; cp $W/clips-$l/$c.json _shots/$l-$c.json; done; done
true
