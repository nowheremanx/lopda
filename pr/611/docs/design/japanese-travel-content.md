# 日语·旅游篇：课程内容

状态：初稿，2026-12-04，Claude 写。先写 0 单元和 4 单元（试玩用），其余单元确认后再写。
**日语需要母语者再审一遍**（owner 不是日语母语者）：拿不准的地方标过 `待审`。
2026-12-04 Mac 线程：27 条 `待查` / `待审` 都已处理：能找到来源的写上来源，找不到的删掉（もう一度 的小知识、撮影禁止 的小知识、退房寄存行李），
两句对白换成通用说法（居酒屋 はい、喜んで → かしこまりました；前台收垃圾 お預かりします → 捨てておきます）。
确认后转成 `registry/apps/japanese-travel/course/*.json`（格式同中文课，字段见 japanese-travel.md 第 3 节：
`ja`、`ro`、`zh`、`en`，hook 写成 `{zh, en}`）。

表里 **你** 是学的人说的句子；`空` = 填空题挖掉的词；`换` = 也对的另一种说法；`选` = 自由选择（记进笔记本，后面会用到）；
`错 → 对方反应` = 选错时的错句和对方的反应。谐音（hook）只写给真正难的词，中英各写各的，每条 ≤ 16 个字符。

罗马字规则：平文式（Hepburn）；按词分开、句首大写；助词 は へ を 写 wa e o；长音写 ō ū（ありがとう = arigatō），
ei 照写（sensei）；促音双写辅音（kitte）；ん 在 b m p 前也写 n（shinbun）；标点同日文（。→ . 、→ , ？→ ?）。

**2026-12-04，1、2、3、5、6 单元录进 JSON 时的改动**（课文 JSON 是准；为了放进按键（日文最多 12 个字）和最小的屏幕）：
1-3 「このホテルまでお願いします」→「ホテルまでお願いします」（错句「ホテルをお願いします」）；2-2 第一句拆成「すみません。」和「浅草寺はどちらですか？」；
2-3 「京都まで、大人一枚お願いします」拆成「京都まで、お願いします。」和「大人一枚です。」（错句「子供一枚です。」）；5-3 「これ、試着してもいいですか」去掉「これ、」
（错句「食べてもいいですか」）；6-1 错句去掉「すみません、」；几处英文释义改短。自由席时窗口/过道两句不能跳过（lo-course 做不到），两种选择都会听到。

## 0 单元：打底

### 0-1 你好、谢谢、不好意思 · 场景：神社门口，扫地的老爷爷

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 爷爷 | こんにちは！ | Konnichiwa! | 你好！ | Hello! | |
| 你 | こんにちは！ | Konnichiwa! | 你好！ | Hello! | 空：こんにちは；错：おやすみなさい！ Oyasumi nasai! 晚安！/ Good night! → 爷爷：おやすみ？まだお昼ですよ！ Oyasumi? Mada ohiru desu yo! 晚安？现在才中午呢！/ Good night? It's only noon! |
| 爷爷 | どちらから？ | Dochira kara? | 从哪儿来的？ | Where are you from? | |
| 你 | 中国からです。 | Chūgoku kara desu. | 从中国来。 | I'm from China. | 选 home：换 アメリカからです。 Amerika kara desu. 从美国来。/ I'm from the US. |
| 爷爷 | ようこそ！飴、どうぞ。 | Yōkoso! Ame, dōzo. | 欢迎！给你颗糖。 | Welcome! Have a candy. | 动作：递一颗糖 |
| 你 | ありがとうございます！ | Arigatō gozaimasu! | 谢谢！ | Thank you! | 空：ありがとう；换 すみません。 Sumimasen. 不好意思（这里也是"谢谢"）/ Thanks (lit. "sorry to trouble you")；错：ごめんなさい！ Gomen nasai! 对不起！/ I'm sorry! → 爷爷：ごめんなさい？何も悪くないですよ！ Gomen nasai? Nani mo waruku nai desu yo! 对不起？你没做错什么呀！/ Sorry? You did nothing wrong! |
| 爷爷 | いいえ。気をつけて！ | Iie. Ki o tsukete! | 不客气。路上小心！ | Not at all. Take care! | |
| 你 | はい、さようなら！ | Hai, sayōnara! | 好，再见！ | Okay, goodbye! | |

热身教卡：
- こんにちは konnichiwa · 你好 · hello · hook zh `像"空你七哇"` en `like "kon-NEE-chee-wah"`
- ありがとうございます arigatō gozaimasu · 谢谢 · thank you · hook zh `像"阿里嘎多 狗砸一马斯"` en `like "ah-ree-GAH-toh"`
- すみません sumimasen · 不好意思 · excuse me / sorry · hook zh `像"斯米马赛"` en `like "soo-mee-MAH-sen"`
- ごめんなさい gomen nasai · 对不起（做错了事） · I'm sorry (for a mistake)
- どうぞ dōzo · 请、给你 · please, here you go
- はい hai · 是、好 · yes

小知识：
1. 日语只有五个元音 a i u e o，读法和拼音的 a i u e o 很像（u 嘴唇不撅）；です、ます 结尾的 u 几乎不念，desu 听起来像 "dess"。
   EN: Japanese has five vowels, a i u e o, always said the same way; the u at the end of desu and masu is almost silent.
   来源 https://en.wikipedia.org/wiki/Japanese_phonology
2. すみません 用处很多：道歉、叫人、别人帮了你时说谢谢都行。想认假名，去五十音图 app 学。
   EN: Sumimasen does a lot: sorry, excuse me, and thanks when someone did something for you.
   来源 https://en.wiktionary.org/wiki/すみません

### 0-2 数字和价钱 · 场景：鲷鱼烧小摊，老板

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 老板 | いらっしゃいませ！ | Irasshaimase! | 欢迎光临！ | Welcome! | |
| 你 | これはいくらですか？ | Kore wa ikura desu ka? | 这个多少钱？ | How much is this? | 空：いくら；错：これは何歳ですか？ Kore wa nansai desu ka? 这个几岁？/ How old is this? → 老板：何歳？たい焼きですよ！ Nansai? Taiyaki desu yo! 几岁？这是鲷鱼烧呀！/ How old? It's a taiyaki! |
| 老板 | 一つ二百円です。 | Hitotsu nihyaku en desu. | 一个两百日元。 | 200 yen each. | |
| 你 | 二つください。 | Futatsu kudasai. | 请给我两个。 | Two, please. | 空：二つ；错：二人ください。 Futari kudasai. 请给我两个人。/ Two people, please. → 老板：二人？人は売っていませんよ！ Futari? Hito wa utte imasen yo! 两个人？我们不卖人呀！/ We don't sell people! |
| 老板 | 四百円です。 | Yonhyaku en desu. | 四百日元。 | That's 400 yen. | |
| 你 | カードは使えますか？ | Kādo wa tsukaemasu ka? | 能刷卡吗？ | Can I pay by card? | |
| 老板 | すみません、現金だけです。 | Sumimasen, genkin dake desu. | 不好意思，只收现金。 | Sorry, cash only. | |
| 你 | はい、五百円。 | Hai, gohyaku en. | 好，五百日元。 | Here, 500 yen. | 动作：递一枚硬币 |
| 老板 | 百円のお返しです。 | Hyaku en no okaeshi desu. | 找您一百日元。 | 100 yen change. | |

热身教卡：
- 一〜十：一 ichi 二 ni 三 san 四 yon 五 go 六 roku 七 nana 八 hachi 九 kyū 十 jū（一张卡，点一下读一个）
- 一つ hitotsu · 二つ futatsu · 三つ mittsu · 一个、两个、三个 · one, two, three (things) · hook zh `像"希托此"`（一つ） en `like "hee-TOH-tsoo"`
- いくら ikura · 多少钱 · how much
- ください kudasai · 请给我 · please (give me) · hook zh `像"库达赛"` en `like "koo-dah-sigh"`
- 円 en · 日元 · yen
- 現金 genkin · 现金 · cash

小知识：
1. "日元"在日语里念 en，不念 yen；价签上写"円"。EN: Japanese say "en", not "yen"; price tags say 円.
   来源 https://en.wikipedia.org/wiki/Japanese_yen
2. 小店和小摊常常只收现金，大城市以外更常见，身上带点现金。EN: Small shops and stalls may take cash only; carry some.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/
3. 数东西用 一つ二つ，数人用 一人 二人（hitori futari），说错了意思就变了。EN: Count things with hitotsu, futatsu; count people with hitori, futari.
   来源 https://en.wikipedia.org/wiki/Japanese_counter_word

### 0-3 救命十句 · 场景：路口，一位路人

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません！ | Sumimasen! | 不好意思！ | Excuse me! | 空：すみません |
| 路人 | はい？ | Hai? | 嗯？ | Yes? | |
| 你 | 英語は大丈夫ですか？ | Eigo wa daijōbu desu ka? | 你会说英语吗？ | Do you speak English? | 选 lang：换 中国語は大丈夫ですか？ Chūgokugo wa daijōbu desu ka? 你会说中文吗？/ Do you speak Chinese?；错：英語は大好きですか？ Eigo wa daisuki desu ka? 你很爱英语吗？/ Do you love English? → 路人：大好き？うーん、普通です。 Daisuki? Ūn, futsū desu. 很爱？嗯……一般吧。/ Love it? Hmm, it's okay. |
| 路人 | ちょっとだけ…… | Chotto dake... | 一点点…… | Just a little... | |
| 你 | トイレはどこですか？ | Toire wa doko desu ka? | 厕所在哪儿？ | Where's the restroom? | 空：どこ；错：トイレはいくらですか？ Toire wa ikura desu ka? 厕所多少钱？/ How much is the restroom? → 路人：いくら？……無料ですよ！ Ikura? ... Muryō desu yo! 多少钱？……免费的呀！/ How much? ...It's free! |
| 路人 | あの駅の中です。 | Ano eki no naka desu. | 在那个车站里面。 | Inside that station. | |
| 你 | すみません、わかりません。 | Sumimasen, wakarimasen. | 不好意思，我听不懂。 | Sorry, I don't understand. | 空：わかりません |
| 路人 | あそこ！駅！ | Asoko! Eki! | 那儿！车站！ | Over there! The station! | 动作：指 |
| 你 | ああ、駅！ありがとうございます！ | Ā, eki! Arigatō gozaimasu! | 哦，车站！谢谢！ | Oh, the station! Thank you! | |
| 路人 | いいえ。 | Iie. | 不客气。 | No problem. | |

救命十句（学完固定在短语本顶上）：
こんにちは · ありがとうございます · すみません · これをください · いくらですか · トイレはどこですか · わかりません ·
英語は大丈夫ですか · カードは使えますか · 助けてください（Tasukete kudasai，救命）

热身教卡：どこ doko 哪儿 where · わかりません wakarimasen 我不懂 I'm lost（hook zh `像"瓦卡里马森"` en `like "wah-kah-ree-MAH-sen"`）·
トイレ toire 厕所 restroom · 駅 eki 车站 station · 大丈夫 daijōbu 没问题 OK / all right（hook zh `像"大概不"` en `like "dye-JOH-boo"`）· 助けて tasukete 救命 help

小知识：
1. 游客热线 050-3816-2787，24 小时，说英语、中文、韩语都行；报警 110，急救和火警 119。
   EN: Japan Visitor Hotline 050-3816-2787, 24 hours, English, Chinese and Korean. Police 110, ambulance and fire 119.
   来源 https://www.japan.travel/en/plan/hotline/
2. 别人跟你说谢谢，回一句 いいえ（不客气）就行。EN: When someone thanks you, iie ("not at all") is enough.
   来源 https://jisho.org/search/いいえ（"you're welcome; not at all"）

## 4 单元：吃

### 4-1 便利店 · 场景：便利店收银台，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 店员 | いらっしゃいませ。 | Irasshaimase. | 欢迎光临。 | Welcome. | |
| 你 | これ、お願いします。 | Kore, onegai shimasu. | 麻烦结一下这个。 | This, please. | 空：お願いします；动作：把便当和饭团放上台面 |
| 店员 | お弁当は温めますか？ | Obentō wa atatamemasu ka? | 便当要加热吗？ | Heat up your bento? | |
| 你 | はい、お願いします。 | Hai, onegai shimasu. | 好，麻烦了。 | Yes, please. | 选 heat：换 いいえ、大丈夫です。 Iie, daijōbu desu. 不用了。/ No, it's fine.；错：お弁当は食べます！ Obentō wa tabemasu! 便当我吃！/ I eat bento! → 店员：はい……あの、温めますか？ Hai... ano, atatamemasu ka? 好的……那个，要加热吗？/ Sure... um, shall I heat it? |
| 店员 | 袋はご利用ですか？ | Fukuro wa goriyō desu ka? | 要袋子吗？ | Do you need a bag? | |
| 你 | 袋はいりません。 | Fukuro wa irimasen. | 不要袋子。 | No bag, thanks. | 空：いりません；换 袋をお願いします。 Fukuro o onegai shimasu. 要个袋子。/ A bag, please.（店员：三円です。 San en desu. 三日元。/ That's 3 yen.）；错：袋はいりますか？ Fukuro wa irimasu ka? 你要袋子吗？/ Do you need a bag? → 店员：え、わたしですか？ E, watashi desu ka? 啊？问我吗？/ Huh, me? |
| 店员 | お箸はおつけしますか？ | Ohashi wa otsuke shimasu ka? | 要筷子吗？ | Chopsticks? | |
| 你 | はい、お願いします。 | Hai, onegai shimasu. | 好，麻烦了。 | Yes, please. | |
| 店员 | 六百五十円です。 | Roppyaku gojū en desu. | 六百五十日元。 | That's 650 yen. | 加了袋子是 653 円 |
| 你 | カードで。 | Kādo de. | 刷卡。 | By card. | 选 pay：换 IC カードで。 Aishī kādo de. 用 IC 卡。/ With my IC card.；換 現金で。 Genkin de. 付现金。/ Cash. |
| 店员 | ありがとうございました。 | Arigatō gozaimashita. | 谢谢惠顾。 | Thank you. | |

热身教卡：お弁当 obentō 便当 boxed meal · 温める atatameru 加热 heat up（hook zh `像"阿他他每路"` en `like "ah-tah-tah-MEH-roo"`）·
袋 fukuro 袋子 bag · いりません irimasen 不要 I don't need it · お箸 ohashi 筷子 chopsticks · お願いします onegai shimasu 麻烦您 please
（hook zh `像"哦内该西马斯"` en `like "oh-neh-gai shee-mas"`）

小知识：
1. 买便当，店员常问"温めますか"（要加热吗），用店里的微波炉热好给你。EN: With a bento, the clerk often asks "atatamemasu ka?": shall I heat it?
   来源 https://livejapan.com/en/in-tokyo/in-pref-tokyo/in-akihabara/article-a0001719/
2. 商店的袋子一般要另外付钱，可以自己带个袋子。EN: Shops usually charge for bags; bring your own.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/

### 4-2 拉面店 · 场景：门口的券机，然后吧台，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 店员 | いらっしゃいませ！食券をどうぞ。 | Irasshaimase! Shokken o dōzo. | 欢迎！请先买餐券。 | Welcome! Get a ticket first. | 动作：指门口的券机 |
| 你 | おすすめはどれですか？ | Osusume wa dore desu ka? | 推荐哪个？ | Which do you recommend? | 空：おすすめ；错：おすすめは誰ですか？ Osusume wa dare desu ka? 推荐谁？/ Who do you recommend? → 店员：誰？……ラーメンですよ！ Dare? ... Rāmen desu yo! 谁？……是拉面呀！/ Who? ...It's the ramen! |
| 店员 | 醤油ラーメンです。左上のボタンです。 | Shōyu rāmen desu. Hidariue no botan desu. | 酱油拉面。左上角那个键。 | The shoyu ramen. Top left button. | |
| 你 | これ、お願いします。 | Kore, onegai shimasu. | 给您。 | Here you go. | 动作：递餐券 |
| 店员 | 麺の硬さはどうしますか？ | Men no katasa wa dō shimasu ka? | 面要多硬？ | How firm for the noodles? | |
| 你 | 固めでお願いします。 | Katame de onegai shimasu. | 硬一点。 | Firm, please. | 选 men：换 普通でお願いします。 Futsū de onegai shimasu. 正常的。/ Regular, please.；換 柔らかめでお願いします。 Yawarakame de onegai shimasu. 软一点。/ Soft, please.；错：熱めでお願いします。 Atsume de onegai shimasu. 烫一点。/ Hotter, please. → 店员：熱め？ラーメンはいつも熱いですよ！ Atsume? Rāmen wa itsumo atsui desu yo! 烫一点？拉面一直都是烫的呀！/ Hotter? Ramen is always hot! |
| 店员 | お待たせしました！ | Omatase shimashita! | 让您久等了！ | Here you are! | 动作：上拉面，碗冒热气 |
| 你 | いただきます！ | Itadakimasu! | 我开动了！ | Let's eat! | 空：いただきます |
| 你 | ごちそうさまでした！ | Gochisōsama deshita! | 谢谢款待！ | Thanks for the meal! | 动作：碗空了；错：いただきます！ → 店员：え、もう一杯ですか？ E, mō ippai desu ka? 啊，再来一碗？/ Oh, another bowl? |
| 店员 | ありがとうございました！ | Arigatō gozaimashita! | 谢谢光临！ | Thank you! | |

热身教卡：食券 shokken 餐券 meal ticket · おすすめ osusume 推荐 recommendation · 麺 men 面 noodles ·
固め katame 硬一点 firm · いただきます itadakimasu 我开动了 (said before eating)（hook zh `像"一他大key马斯"` en `like "ee-tah-dah-kee-mas"`）·
ごちそうさまでした gochisōsama deshita 谢谢款待 (said after eating)

小知识：
1. 很多拉面店在门口放一台券机：先按键买餐券，再把券交给店员。EN: Many ramen shops have a ticket machine at the door: buy a ticket, then hand it over.
   来源 https://en.wikipedia.org/wiki/Shokken
2. 吃之前说 いただきます，吃完说 ごちそうさまでした，离开时对店员说也是一句谢谢。EN: Say itadakimasu before eating and gochisōsama deshita after; it also thanks the staff as you leave.
   来源 https://en.wikipedia.org/wiki/Customs_and_etiquette_in_Japanese_dining

### 4-3 居酒屋 · 场景：红灯笼，吧台，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 店员 | いらっしゃいませ！何名様ですか？ | Irasshaimase! Nanmei-sama desu ka? | 欢迎！几位？ | Welcome! How many? | |
| 你 | 一人です。 | Hitori desu. | 一位。 | Just one. | 空：一人；错：一つです。 Hitotsu desu. 一个。/ One (thing). → 店员：一つ？……あ、お一人様ですね！ Hitotsu? ... A, ohitori-sama desu ne! 一个？……哦，一位是吧！/ One... thing? Oh, one person! |
| 店员 | お飲み物は？ | Onomimono wa? | 喝点什么？ | Something to drink? | |
| 你 | ビールをお願いします。 | Bīru o onegai shimasu. | 要啤酒。 | A beer, please. | 选 drink：换 ウーロン茶をお願いします。 Ūroncha o onegai shimasu. 要乌龙茶。/ Oolong tea, please.；错：ビルをお願いします。 Biru o onegai shimasu. 要一栋楼。/ A building, please. → 店员：ビル？……あ、ビールですね！ Biru? ... A, bīru desu ne! 大楼？……哦，是啤酒吧！/ A building? ...Oh, you mean beer! |
| 店员 | お通しです。 | Otōshi desu. | 这是开胃小菜。 | Here's your starter. | 动作：放下一小碟 |
| 你 | これは何ですか？ | Kore wa nan desu ka? | 这是什么？ | What's this? | 空：何 |
| 店员 | 最初に出る小皿です。三百円です。 | Saisho ni deru kozara desu. Sanbyaku en desu. | 一开始上的小菜，三百日元。 | A small starter dish. It's 300 yen. | |
| 你（菜单） | 焼き鳥と枝豆をください。 | Yakitori to edamame o kudasai. | 要烤鸡串和毛豆。 | Yakitori and edamame, please. | 菜单 `free`，选两样：焼き鳥 yakitori 烤鸡串 600円 · 枝豆 edamame 毛豆 400円 · 唐揚げ karaage 炸鸡块 650円。选的带进账单 |
| 店员 | かしこまりました！ | Kashikomarimashita! | 好的！ | Certainly! | 原稿是 はい、喜んで（只是一些连锁店的口头禅），换成店员通用的说法 |
| 你 | すみません、お会計お願いします。 | Sumimasen, okaikei onegai shimasu. | 不好意思，买单。 | Excuse me, the check, please. | 空：お会計；错：ごちそうさまでした！（起身就走）→ 店员：あの、お会計がまだです！ Ano, okaikei ga mada desu! 那个，您还没买单呢！/ Um, you haven't paid yet! |
| 店员 | 全部で千八百五十円です。 | Zenbu de sen happyaku gojū en desu. | 一共一千八百五十日元。 | 1,850 yen in total. | 金额按选的菜算：お通し 300 + 饮料（啤酒 550 / 乌龙茶 350）+ 两样菜。示例 = 300 + 550 + 600 + 400 |
| 你 | カードで。ごちそうさまでした！ | Kādo de. Gochisōsama deshita! | 刷卡。谢谢款待！ | By card. Thanks for the meal! | |
| 店员 | ありがとうございました！ | Arigatō gozaimashita! | 谢谢光临！ | Thank you! | |

账单画面：同中文课，一行一样（お通し、饮料、两样菜），没有小费那一行；底下一行"税込"（含税）。

热身教卡：ビール bīru 啤酒 beer · ビル biru 大楼 building（长音不一样，意思就变了）· お通し otōshi 开胃小菜 starter dish ·
お会計 okaikei 买单 the check（hook zh `像"哦卡一KEI"` en `like "oh-kai-kay"`）· 焼き鳥 yakitori 烤鸡串 · 枝豆 edamame 毛豆

小知识：
1. 居酒屋坐下就会上一小碟菜（お通し），它要收钱，算是座位费。EN: An izakaya brings a small dish (otōshi) when you sit down; it's charged, like a table fee.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/
2. 日本吃饭、坐出租车、住酒店都不给小费。EN: No tipping in Japan: restaurants, taxis, hotels.
   来源 https://www.japan.travel/en/plan/tipping-in-japan/
3. 日语的长音很重要：ビール（啤酒）和 ビル（大楼）只差一个长音。EN: Long vowels matter: bīru is beer, biru is a building.
   来源 https://en.wikipedia.org/wiki/Japanese_phonology（长短元音区分词义）
4. 2021 年 4 月起，日本的价签和菜单必须标含税的价钱。EN: Since April 2021, prices on tags and menus must include tax.
   来源 https://www.nippon.com/en/articles/-/17964

---

以下 1-3、5、6 单元，2026-12-04 Claude 写（owner 同日确认了大纲）。格式同上。

## 1 单元：落地

### 1-1 入境 · 场景：机场入境柜台，审查官

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 审查官 | パスポートをお願いします。 | Pasupōto o onegai shimasu. | 请出示护照。 | Passport, please. | |
| 你 | はい、どうぞ。 | Hai, dōzo. | 给您。 | Here you go. | 空：どうぞ |
| 审查官 | 入国の目的は？ | Nyūkoku no mokuteki wa? | 入境目的是？ | Purpose of your visit? | |
| 你 | 観光です。 | Kankō desu. | 观光。 | Sightseeing. | 空：観光；错：仕事です。 Shigoto desu. 工作。/ Work. → 审查官：仕事？ビザはありますか？ Shigoto? Biza wa arimasu ka? 工作？有签证吗？/ Work? Do you have a visa? |
| 审查官 | 何日間いますか？ | Nannichikan imasu ka? | 待几天？ | How many days are you staying? | |
| 你 | 五日間です。 | Itsukakan desu. | 五天。 | Five days. | 空：五日間；错：五年です。 Gonen desu. 五年。/ Five years. → 审查官：五年？！ Gonen?! 五年？！/ Five years?! |
| 审查官 | どこに泊まりますか？ | Doko ni tomarimasu ka? | 住在哪儿？ | Where are you staying? | |
| 你 | 浅草のホテルです。 | Asakusa no hoteru desu. | 浅草的酒店。 | A hotel in Asakusa. | |
| 审查官 | はい。ようこそ日本へ。 | Hai. Yōkoso Nihon e. | 好了。欢迎来到日本。 | All set. Welcome to Japan. | 动作：盖章，递回护照 |

热身教卡：パスポート pasupōto 护照 passport · 観光 kankō 观光 sightseeing（hook zh `像"抗口"` en `like "kahn-koh"`）·
五日間 itsukakan 五天 five days · ホテル hoteru 酒店 hotel · 泊まる tomaru 住（一晚）stay the night · 仕事 shigoto 工作 work

小知识：
1. 2024 年访日游客 3,687 万人次，创历史新高。EN: Japan had a record 36.87 million visitors in 2024.
   来源 https://www.jnto.go.jp/news/press/20250115_monthly.html
2. 天数的说法不规则：二日 futsuka、三日 mikka、五日 itsuka，和数东西的 一つ二つ 一样，要单独记。EN: Day counts are irregular: futsuka, mikka, itsuka.
   来源 https://en.wikipedia.org/wiki/Japanese_counter_word

### 1-2 买 IC 卡，问去浅草的车 · 场景：机场车站的窗口，站务员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | IC カードを買いたいです。 | Aishī kādo o kaitai desu. | 我想买 IC 卡。 | I'd like to buy an IC card. | 空：買いたい |
| 站务员 | はい。いくらチャージしますか？ | Hai. Ikura chāji shimasu ka? | 好的。充多少钱？ | Sure. How much to load? | |
| 你 | 二千円お願いします。 | Nisen en onegai shimasu. | 充两千日元。 | 2,000 yen, please. | 选 charge：换 三千円お願いします。 Sanzen en onegai shimasu. 充三千日元。/ 3,000 yen, please.；错：二千人お願いします。 Nisen nin onegai shimasu. 两千个人。/ 2,000 people, please. → 站务员：二千人？……二千円ですね。 Nisen nin? ... Nisen en desu ne. 两千个人？……是两千日元吧。/ 2,000 people? ...You mean 2,000 yen. |
| 站务员 | はい、どうぞ。 | Hai, dōzo. | 好了，给您。 | Here you go. | 动作：递卡 |
| 你 | 浅草に行きたいです。 | Asakusa ni ikitai desu. | 我想去浅草。 | I want to go to Asakusa. | 空：行きたい；错：浅草に来たいです。 Asakusa ni kitai desu. 我想来浅草。/ I want to come to Asakusa. → 站务员：来たい？……行きたい、ですね。 Kitai? ... Ikitai, desu ne. 想来？……是想去吧。/ Come? ...You mean go. |
| 站务员 | 一番線の電車です。 | Ichibansen no densha desu. | 坐 1 号站台的车。 | The train on platform 1. | |
| 站务员 | 乗り換えはありません。 | Norikae wa arimasen. | 不用换乘。 | No transfers. | 机场选羽田：京急有直通浅草的车，但不是每班都直通（[都营交通](https://www.kotsu.metro.tokyo.jp/eng/guides/airportaccess/)）；课里不提线路名，站务员说的是他推荐的那一班 |
| 你 | 乗り換えなしですね。 | Norikae nashi desu ne. | 不用换乘，对吧。 | No transfers, right? | 空：乗り換え |
| 站务员 | はい、そうです。 | Hai, sō desu. | 对，是的。 | Yes, that's right. | |

热身教卡：IC カード aishī kādo IC 卡 IC card · チャージ chāji 充值 top up · 買いたい kaitai 想买 want to buy ·
行きたい ikitai 想去 want to go · 番線 bansen 号站台 platform · 乗り換え norikae 换乘 transfer（hook zh `像"挪里卡诶"` en `like "no-ree-kah-eh"`）

小知识：
1. IC 卡充了钱，坐电车、坐公交都能刷，很多便利店也能用它付钱。EN: A topped-up IC card works on trains and buses and pays at many convenience stores.
   来源 https://www.japan.travel/en/plan/ic-card/
2. 想做的事说"〜たいです"：行きたいです（想去）、買いたいです（想买）。EN: "I want to ..." is -tai desu: ikitai desu, kaitai desu.
   来源 https://en.wiktionary.org/wiki/たい

### 1-3 出租车去酒店 · 场景：出租车里，司机

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 司机 | どちらまで？ | Dochira made? | 去哪儿？ | Where to? | 动作：后门自己打开 |
| 你 | このホテルまでお願いします。 | Kono hoteru made onegai shimasu. | 请到这家酒店。 | To this hotel, please. | 空：まで；动作：给司机看手机上的地址；错：このホテルをお願いします。 Kono hoteru o onegai shimasu. 我要这家酒店。/ I'd like this hotel. → 司机：ホテルを？……買うんですか？ Hoteru o? ... Kaun desu ka? 要这家酒店？……您要买下来？/ The hotel? ...You're buying it? |
| 司机 | はい。シートベルトをお願いします。 | Hai. Shītoberuto o onegai shimasu. | 好。请系安全带。 | Okay. Seat belt, please. | |
| 司机 | 着きました。三千二百円です。 | Tsukimashita. Sanzen nihyaku en desu. | 到了。三千二百日元。 | We're here. 3,200 yen. | |
| 你 | カードで払えますか？ | Kādo de haraemasu ka? | 能刷卡吗？ | Can I pay by card? | 空：払えます |
| 司机 | はい、大丈夫です。 | Hai, daijōbu desu. | 可以，没问题。 | Yes, that's fine. | |
| 你 | ありがとうございました。 | Arigatō gozaimashita. | 谢谢您。 | Thank you. | 错：これ、チップです！ Kore, chippu desu! 这是小费！/ Here's a tip! → 司机：いえいえ、チップはいりませんよ！ Ie ie, chippu wa irimasen yo! 不不，小费不用的！/ No, no, no tip needed! |
| 司机 | ドアが開きます。お気をつけて。 | Doa ga akimasu. Oki o tsukete. | 门要开了。慢走。 | The door's opening. Take care. | 动作：后门自己打开 |

热身教卡：どちらまで dochira made 去哪儿 where to · まで made 到 to, as far as · 払う harau 付钱 pay ·
着きました tsukimashita 到了 we're here · ドア doa 门 door · チップ chippu 小费 tip

小知识：
1. 出租车的门自己开关，上下车别自己拉。EN: Taxi doors open and close by themselves; don't touch them.
   来源 https://www.japan.travel/en/plan/getting-around/taxis
2. 司机不要小费；大城市的出租车一般能刷卡，乡下可能只收现金。EN: Drivers don't take tips; city taxis usually take cards, country ones may not.
   来源同上

## 2 单元：出行

### 2-1 地铁换乘 · 场景：浅草站的站台，站员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません、新宿に行きたいです。 | Sumimasen, Shinjuku ni ikitai desu. | 不好意思，我想去新宿。 | Excuse me, I want to go to Shinjuku. | 空：新宿 |
| 站员 | 赤坂見附で乗り換えです。 | Akasaka-mitsuke de norikae desu. | 在赤坂见附换乘。 | Change at Akasaka-mitsuke. | 银座线到赤坂见附，同站台换丸之内线去新宿（赤坂见附两线同方向同站台换乘：[Wikipedia](https://en.wikipedia.org/wiki/Akasaka-mitsuke_Station)；丸之内线有新宿站 M08：[东京地铁](https://www.tokyometro.jp/lang_en/station/line_marunouchi/index.html)） |
| 你 | もう一度お願いします。 | Mō ichido onegai shimasu. | 请再说一遍。 | Once more, please. | 空：もう一度；错：もう一つお願いします。 Mō hitotsu onegai shimasu. 再来一个。/ One more, please. → 站员：もう一つ？……あ、もう一度ですね。 Mō hitotsu? ... A, mō ichido desu ne. 再来一个？……哦，是再说一遍吧。/ One more? ...Oh, say it again. |
| 站员 | あかさか、みつけ、です。 | Akasaka, mitsuke, desu. | 赤坂——见附。 | Aka-saka, mi-tsuke. | 动作：放慢说 |
| 你 | 新宿まで何分ですか？ | Shinjuku made nanpun desu ka? | 到新宿要几分钟？ | How many minutes to Shinjuku? | 空：何分；错：新宿まで何円ですか？ Shinjuku made nan'en desu ka? 到新宿几日元？/ How many yen to Shinjuku? → 站员：お金ですか？IC カードで大丈夫ですよ。 Okane desu ka? Aishī kādo de daijōbu desu yo. 问钱吗？刷 IC 卡就行。/ The fare? Your IC card covers it. |
| 站员 | 三十分ぐらいです。 | Sanjuppun gurai desu. | 三十分钟左右。 | About 30 minutes. | |
| 你 | わかりました。ありがとうございます！ | Wakarimashita. Arigatō gozaimasu! | 明白了。谢谢！ | Got it. Thank you! | |

热身教卡：乗り換え norikae 换乘 transfer · もう一度 mō ichido 再一次 once more（hook zh `像"某一七都"` en `like "moh ee-chee-doh"`）·
何分 nanpun 几分钟 how many minutes · 電車 densha 电车 train · 〜線 sen 〜线 line · わかりました wakarimashita 明白了 got it

小知识：
1. 电车里不打电话，说话小声，耳机音量放低。EN: On trains, no phone calls; keep your voice and your headphones low.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/

### 2-2 问路去浅草寺 · 场景：雷门前，一位路人

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません、浅草寺はどちらですか？ | Sumimasen, Sensōji wa dochira desu ka? | 不好意思，浅草寺往哪边走？ | Excuse me, which way is Sensoji? | 空：どちら；错：浅草寺はどなたですか？ Sensōji wa donata desu ka? 浅草寺是哪位？/ Who is Sensoji? → 路人：どなた？お寺ですよ！ Donata? Otera desu yo! 哪位？是座寺呀！/ Who? It's a temple! |
| 路人 | この門をくぐって、まっすぐです。 | Kono mon o kugutte, massugu desu. | 穿过这个门，一直往前。 | Through this gate, straight on. | |
| 你 | まっすぐですね。 | Massugu desu ne. | 一直走，对吧。 | Straight ahead, right? | 空：まっすぐ；错：右ですね。 Migi desu ne. 往右，对吧。/ Right, then? → 路人：いいえ、まっすぐ！ Iie, massugu! 不，一直走！/ No, straight! |
| 路人 | はい。両側にお店がたくさんありますよ。 | Hai. Ryōgawa ni omise ga takusan arimasu yo. | 对。两边有好多小店哦。 | Yes. Lots of shops on both sides. | |
| 你 | 歩いて何分ですか？ | Aruite nanpun desu ka? | 走路要几分钟？ | How long on foot? | 空：歩いて |
| 路人 | 五分ぐらいです。 | Gofun gurai desu. | 五分钟左右。 | About five minutes. | |
| 你 | ありがとうございます！ | Arigatō gozaimasu! | 谢谢！ | Thank you! | |
| 路人 | いいえ。楽しんでくださいね！ | Iie. Tanoshinde kudasai ne! | 不客气。玩得开心！ | No problem. Have fun! | |

热身教卡：どちら dochira 哪边 which way · まっすぐ massugu 一直往前 straight on（hook zh `像"马苏古"` en `like "mahs-SOO-goo"`）·
右 migi 右 right · 左 hidari 左 left · 歩いて aruite 走路 on foot · お寺 otera 寺庙 temple

小知识：
1. 浅草寺是东京最古老的寺院。EN: Sensoji is the oldest temple in Tokyo.
   来源 https://www.senso-ji.jp/english/
2. どちら 是 どこ 的客气说法（哪边、哪里）。EN: Dochira is the polite form of doko, "where / which way".
   来源 https://en.wiktionary.org/wiki/どちら

### 2-3 新干线去京都 · 场景：东京站售票处，站务员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 站务员 | 次の方、どうぞ。 | Tsugi no kata, dōzo. | 下一位，请。 | Next, please. | |
| 你 | 京都まで、大人一枚お願いします。 | Kyōto made, otona ichimai onegai shimasu. | 到京都，一张成人票。 | One adult to Kyoto, please. | 空：一枚；错：京都まで、子供一枚お願いします。 Kyōto made, kodomo ichimai onegai shimasu. 到京都，一张儿童票。/ One child to Kyoto, please. → 站务员：子供……ですか？ Kodomo... desu ka? 儿童……票？/ A child... ticket? |
| 站务员 | 指定席ですか、自由席ですか？ | Shiteiseki desu ka, jiyūseki desu ka? | 对号座还是自由座？ | Reserved or non-reserved? | |
| 你 | 指定席でお願いします。 | Shiteiseki de onegai shimasu. | 要对号座。 | Reserved, please. | 选 seat：换 自由席でお願いします。 Jiyūseki de onegai shimasu. 要自由座。/ Non-reserved, please. |
| 站务员 | 窓側と通路側、どちらがいいですか？ | Madogawa to tsūrogawa, dochira ga ii desu ka? | 靠窗还是靠过道？ | Window or aisle? | 选了自由座时这一句和下一句跳过（`待定`：看 lo-course 能不能按选项跳行；不能就只留对号座） |
| 你 | 窓側をお願いします。 | Madogawa o onegai shimasu. | 要靠窗的。 | Window, please. | 选 side：换 通路側をお願いします。 Tsūrogawa o onegai shimasu. 要靠过道的。/ Aisle, please. |
| 你 | 富士山は見えますか？ | Fujisan wa miemasu ka? | 能看到富士山吗？ | Can I see Mt Fuji? | 空：見えます |
| 站务员 | 晴れたら、右側に見えますよ。 | Haretara, migigawa ni miemasu yo. | 天晴的话，在右边能看到。 | If it's clear, on the right. | 东京往京都方向富士山在右侧（E 座），开车约 40 分钟后，要天晴：[JR Pass](https://www.jrpass.com/blog/mount-fuji-from-the-shinkansen-which-side-which-seat-and-when-to-look) |
| 你 | やった！ありがとうございます！ | Yatta! Arigatō gozaimasu! | 太好了！谢谢！ | Yay! Thank you! | |

热身教卡：指定席 shiteiseki 对号座 reserved seat（hook zh `像"西忒一塞key"`）· 自由席 jiyūseki 自由座 non-reserved seat ·
窓側 madogawa 靠窗 window side · 通路側 tsūrogawa 靠过道 aisle side · 大人 otona 成人 adult · 一枚 ichimai 一张 one (ticket)

小知识：
1. 新干线有自由座、对号座和更贵的绿色车厢（Green Car）；有的车次只有对号座。EN: Shinkansen have non-reserved, reserved and Green Car seats; some trains are reserved only.
   来源 https://www.japan.travel/en/plan/getting-around/shinkansen
2. 车票、纸张这种薄的东西用"枚"数：一枚、二枚。EN: Flat things like tickets and paper are counted with -mai: ichimai, nimai.
   来源 https://en.wiktionary.org/wiki/枚

## 3 单元：住

### 3-1 入住 · 场景：东京的酒店前台

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 前台 | いらっしゃいませ。 | Irasshaimase. | 欢迎光临。 | Welcome. | |
| 你 | チェックインお願いします。 | Chekkuin onegai shimasu. | 我办入住。 | Check-in, please. | 空：チェックイン |
| 前台 | ご予約のお名前は？ | Goyoyaku no onamae wa? | 预订的名字是？ | The name on the reservation? | |
| 你 | 名前はこれです。 | Namae wa kore desu. | 名字是这个。 | Here's my name. | 动作：给前台看手机上的预订；空：名前 |
| 前台 | 三泊ですね。パスポートを拝見します。 | Sanpaku desu ne. Pasupōto o haiken shimasu. | 住三晚对吧。请让我看一下护照。 | Three nights. May I see your passport? | |
| 你 | はい、どうぞ。 | Hai, dōzo. | 给您。 | Here you go. | |
| 前台 | コピーを取らせていただきます。 | Kopī o torasete itadakimasu. | 我复印一下。 | I'll make a copy. | |
| 你 | 朝ごはんは何時からですか？ | Asagohan wa nanji kara desu ka? | 早饭几点开始？ | What time does breakfast start? | 空：何時；错：见表下的备注 |
| 前台 | 七時から十時までです。 | Shichiji kara jūji made desu. | 七点到十点。 | From 7 to 10. | |
| 前台 | お部屋は八階です。ごゆっくりどうぞ。 | Oheya wa hachikai desu. Goyukkuri dōzo. | 房间在八楼。请好好休息。 | Your room is on the 8th floor. Enjoy your stay. | |

备注：朝ごはん那句的 `wrong` 用 朝ごはんは何歳からですか？ Asagohan wa nansai kara desu ka? 早饭几岁开始？/ Breakfast from what age? →
前台：何歳？……何時、ですね。七時からです。 Nansai? ... Nanji, desu ne. Shichiji kara desu. 几岁？……是几点吧。七点开始。/ What age? ...You mean what time. From seven.
（何時 nanji 和 何歳 nansai 只差一个音，0-2 已经出现过 何歳，这里是回扣）

热身教卡：チェックイン chekkuin 办入住 check-in · 予約 yoyaku 预订 reservation（hook zh `像"哟呀库"`）· 名前 namae 名字 name ·
何時 nanji 几点 what time · 朝ごはん asagohan 早饭 breakfast · 〜階 kai 〜楼 floor

小知识：
1. 在日本没有住址的外国人入住时，酒店要看护照并复印，这是政府的规定。EN: Hotels must see and copy a foreign guest's passport; it's the law.
   来源 https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000130600_00001.html
2. "〜から〜まで"＝从……到……：七時から十時まで。EN: kara ... made = from ... to: shichiji kara jūji made.
   来源 https://en.wiktionary.org/wiki/まで

### 3-2 前台：Wi-Fi、寄存行李 · 场景：退房那天的前台

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません、Wi-Fi のパスワードは？ | Sumimasen, waifai no pasuwādo wa? | 不好意思，Wi-Fi 密码是？ | Excuse me, the Wi-Fi password? | 空：パスワード；seg 里 Wi-Fi 读 waifai（工具要允许这个拉丁词） |
| 前台 | こちらです。 | Kochira desu. | 在这里。 | Here it is. | 动作：递一张小卡片 |
| 你 | 荷物を預けてもいいですか？ | Nimotsu o azukete mo ii desu ka? | 可以寄存行李吗？ | Can I leave my luggage? | 空：預けて；错：荷物を開けてもいいですか？ Nimotsu o akete mo ii desu ka? 可以打开行李吗？/ Can I open my luggage? → 前台：え、ここで開けるんですか？ E, koko de akerun desu ka? 啊？在这儿打开？/ Huh? Open it here? |
| 前台 | はい。何時ごろ戻りますか？ | Hai. Nanji goro modorimasu ka? | 可以。大概几点回来？ | Sure. About what time will you be back? | |
| 你 | 五時ごろです。 | Goji goro desu. | 五点左右。 | Around five. | 空：ごろ |
| 前台 | こちらが番号札です。 | Kochira ga bangōfuda desu. | 这是号码牌。 | Here's your claim tag. | 动作：递号码牌 |
| 你 | あと、ゴミはどこに捨てますか？ | Ato, gomi wa doko ni sutemasu ka? | 还有，垃圾扔哪儿？ | Also, where do I throw away trash? | 空：ゴミ |
| 前台 | こちらで捨てておきますね。 | Kochira de sutete okimasu ne. | 我们帮你扔掉。 | We'll throw it out for you. | 原稿 お預かりします 是"寄存"，用在垃圾上不对，改成 捨てておきます |
| 你 | 助かります！ | Tasukarimasu! | 帮大忙了！ | That's a big help! | |

热身教卡：パスワード pasuwādo 密码 password · 荷物 nimotsu 行李 luggage · 預ける azukeru 寄存 leave with someone（hook zh `像"阿祖开路"` en `like "ah-zoo-keh-roo"`）·
〜ごろ goro 左右 around (a time) · ゴミ gomi 垃圾 trash · 番号札 bangōfuda 号码牌 claim tag

小知识：
1. 找不到垃圾桶，就把垃圾带回酒店。EN: If there is no bin around, take your trash back with you.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/

### 3-3 日式旅馆和温泉 · 场景：京都的旅馆门口，老板娘

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 老板娘 | ようこそお越しくださいました。 | Yōkoso okoshi kudasaimashita. | 欢迎您远道而来。 | Welcome, thank you for coming. | |
| 你 | 靴はここで脱ぎますか？ | Kutsu wa koko de nugimasu ka? | 鞋在这里脱吗？ | Do I take my shoes off here? | 空：脱ぎます；错：服はここで脱ぎますか？ Fuku wa koko de nugimasu ka? 衣服在这里脱吗？/ Do I take my clothes off here? → 老板娘：ふ、服は……お風呂でどうぞ！ Fu, fuku wa... ofuro de dōzo! 衣、衣服……请到浴室再脱！/ C-clothes... in the bath, please! |
| 老板娘 | はい。スリッパをどうぞ。 | Hai. Surippa o dōzo. | 是的。请穿拖鞋。 | Yes. Here are slippers. | |
| 你 | 夕食は何時ですか？ | Yūshoku wa nanji desu ka? | 晚饭几点？ | What time is dinner? | 空：夕食 |
| 老板娘 | 六時半です。お部屋にお持ちします。 | Rokuji han desu. Oheya ni omochi shimasu. | 六点半，送到房间。 | 6:30. We'll bring it to your room. | |
| 你 | お風呂は何時までですか？ | Ofuro wa nanji made desu ka? | 浴池开到几点？ | Until when is the bath open? | 空：まで |
| 老板娘 | 夜十一時までです。浴衣でどうぞ。 | Yoru jūichiji made desu. Yukata de dōzo. | 到晚上十一点。可以穿浴衣去。 | Until 11 pm. Go in your yukata. | |
| 你 | 水着はいりますか？ | Mizugi wa irimasu ka? | 要穿泳衣吗？ | Do I need a swimsuit? | |
| 老板娘 | いいえ、水着は着ません。 | Iie, mizugi wa kimasen. | 不用，不穿泳衣。 | No, no swimsuits. | |
| 老板娘 | 先に体を洗ってくださいね。 | Saki ni karada o aratte kudasai ne. | 请先把身体洗干净哦。 | Please wash before you get in. | |
| 你 | わかりました！ | Wakarimashita! | 明白了！ | Got it! | |

热身教卡：靴 kutsu 鞋 shoes · 脱ぐ nugu 脱 take off · スリッパ surippa 拖鞋 slippers · 夕食 yūshoku 晚饭 dinner ·
お風呂 ofuro 浴池 bath · 浴衣 yukata 浴衣 cotton robe · 水着 mizugi 泳衣 swimsuit

小知识：
1. 日式旅馆和一些餐厅进门要脱鞋。EN: Take your shoes off at traditional inns and some restaurants.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/
2. 泡温泉前先洗干净身体，池子里不穿泳衣。EN: Wash before getting into the bath; no swimsuits.
   来源同上（页面原话：先彻底洗干净、冲掉肥皂再进池子；池子里不穿衣服和泳衣）

## 5 单元：买

### 5-1 药妆店退税 · 场景：药妆店收银台，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | これ、免税できますか？ | Kore, menzei dekimasu ka? | 这些能免税吗？ | Can I get these tax-free? | 空：免税；错：これ、無料できますか？ Kore, muryō dekimasu ka? 这些能免费吗？/ Can I get these for free? → 店员：無料？……免税ですね！ Muryō? ... Menzei desu ne! 免费？……是免税吧！/ Free? ...You mean tax-free! |
| 店员 | はい、五千円以上なら大丈夫です。 | Hai, gosen en ijō nara daijōbu desu. | 可以，满五千日元就行。 | Yes, from 5,000 yen. | |
| 你 | 全部でいくらですか？ | Zenbu de ikura desu ka? | 一共多少钱？ | How much altogether? | 空：全部で |
| 店员 | 税抜きで五千四百円です。 | Zeinuki de gosen yonhyaku en desu. | 不含税五千四百日元。 | 5,400 yen before tax. | |
| 店员 | パスポートをお願いします。 | Pasupōto o onegai shimasu. | 请出示护照。 | Your passport, please. | |
| 你 | はい、どうぞ。 | Hai, dōzo. | 给您。 | Here you go. | |
| 店员 | お支払いは税込みで五千九百四十円です。 | Oshiharai wa zeikomi de gosen kyūhyaku yonjū en desu. | 含税付五千九百四十日元。 | You pay 5,940 yen with tax. | 5400 × 1.1 = 5940 |
| 店员 | 税金は空港で手続きしてください。 | Zeikin wa kūkō de tetsuzuki shite kudasai. | 税到机场办手续退。 | Claim the tax back at the airport. | |
| 你 | 空港で、ですね。わかりました。 | Kūkō de, desu ne. Wakarimashita. | 在机场，对吧。明白了。 | At the airport. Got it. | 空：空港 |

热身教卡：免税 menzei 免税 tax-free · 税込み zeikomi 含税 tax included · 税抜き zeinuki 不含税 before tax ·
以上 ijō 以上 or more · 空港 kūkō 机场 airport · 手続き tetsuzuki 手续 paperwork

小知识：
1. 2026 年 11 月起：在店里先付含税价；同一家店同一天买满 5,000 日元（税前）才可以；离境时把东西带到机场，在退税终端刷护照，然后按店里说的方式拿回税钱。
   EN: Since November 2026 you pay the tax in the shop (5,000 yen or more before tax, one shop, one day); at the airport you scan your passport at a tax-free kiosk with the goods, then get the tax back the way the shop told you.
   来源 https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00028.html
2. 退税的东西不能先托运，要随身带到终端；在日本吃掉用掉的不退。EN: Carry the goods to the kiosk, don't check them in; anything used up in Japan isn't refunded.
   来源同上

### 5-2 纪念品，包成礼物 · 场景：纪念品店，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 店员 | いらっしゃいませ。 | Irasshaimase. | 欢迎光临。 | Welcome. | |
| 你 | これを三つください。 | Kore o mittsu kudasai. | 这个要三个。 | Three of these, please. | 空：三つ；错：これを三回ください。 Kore o sankai kudasai. 这个给我三次。/ This, three times, please. → 店员：三回？……三つですね！ Sankai? ... Mittsu desu ne! 三次？……是三个吧！/ Three times? ...You mean three! |
| 店员 | プレゼント用ですか？ | Purezento-yō desu ka? | 是送人的吗？ | Are they gifts? | |
| 你 | はい、別々に包んでください。 | Hai, betsubetsu ni tsutsunde kudasai. | 是的，请分开包。 | Yes, please wrap them separately. | 空：別々に；选 wrap：换 いいえ、自分用です。 Iie, jibun-yō desu. 不，自己用的。/ No, they're for me. |
| 店员 | かしこまりました。 | Kashikomarimashita. | 好的，明白。 | Certainly. | |
| 你 | これは何ですか？ | Kore wa nan desu ka? | 这是什么？ | What's this? | 动作：指一块印花的布 |
| 店员 | 手ぬぐいです。薄いタオルです。 | Tenugui desu. Usui taoru desu. | 是手巾，薄薄的毛巾。 | A tenugui. A thin towel. | |
| 你 | じゃあ、これも一つ。 | Jā, kore mo hitotsu. | 那这个也要一个。 | Then one of these too. | 空：も |

热身教卡：プレゼント用 purezento-yō 送人用 for a gift · 包む tsutsumu 包 wrap · 別々に betsubetsu ni 分开 separately ·
自分用 jibun-yō 自己用 for myself · かしこまりました kashikomarimashita 好的（店员说的） certainly · 手ぬぐい tenugui 手巾 cotton towel

小知识：
1. 手ぬぐい 是一块薄棉布，擦手、包东西、当头巾都行。EN: A tenugui is a thin cotton cloth: hand towel, wrap or headband.
   来源 https://en.wikipedia.org/wiki/Tenugui
2. かしこまりました 是店员的"好的"，比 わかりました 更客气；自己说用 わかりました 就行。EN: Kashikomarimashita is the staff's humble "certainly"; you just say wakarimashita.
   来源 https://en.wiktionary.org/wiki/畏まりました

### 5-3 试穿、换尺码 · 场景：服装店，店员

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | これ、試着してもいいですか？ | Kore, shichaku shite mo ii desu ka? | 这个可以试穿吗？ | Can I try this on? | 空：試着；错：これ、食べてもいいですか？ Kore, tabete mo ii desu ka? 这个可以吃吗？/ Can I eat this? → 店员：た、食べ物じゃないです！ Ta, tabemono ja nai desu! 这、这不是吃的！/ Th-that's not food! |
| 店员 | はい、こちらへどうぞ。 | Hai, kochira e dōzo. | 可以，这边请。 | Sure, this way. | |
| 店员 | 靴は脱いでくださいね。 | Kutsu wa nuide kudasai ne. | 请把鞋脱了哦。 | Please take off your shoes. | 动作：试衣间门口一双拖鞋 |
| 店员 | いかがですか？ | Ikaga desu ka? | 怎么样？ | How is it? | |
| 你 | ちょっと小さいです。 | Chotto chiisai desu. | 有点小。 | It's a bit small. | 空：小さい；错：ちょっと高いです。 Chotto takai desu. 有点贵。/ It's a bit pricey. → 店员：お値段ですか？サイズは？ Onedan desu ka? Saizu wa? 是说价钱吗？尺码呢？/ The price? And the size? |
| 你 | M サイズはありますか？ | Emu saizu wa arimasu ka? | 有 M 号吗？ | Do you have a medium? | 空：ありますか |
| 店员 | はい、少々お待ちください。 | Hai, shōshō omachi kudasai. | 有，请稍等。 | Yes, one moment, please. | |
| 你 | ぴったりです！これにします。 | Pittari desu! Kore ni shimasu. | 正合适！就要这件。 | It fits! I'll take it. | 空：これにします |

热身教卡：試着 shichaku 试穿 try on（hook zh `像"西掐库"`）· 小さい chiisai 小 small · 大きい ōkii 大 big · サイズ saizu 尺码 size ·
ぴったり pittari 正合适 a perfect fit · これにします kore ni shimasu 就要这个 I'll take this one

小知识：
1. 有的店会请你脱鞋再进试衣间。EN: Some shops ask you to take your shoes off before the fitting room.
   来源 https://www.japan.travel/en/responsible-travel-guide/japanese-customs-and-etiquette/
2. 少々お待ちください 是"请稍等"，听到就等一下。EN: Shōshō omachi kudasai means "one moment, please".
   来源 https://en.wiktionary.org/wiki/少々

## 6 单元：景点和麻烦

### 6-1 神社参拜和拍照 · 场景：神社，神社的工作人员，然后一位游客

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません、写真、いいですか？ | Sumimasen, shashin, ii desu ka? | 不好意思，能拍照吗？ | Excuse me, may I take photos? | 空：写真；错：すみません、写真、売ってもいいですか？ Sumimasen, shashin, utte mo ii desu ka? 照片能卖吗？/ May I sell photos? → 工作人员：売る？！撮るだけにしてくださいね。 Uru?! Toru dake ni shite kudasai ne. 卖？！拍拍就好哦。/ Sell?! Just take them, please. |
| 工作人员 | はい。でも本殿の中はだめです。 | Hai. Demo honden no naka wa dame desu. | 可以。但正殿里面不行。 | Yes. But not inside the main hall. | |
| 你 | お参りはどうしますか？ | Omairi wa dō shimasu ka? | 怎么参拜？ | How do I pray? | 空：お参り |
| 工作人员 | お賽銭を入れて、二回お辞儀します。 | Osaisen o irete, nikai ojigi shimasu. | 投香火钱，鞠两次躬。 | Put in a coin, bow twice. | |
| 工作人员 | 二回手を叩いて、お祈りします。 | Nikai te o tataite, oinori shimasu. | 拍两下手，然后许愿。 | Clap twice, then pray. | |
| 工作人员 | 最後にもう一回お辞儀です。 | Saigo ni mō ikkai ojigi desu. | 最后再鞠一躬。 | Then one more bow. | |
| 你 | 撮ってもらえますか？ | Totte moraemasu ka? | 能帮我拍一张吗？ | Could you take my picture? | 对象换成路过的游客；动作：递手机；空：もらえますか |
| 游客 | いいですよ。はい、チーズ！ | Ii desu yo. Hai, chīzu! | 好啊。来，笑一个！ | Sure. Say cheese! | |
| 你 | ありがとうございます！ | Arigatō gozaimasu! | 谢谢！ | Thank you! | |

热身教卡：写真 shashin 照片 photo · 撮る toru 拍 take (a photo) · お参り omairi 参拜 visit and pray · お賽銭 osaisen 香火钱 coin offering ·
お辞儀 ojigi 鞠躬 bow · 二回 nikai 两次 twice

小知识：
1. 参拜的顺序（明治神宫的说明牌）：投香火钱，深鞠躬两次，在胸前慢慢拍手两次，合掌默默许愿，再深鞠躬一次。没有规定投多少钱。
   EN: At Meiji Jingu: offer a coin, bow twice, clap twice, pray, bow once more. No set amount.
   来源 https://www.mlit.go.jp/tagengo-db/en/H30-00530.html（这是明治神宫一处的说明，课里说"很多神社是这样"，不说"所有神社"）

### 6-2 药店：头疼 · 场景：药店柜台，药剂师

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | すみません、頭が痛いです。 | Sumimasen, atama ga itai desu. | 不好意思，我头疼。 | Excuse me, I have a headache. | 空：頭；选 where：换 お腹が痛いです。 Onaka ga itai desu. 我肚子疼。/ I have a stomachache.；错：頭がいいです。 Atama ga ii desu. 我脑子很好。/ I'm smart. → 药剂师：そ、それはよかったです……。どこか痛いですか？ So, sore wa yokatta desu... Doko ka itai desu ka? 那、那挺好……哪里疼吗？/ Th-that's nice... Does anything hurt? |
| 药剂师 | 熱はありますか？ | Netsu wa arimasu ka? | 发烧吗？ | Do you have a fever? | |
| 你 | いいえ、熱はありません。 | Iie, netsu wa arimasen. | 不，没发烧。 | No, no fever. | 空：ありません |
| 药剂师 | では、この薬はどうですか？ | Dewa, kono kusuri wa dō desu ka? | 那这个药怎么样？ | Then how about this medicine? | |
| 你 | どうやって飲みますか？ | Dō yatte nomimasu ka? | 怎么吃？ | How do I take it? | 空：飲みます；备注：日语里吃药说"飲む"（喝） |
| 药剂师 | 一回二錠、一日三回までです。 | Ikkai nijō, ichinichi sankai made desu. | 一次两片，一天最多三次。 | Two tablets, up to three times a day. | 课里虚构的药，不是用药建议 |
| 你 | 食後ですか？ | Shokugo desu ka? | 饭后吃吗？ | After meals? | 空：食後 |
| 药剂师 | はい、食後です。お大事に。 | Hai, shokugo desu. Odaiji ni. | 对，饭后。多保重。 | Yes, after meals. Take care. | |

热身教卡：頭 atama 头 head · お腹 onaka 肚子 stomach · 痛い itai 疼 hurts（hook zh `像"衣太"` en `like "ee-tie"`）· 熱 netsu 发烧 fever ·
薬 kusuri 药 medicine · 食後 shokugo 饭后 after meals · お大事に odaiji ni 多保重 get well soon

小知识：
1. 急救和火警打 119，报警打 110；游客热线 050-3816-2787 24 小时有中文和英文。EN: Ambulance and fire 119, police 110; Japan Visitor Hotline 050-3816-2787, 24 hours, in English and Chinese.
   来源 https://www.japan.travel/en/plan/hotline/
2. 日语"吃药"说 薬を飲む（喝药），药片也是"喝"。EN: Japanese "drink" medicine: kusuri o nomu, pills too.
   来源 https://en.wiktionary.org/wiki/飲む

### 6-3 丢了钱包，去派出所 · 场景：派出所（交番），警察

| 谁 | 日文 | 罗马字 | 中文 | English | 备注 |
|---|---|---|---|---|---|
| 你 | 財布をなくしました。 | Saifu o nakushimashita. | 我钱包丢了。 | I lost my wallet. | 空：なくしました；错：財布を買いました。 Saifu o kaimashita. 我买了个钱包。/ I bought a wallet. → 警察：買った？……よかったですね？ Katta? ... Yokatta desu ne? 买了？……那挺好的？/ Bought one? ...Good for you? |
| 警察 | どこでなくしましたか？ | Doko de nakushimashita ka? | 在哪儿丢的？ | Where did you lose it? | |
| 你 | 電車の中だと思います。 | Densha no naka da to omoimasu. | 我想是在电车上。 | On the train, I think. | 空：電車 |
| 警察 | 何色の財布ですか？ | Naniiro no saifu desu ka? | 什么颜色的钱包？ | What color is it? | |
| 你 | 黒です。 | Kuro desu. | 黑色的。 | Black. | 选 color：换 赤です。 Aka desu. 红色的。/ Red.；换 茶色です。 Chairo desu. 棕色的。/ Brown. |
| 警察 | この紙に書いてください。 | Kono kami ni kaite kudasai. | 请填一下这张表。 | Please fill in this form. | |
| 警察 | あ、駅から電話です。 | A, eki kara denwa desu. | 啊，车站来电话了。 | Oh, a call from the station. | 动作：电话响 |
| 警察 | 見つかりましたよ！ | Mitsukarimashita yo! | 找到了！ | It's been found! | |
| 你 | 本当ですか！よかった！ | Hontō desu ka! Yokatta! | 真的吗！太好了！ | Really? Thank goodness! | |

热身教卡：財布 saifu 钱包 wallet · なくす nakusu 丢 lose · 何色 naniiro 什么颜色 what color · 黒 kuro 黑 black ·
見つかる mitsukaru 找到 be found · 交番 kōban 派出所 police box（hook zh `像"抠班"`）

小知识：
1. 东西丢了可以去最近的派出所（交番），也可以打警察的失物电话 0570-550-142。EN: For lost property, go to a police box (koban) or call 0570-550-142.
   来源 https://www.japan.travel/en/plan/hotline/
2. 交番 多在车站附近和热闹的路口，门口有红灯。EN: Police boxes (kōban) sit near stations and busy corners, with a red lamp.
   来源 https://www.police.pref.kanagawa.jp/kurashi/english2/engg0001.html
