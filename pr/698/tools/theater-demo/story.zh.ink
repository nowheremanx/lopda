// 剧场的示例故事：雨站。Lo-PDA 原创，MIT。由商店 app「雨站」(registry/apps/rain-station) 的 src/story.js 改写；
// 画面由它的 src/scenes.js 画出，tools/make-theater-demo.mjs 编译、配图，打包成 runtime/samples/theater-demo.lostory。
# title: 雨站
# author: Lo-PDA

VAR phones = false
VAR sat = false
VAR open = false
VAR glass = false

# bg: pics/outside.zh.png
# ambience: rain 0.7
# weather: rain 3
# chapter: 序章 / 晚点
八月底，雨下了一整天。
爸骑摩托送你来车站。一件雨衣，罩着你们两个人。
还有那只箱子，捆了三道塑料布。
青石站很小。一天停两趟车，早上一趟，晚上一趟。
你要坐晚上那趟，去省城上大学。
# bg: pics/waiting-1.png
# ambience: rain 0.45
# weather: none
窗口边的小黑板上，有人用粉笔写着：K728，晚点约五十分钟。
爸：不急。
他在长椅上坐下，把箱子拉到两腿中间夹住。好像候车室里有人要抢。
候车室里只有你们两个，和售票窗口后面的老周。老周在听收音机。
爸：票呢？
你：在我兜里。
过了一会儿。
爸：身份证呢？
你：也在兜里。
他点点头。又过了一会儿，他伸手按了按你外套的口袋，按到硬的，才把手收回去。
你：爸。
爸：嗯。在就行。
妈没来。她说来了要哭，在站台上哭，丢人。
所以只有爸。爸不哭，爸也不怎么说话。
你看了一眼墙上的钟。五十分钟，会很长。
* [戴上耳机]
    ~ phones = true
* [陪他坐着]
    ~ sat = true
- 
{ phones:
    # bg: pics/waiting-2.png
    # ambience: rain 0.1
    你戴上耳机。歌是早就存好的，留着在车上听。
    雨声没了。候车室变成一部没有声音的电影。
    # bg: pics/waiting-3.png
    爸坐了一会儿，起身走到售票窗口，跟老周说话。
    他说一句，就回头看你一眼。老周笑了，也朝你这边看。
    你把脸转开，假装看窗外。
    # bg: pics/waiting-4.png
    再转回来，他正蹲在你的背包旁边，往侧袋里塞了个什么，又把拉链拉好。
    他看见你在看他，像被抓住了，站起来拍了拍裤子。
    # bg: pics/waiting-5.png
    # ambience: rain 0.45
    你摘下一边耳机。
}
{ sat:
    你没动。他也没动。
    雨打在铁皮雨棚上，一阵密，一阵疏。
    爸：学校食堂……贵不贵？
    你：我还没去呢。
    爸：哦。
    他从尼龙袋里摸出一个鸡蛋，在椅子扶手上磕了磕，开始剥。
    他手大，剥得很慢，一点一点，剥得干干净净。
    爸：吃。
    你：不饿。刚吃过饭。
    爸：车上饿。
    你没接。他就那么举着那个鸡蛋，举了一会儿。
    后来他用纸巾包好，塞进你背包的侧袋，拉上拉链。
}
爸：我出去看看车。
# bg: pics/waiting-6.png
他推门出去了。雨衣搭在长椅上，没穿。
# bg: pics/waiting-7.png
# chapter: 第一章 / 老周
老周从窗口后面出来，端着一个搪瓷缸，放在你手边。
老周：喝口热的。
老周：你爸昨天就来过了。
你：昨天？
老周：下午，也下着雨。骑了四十分钟，就为问一句车几点到。
老周：我说你打个电话不就行了。他说电话里说不清楚。
老周：然后他问我，七号车厢停在哪儿。
你的票是七号车厢。你自己都没记住。
老周：我说大概在雨棚中间。车不一定停得准，看司机。
老周：他就在站台上来回走了好几趟。数步子。
老周：走完了又问我，站台票多少钱。
老周：站台票早不卖了，十几年了。我说你直接进去就行。
老周：他不肯，非塞给我两块钱。
老周：我收了。不收，他不踏实。
{ phones:
    老周：刚才他又过来跟我说了一遍。
    你：说什么？
    老周：说他家孩子考上大学了。
    老周：昨天说了三遍。今天是第四遍。
}
{ sat:
    老周：他还跟我说，他家孩子考上大学了。
    老周：说了三遍。
}
老周笑起来。
老周：我说我知道，我都知道了。
你低头看那缸茶。茶叶一片一片，慢慢沉下去。
# bg: pics/waiting-8.png
门开了。爸进来，肩膀湿透了。
爸：快了。广播说过前一站了。
# bg: pics/waiting-9.png
老周端起搪瓷缸，回窗口后面去了。爸什么也没问。
# bg: pics/platform-1.png
# ambience: rain 0.8
# weather: rain 3
# chapter: 第二章 / 七号车厢
车来之前，爸把箱子拎了起来。
你：我自己来。
爸：你拿包。
他走在前面，直直走到雨棚中间，停下。
# bg: pics/platform-2.png
他低头看了看脚下，又往左挪了半步。
爸：就这儿。
# bg: pics/platform-3.png
# sfx: sounds/horn.mml
山那边亮了。先是光，然后是声音。
# bg: pics/platform-4.png
绿皮车很长，一节一节从你们面前滑过去，越来越慢。
五号。六号。
# bg: pics/platform-5.png
七号没有停。
# sfx: sounds/brake.mml
它又往前滑了二十多米，才停住。
爸：……停偏了。
# bg: pics/platform-6.png
他拎起箱子就跑。
你在后面追。雨从雨棚外面斜着打进来，打在他背上。
他跑得不快，箱子一下一下磕着腿。他跑得很认真。
# bg: pics/platform-7.png
列车员：慢点慢点，还有四分钟！
# bg: pics/platform-8.png
爸把箱子扛上车，一直扛到你的铺位，举起来，塞上行李架。
他喘着气，用袖子把箱子上的水擦掉。
爸：箱子，看着点。
列车员：送人的下车了，要开了！
# bg: pics/window-1.png
# ambience: rain 0.6
# weather: none
他下去了，站在车窗外面，离你一臂远。
他头顶的柱子上，刷着一个白色的“3”。
* [拉开车窗]
    ~ open = true
* [隔着玻璃]
    ~ glass = true
- 
{ open:
    # bg: pics/window-2.png
    你把车窗往上推。推不动，再推，推开了一半。
    雨一下子灌进来，凉的。
    你想说点什么。很多话一起挤到嘴边，排着队，一句也出不来。
    你：爸，回去吧。雨大。
    爸：嗯。
    他没动。
    爸：到了打电话。
    你：嗯。
}
{ glass:
    你隔着玻璃看他。玻璃上全是雨，把他划成一道一道的。
    他抬手比了比耳朵，又指了指你。到了打电话。你点头。
    他又说了一句什么，很长，嘴动了好一会儿。
    你没看懂。你还是点头。
}
{ open:
    # bg: pics/window-3.png
    # sfx: sounds/horn.mml
    车动了。
- else:
    # bg: pics/window-4.png
    # sfx: sounds/horn.mml
    车动了。
}
{ open:
    # bg: pics/window-5.png
    他没有追。他就站在那根柱子底下，一点一点变小。
- else:
    # bg: pics/window-6.png
    他没有追。他就站在那根柱子底下，一点一点变小。
}
# bg: pics/berth-1.png
# ambience: rain 0.25
# chapter: 终章 / 三号柱子
车厢的灯暗了。下铺的人在打鼾。
半夜，你饿醒了。
你摸到背包侧袋，里面有一个软软的纸包。
是那个鸡蛋。剥好的，凉透了。
你坐在黑里，把它吃完。很干，有点噎。
# bg: pics/berth-2.png
# sfx: sounds/buzz.mml
手机亮了。山里信号断断续续，几条短信一起涌进来。
第一条是妈。
# sms: 妈
你爸回来了，衣服全湿透。
# sms: 妈
他说七号车厢停偏了，他扛着箱子跑了二十米。
{ open:
    # sms: 妈
    还说你开窗，脸都淋湿了。傻。
}
{ glass:
    # sms: 妈
    还说他在窗外跟你说了一大堆，你光点头。
}
# sms: 妈
他让我问你，鸡蛋吃了没。
# speaker:
你回：吃了。
# bg: pics/berth-1.png
过了很久，手机又亮了一下。
# bg: pics/berth-2.png
# sfx: sounds/buzz.mml
是爸。他很少发短信，字是一个一个按出来的。
# sms: 爸
七号车厢停3号柱子
# sms: 爸
下回我站那
# bg: pics/berth-3.png
# ambience: off
你把手机扣在胸口。
窗外很黑，车一直往前走。雨不知道什么时候停了。
# music: music/pillar.mml
# end: 三号柱子
下回我站那。
-> END
