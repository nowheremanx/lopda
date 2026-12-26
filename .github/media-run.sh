set -x
L=$2; W=/tmp/lv
O=docs/images; [ $L = zh ] && O=docs/images/zh
node tools/gallery-shots.mjs --only=werewolf --lang=$L || echo "FAILED werewolf"
node tools/launch-video.mjs record $W --lang=$L --only=boot,camera,pet,studio,app:fake-yu || echo "FAILED launch"
node tools/readme-shots.mjs --lang=$L || echo "FAILED readme"
node tools/readme-hero-gif.mjs $W || echo "FAILED gif"
rm -rf $O/raw
git checkout -- docs/images/contact-sheet.png docs/images/film-strip.png $O/screens.png $O/builtins.png $O/more.png $O/readme-builtins.png
true
