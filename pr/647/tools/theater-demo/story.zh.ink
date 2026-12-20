// 剧场的示例故事：末班车。Lo-PDA 原创，MIT。tools/make-theater-demo.mjs 把它编译、配上图，打包成 runtime/samples/theater-demo.lostory。
# title: 末班车
# author: Lo-PDA
# chapter: 末班车 / 夜里十一点
# bg: pics/stop.png
# music: night
# ambience: rain 0.5
# weather: rain 2
雨下了一整晚。站牌下只剩我一个人。
口袋里的手机震了一下。
# sms: 妈
到家了吗？
* [回：快了]
  我回了两个字：快了。
  -> bus
* [先不回]
  我把手机塞回口袋。
  -> bus

=== bus ===
# show: 司机 right slide
# weather: rain 1
远处两盏灯越来越亮，最后一班车停在面前。
司机：上不上？今天就这一班了。
# dim: 司机
我看了看车，又看了看雨。
* [上车] -> ride
* [再等等] -> wait

=== ride ===
# hide: 司机
# bg: pics/bus.png
# weather: none
# ambience: off
# music: warm
车里很暖。窗上的水珠一条条往后跑。
司机：坐稳了。
我靠着窗，眼睛慢慢闭上。
# end: 回家
到站的时候，雨停了。
-> END

=== wait ===
# hide: 司机 slide
# music: sad
车开走了。尾灯在雨里拖得很长。
# sms: 妈
那我去接你。
# end: 有人来接
十分钟后，一把熟悉的伞停在站牌下。
-> END
