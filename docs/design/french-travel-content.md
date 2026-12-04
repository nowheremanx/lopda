# 法语·旅游篇：课程内容（0 单元和 3 单元，试玩用）

状态：初稿，2026-12-03，Claude 写。等 owner 确认大纲后再逐句审，然后转成 `registry/apps/french-travel/course/*.json`。
表里 **你** 是学的人说的句子（工具的规矩：教卡上的词必须在本课对话里出现，每课最多 6 张；一句法语和它的英文在 147 像素宽里最多两行，大约 30 个字母）；`空` = 填空题挖掉的词；`错 → 反应` = 选错时的错句和对方的反应（制造笑点，顺便教一个易错点）。
谐音（hook）只写给真正难的词，中文和英文各一个。法语排版：问号、叹号、冒号前空一格。
价钱标"示意"的是巴黎常见的价，不是查来的；小知识的来源写在每课末尾，"待查"的写进 JSON 之前必须查到，查不到就删。

## 0 单元：法语打底

### 0-1 Bonjour 先说 · 场景：面包店门口（bakerydoor），面包店老板娘（la boulangère）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 老板娘 | Bonjour ! | 你好！ | Hello! | |
| 你 | Bonjour, madame ! | 您好，女士！ | Hello, madam! | 错：Salut ! → 老板娘：Salut ? On se connaît ?（嗨？我们认识吗？/ Hi? Do we know each other?）salut 只对熟人说 |
| 老板娘 | Vous désirez ? | 您要点什么？ | What would you like? | |
| 你 | Un croissant, s'il vous plaît. | 请给我一个可颂。 | A croissant, please. | 空：croissant；错：Un croissant, au revoir. → Au revoir ? Vous venez d'arriver !（再见？您才刚来呀！/ Goodbye? You just got here!） |
| 老板娘 | Un seul ? | 只要一个？ | Just one? | |
| 你 | Oui, un seul. | 对，就一个。 | Yes, just one. | |
| 老板娘 | Voilà ! | 给您！ | Here you go! | 动作：bag，递一个纸袋 |
| 你 | Merci ! | 谢谢！ | Thank you! | |
| 老板娘 | Bonne journée ! | 祝您今天愉快！ | Have a nice day! | |
| 你 | Au revoir ! | 再见！ | Goodbye! | 错：Bonne nuit ! → Bonne nuit ? Il est huit heures du matin !（晚安？现在是早上八点！/ Good night? It's eight in the morning!） |

教卡：
- bonjour · 你好 / hello · 蹦猪 / bohn-ZHOOR
- merci · 谢谢 / thank you · 梅西 / mair-SEE
- s'il vous plaît · 请 / please · 西尔武普雷 / seel voo PLEH
- au revoir · 再见 / goodbye · 哦何哇 / oh ruh-VWAHR
- madame · 女士 / madam（无谐音）
- oui · 是 / yes · 喂 / we

小知识：在法国，进店先说 Bonjour，再说要什么；不打招呼直接开口会显得没礼貌。来源：[Connexion France](https://www.connexionfrance.com/magazine/five-things-they-do-not-tell-you-about-shopping-in-france/669745)（大商场和超市例外）。

### 0-2 怎么读 · 场景：塞纳河边的旧书摊（bookstall），书摊老板（le bouquiniste）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 老板 | Bonjour ! Vous visitez Paris ? | 你好！来巴黎玩？ | Hello! Visiting Paris? | |
| 你 | Oui ! Où est la rue Bonaparte ? | 对！波拿巴街在哪儿？ | Yes! Where is Rue Bonaparte? | 空：rue；错：Oui ! Où est la roue Bonaparte ? → La roue ? Une roue, c'est pour un vélo !（轮子？轮子是自行车上的！/ A wheel? Wheels are for bikes!）u 和 ou 说错就是另一个词 |
| 老板 | C'est tout droit. | 一直往前走。 | It's straight ahead. | 动作：point |
| 老板 | Là-bas, il y a du bon pain ! | 那边有好吃的面包！ | There's good bread over there! | |
| 你 | Et du bon vin ? | 还有好酒吗？ | And good wine? | 空：vin；错：Et du bon vent ? → Du vent ? Ah, le vent, c'est gratuit !（风？风倒是不要钱！/ Wind? Well, the wind is free!）vin 和 vent 都是鼻音，元音不一样 |
| 老板 | Bien sûr ! C'est Paris ! | 当然！这可是巴黎！ | Of course! This is Paris! | |
| 你 | Merci, bonne journée ! | 谢谢，祝您今天愉快！ | Thanks, have a nice day! | |

教卡（每张教一条读音规矩）：
- Paris · 巴黎 / Paris · 巴黎（s 不读）/ pa-REE (no s)
- rue · 街 / street · 撅嘴说"吕" / "ew" with round lips
- où · 哪里 / where · 乌 / oo
- pain · 面包 / bread · 鼻音的"潘" / "pan", nasal
- vin · 葡萄酒 / wine · 鼻音的"万" / "van", nasal
- bon · 好 / good · 鼻音的"蹦" / "bohn", nasal

小知识：法语词尾的辅音字母大多不读：Paris 读"巴黎"，不读 s。但 c、r、f、l 常常要读（avec、bonjour、neuf、il）。
来源：[Wikipedia: French orthography](https://en.wikipedia.org/wiki/French_orthography)（词尾辅音，"CaReFuL" 规则）。

### 0-3 数字和价钱 · 场景：市场水果摊（fruitstall），摊主（le marchand）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 摊主 | Bonjour ! Des pêches ? | 你好！要桃子吗？ | Hello! Some peaches? | |
| 你 | Oui ! C'est combien ? | 要！多少钱？ | Yes! How much? | 空：combien |
| 摊主 | Trois euros le kilo. | 三欧一公斤。 | Three euros a kilo. | 价格示意 |
| 你 | Deux kilos, s'il vous plaît. | 请给我两公斤。 | Two kilos, please. | 空：Deux；错：Dix kilos, s'il vous plaît. → Dix kilos ? Vous avez très faim !（十公斤？您可真饿！/ Ten kilos? You must be hungry!） |
| 摊主 | Et avec ceci ? | 还要别的吗？ | Anything else? | |
| 你 | C'est tout, merci. | 就这些，谢谢。 | That's all, thanks. | |
| 摊主 | Six euros, s'il vous plaît. | 一共六欧。 | Six euros, please. | |
| 你 | Voilà dix euros. | 给您十欧。 | Here's ten euros. | 动作：pay，递一张钞票 |
| 摊主 | Et quatre euros pour vous. Merci ! | 找您四欧。谢谢！ | And four euros for you. Thanks! | |

教卡：
- deux · 二 / two · 德 / duh
- trois · 三 / three · 特哇 / twah
- quatre · 四 / four · 卡特 / katr
- six · 六 / six · 西斯 / sees
- dix · 十 / ten · 迪斯 / deess
- c'est combien ? · 多少钱？ / how much? · 赛贡比安 / say kohm-BYAN

练习加一道"听数字，选数字"（现成的听力题，选项是数字）。
小知识：法国人写钱用逗号当小数点：2,50 € 读作 deux euros cinquante。来源：[Wikipedia: Decimal separator](https://en.wikipedia.org/wiki/Decimal_separator)。

### 0-4 救命六句 · 场景：街角（corner），一位路人（une passante）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Excusez-moi, madame ! | 打扰一下，女士！ | Excuse me, madam! | |
| 路人 | Oui ? | 嗯？ | Yes? | |
| 你 | Vous parlez anglais ? | 您说英语吗？ | Do you speak English? | |
| 路人 | Un petit peu… | 会一点点…… | A little bit… | |
| 你 | Où sont les toilettes ? | 厕所在哪儿？ | Where are the toilets? | 空：toilettes；错：Où sont les croissants ? → Les croissants ? À la boulangerie !（可颂？去面包店呀！/ Croissants? At the bakery!） |
| 路人 | Au café, là-bas. Demandez au serveur. | 在那边的咖啡馆。问服务员。 | At the café over there. Ask the waiter. | |
| 你 | Pardon, je ne comprends pas. | 对不起，我没听懂。 | Sorry, I don't understand. | |
| 路人 | Là-bas ! Le café ! | 那边！咖啡馆！ | Over there! The café! | 动作：point |
| 你 | Ah ! Merci beaucoup ! | 啊！太谢谢了！ | Ah! Thank you so much! | |

教卡（救命六句）：
- excusez-moi · 打扰一下 / excuse me · 埃克斯丘泽姆哇 / ex-kew-zay MWAH
- vous parlez anglais ? · 您说英语吗？ / do you speak English?（无谐音）
- où sont les toilettes ? · 厕所在哪儿？ / where are the toilets?（无谐音）
- pardon · 对不起 / sorry · 巴洞 / par-DOHN
- je ne comprends pas · 我没听懂 / I don't understand · 热呢共普杭巴 / zhuh nuh kom-prahn PAH
- merci beaucoup · 太谢谢了 / thank you so much · 梅西波古 / mair-SEE boh-KOO

小知识：急救打 112（欧洲通用，免费）或 15（急救车）；巴黎街上的自动公厕（sanisette）2006 年起免费。
来源：[service-public](https://service-public.fr/particuliers/vosdroits/F33954?lang=en)、[paris.fr](https://www.paris.fr/en/pages/paris-modernizes-its-435-public-toilets-27250)。

## 3 单元：吃

### 3-1 面包店 · 场景：面包店里，法棍竖在篮子里，老板娘

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 老板娘 | Bonjour ! | 你好！ | Hello! | |
| 你 | Bonjour, madame ! | 您好，女士！ | Hello, madam! | |
| 老板娘 | Vous désirez ? | 您要点什么？ | What would you like? | |
| 你 | Une baguette, s'il vous plaît. | 请给我一根法棍。 | A baguette, please. | 空：baguette；错：Une bagnole, s'il vous plaît. → Une bagnole ? Ici, c'est du pain, pas des voitures !（一辆车？这儿卖面包，不卖车！/ A car? We sell bread here, not cars!）bagnole 是口语的"车" |
| 老板娘 | Une tradition ? | 要传统法棍吗？ | A "tradition"? | |
| 你 | Oui, une tradition. Et deux croissants. | 好，传统的。再要两个可颂。 | Yes, a tradition. And two croissants. | 空：deux |
| 老板娘 | Et avec ceci ? | 还要别的吗？ | Anything else? | |
| 你 | C'est tout. | 就这些。 | That's all. | 错：Avec ceci. → Avec ceci… quoi ?（还要……什么？/ Anything else… what?）把对方的话原样说回去了 |
| 老板娘 | Trois euros quarante. | 三欧四十。 | Three euros forty. | 价格示意 |
| 你 | Je peux payer par carte ? | 可以刷卡吗？ | Can I pay by card? | |
| 老板娘 | Bien sûr ! | 当然！ | Of course! | 动作：刷卡机 |
| 你 | Merci, bonne journée ! | 谢谢，祝您今天愉快！ | Thanks, have a nice day! | |

教卡：une baguette（法棍）· croissants（可颂，库瓦颂 / kwah-SOHN）· une tradition（传统法棍）· avec ceci（还要别的，阿韦克色西 / ah-vek suh-SEE）· c'est tout（就这些）· par carte（刷卡）。
小知识：法棍做法 2022 年列入联合国教科文组织非物质文化遗产；"传统法棍"（baguette de tradition française）按 1993 年的法令只能用面粉、水、盐和酵母。
来源：[UNESCO](https://ich.unesco.org/en/RL/artisanal-know-how-and-culture-of-baguette-bread-01883)、[Légifrance 第 93-1074 号法令](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000727617)（不许冷冻、不许添加剂）。

### 3-2 咖啡馆 · 场景：露天座，小圆桌和藤椅，服务员（le serveur）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 服务员 | Bonjour ! Vous prenez quoi ? | 你好！喝点什么？ | Hello! What will you have? | |
| 你 | Un café, s'il vous plaît. | 请给我一杯咖啡。 | A coffee, please. | 自由选（饮料菜单）：un café / un crème / un thé / un chocolat chaud；（自由选的菜单不能带错句） |
| 服务员 | Et avec ça ? | 还要别的吗？ | Anything with that? | |
| 你 | Une carafe d'eau, s'il vous plaît. | 再来一壶自来水。 | A jug of tap water, please. | 空：carafe；错：Une girafe d'eau, s'il vous plaît. → Une girafe ? Ici, c'est un café, pas un zoo !（长颈鹿？这儿是咖啡馆，不是动物园！/ A giraffe? This is a café, not a zoo!） |
| 服务员 | Très bien. | 好的。 | Very good. | 动作：端来一小杯咖啡和一壶水 |
| 你 | Oh, c'est tout petit ! | 哦，这么小一杯！ | Oh, it's tiny! | 只在选了 un café 时有这句（做不到就去掉） |
| 服务员 | C'est un express ! Vous voulez du lait ? | 这是浓缩咖啡！要加奶吗？ | It's an espresso! Want some milk? | |
| 你 | Oui, merci, c'est gentil ! | 要，谢谢，您真好！ | Yes, thanks, that's kind! | |

教卡：un café（一小杯浓缩）· un crème（加热奶的咖啡，安克海姆 / uhn KREM）· une carafe d'eau（一壶自来水）· du lait（牛奶）· vous prenez quoi ?（您喝什么？）· c'est gentil（您真好）。
小知识：在法国点 un café，端上来的是一小杯浓缩咖啡；想要加奶的就点 un crème。要一壶自来水可以，通常不收钱。
来源：[DGCCRF 饭店](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/restaurants-droits-et-obligations-des-professionnels)（可以要免费的水）；un café 指浓缩咖啡是语言本身。

### 3-3 小馆点菜 · 场景：小馆里，墙上的黑板菜单，服务员（la serveuse）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 服务员 | Bonsoir ! Vous avez choisi ? | 晚上好！选好了吗？ | Good evening! Have you chosen? | |
| 你 | Oui. Le menu, s'il vous plaît. | 选好了。要套餐。 | Yes. The set menu, please. | 空：menu；错：La carte, s'il vous plaît. → La carte ? Vous l'avez dans les mains !（菜单？就在您手里呀！/ The menu? It's in your hands!）menu 是套餐，la carte 才是菜单 |
| 服务员 | Comme plat ? | 主菜要什么？ | Which main course? | |
| 你 | Le steak-frites. | 牛排配薯条。 | The steak and fries. | 自由选（主菜）：le steak-frites / le poulet rôti / le poisson du jour |
| 服务员 | Quelle cuisson ? | 要几分熟？ | How would you like it cooked? | 只在选了牛排时问（做不到就把主菜固定成牛排） |
| 你 | À point, s'il vous plaît. | 请做五分熟。 | Medium, please. | 自由选（Cuisson）：bleu / saignant / à point / bien cuit；选 bleu 时服务员回：Bleu ? C'est presque cru, vous savez !（一分熟？那几乎是生的哦！/ Blue? That's almost raw, you know!） |
| 服务员 | Et comme dessert ? | 甜点要什么？ | And for dessert? | |
| 你 | Une crème brûlée. | 一份焦糖布丁。 | A crème brûlée. | 自由选（甜点）：une crème brûlée / une mousse au chocolat / une tarte aux pommes |
| 服务员 | Parfait ! | 好的！ | Perfect! | |

套餐价（示意）：le menu 22 €（主菜 + 甜点）；3-3 点的东西带进 3-4 的账单。
教卡：le menu（套餐）· la carte（菜单）· le plat（主菜）· le dessert（甜点）· saignant（三分熟，塞尼昂 / seh-NYAHN）· à point（五分熟，阿普万 / ah PWAN）· bien cuit（全熟）。
小知识：法国餐馆的 menu 是定价套餐，整本菜单叫 la carte。来源：语言本身（menu 和 la carte 是一对"假朋友"）。

### 3-4 买单 · 场景：桌上的小碟子和账单，服务员

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Excusez-moi ! | 打扰一下！ | Excuse me! | |
| 服务员 | Oui ? | 您说？ | Yes? | |
| 你 | L'addition, s'il vous plaît. | 请买单。 | The check, please. | 空：addition；错：Un dessert, s'il vous plaît. → Encore un dessert ? Vous êtes gourmand !（还要甜点？您可真馋！/ Another dessert? You've got a sweet tooth!） |
| 服务员 | Tout de suite ! | 马上来！ | Right away! | 动作：账单放上桌（账单卡：3-3 点的东西） |
| 你 | Le service est compris ? | 服务费含了吗？ | Is service included? | |
| 服务员 | Oui, il est compris. | 含了。 | Yes, it's included. | |
| 你 | Je peux payer par carte ? | 可以刷卡吗？ | Can I pay by card? | |
| 服务员 | Bien sûr. Voilà le terminal. | 当然。刷卡机给您。 | Of course. Here's the card machine. | 动作：刷卡机拿到桌边 |
| 你 | C'était délicieux, merci ! | 很好吃，谢谢！ | It was delicious, thank you! | 错：C'était dégoûtant, merci ! → Dégoûtant ? Euh… merci quand même !（难吃？呃……还是谢谢您！/ Disgusting? Um… thanks anyway!） |
| 服务员 | Merci à vous ! Bonne soirée ! | 也谢谢您！晚上愉快！ | Thank you! Have a nice evening! | |

账单卡：只列 3-3 点的东西和合计，底下一行"服务费已含 / Service included"，没有小费那一行（对照 EN Trip 的小费）。
教卡：l'addition（账单，拉迪雄 / lah-dee-SYOHN）· le service est compris（服务费已含）· par carte（刷卡）· c'était délicieux（很好吃）· bonne soirée（晚上愉快）。
小知识：法国餐馆的价钱已经含了服务费（菜单上写 "service compris"）；小费随意，满意的话留几欧零钱。
来源：[DGCCRF 小费](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pourboire)。

## 1 单元：抵达

### 1-1 入境 · 场景：戴高乐机场的边检柜台（airport），边检警察（le policier）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 警察 | Bonjour. Votre passeport, s'il vous plaît. | 您好。请出示护照。 | Hello. Your passport, please. | |
| 你 | Bonjour. Voilà. | 您好。给您。 | Hello. Here you are. | 动作：递护照（stamp 前） |
| 警察 | Vous restez combien de temps ? | 您待多久？ | How long are you staying? | |
| 你 | Une semaine. | 一个星期。 | One week. | 空：semaine；错：Une seconde. → Une seconde ? C'est très court !（一秒？那也太短了！/ One second? That's very short!） |
| 警察 | C'est pour le tourisme ? | 是来旅游的吗？ | Is it for tourism? | |
| 你 | Oui, je suis touriste. | 是，我是游客。 | Yes, I'm a tourist. | 错：Oui, je suis tourisme. → Vous êtes… le tourisme ? Ha ha, touriste !（您是……旅游业？哈哈，是游客！/ You are… tourism? Ha, a tourist!） |
| 警察 | Bon séjour en France ! | 祝您在法国玩得愉快！ | Enjoy your stay in France! | 动作：盖章（stamp） |
| 你 | Merci, au revoir ! | 谢谢，再见！ | Thanks, goodbye! | |

教卡：le passeport（护照）· une semaine（一个星期，瑟曼 / suh-MEN）· combien de temps（多久）· le tourisme（旅游）· touriste（游客）· bon séjour（玩得愉快）。
小知识：不写（签证规定因国籍而异，课里不碰）。

### 1-2 买车票进城 · 场景：机场火车站的售票柜台（ticketdesk），售票员（la guichetière）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 售票员 | Bonjour ! | 你好！ | Hello! | |
| 你 | Bonjour ! Un billet pour Paris, s'il vous plaît. | 你好！一张去巴黎的票。 | Hello! A ticket to Paris, please. | 空：billet；错：Un billet pour Lyon, s'il vous plaît. → Lyon ? C'est à quatre cents kilomètres !（里昂？那在四百公里外！/ Lyon? That's 400 km away!） |
| 售票员 | Vous avez un passe Navigo Easy ? | 您有 Navigo Easy 卡吗？ | Do you have a Navigo Easy card? | |
| 你 | Non. C'est quoi ? | 没有。那是什么？ | No. What's that? | |
| 售票员 | Une carte pour les tickets. Elle coûte deux euros. | 装车票的卡。两欧一张。 | A card for tickets. It costs two euros. | 动作：举起一张卡 |
| 你 | D'accord. | 好的。 | OK. | |
| 售票员 | Avec le ticket Aéroports, ça fait seize euros. | 加上机场票，一共十六欧。 | With the airport ticket, that's sixteen euros. | |
| 你 | Je peux payer par carte ? | 可以刷卡吗？ | Can I pay by card? | |
| 售票员 | Oui. Prenez le RER B, quai numéro deux. | 可以。坐 RER B，二号站台。 | Yes. Take the RER B, platform two. | |

教卡：un billet（一张票）· le passe（交通卡）· le quai（站台，凯 / kay）· d'accord（好的，达郭 / dah-KOR）· seize（十六）· le RER（区域快线，艾尔-俄-艾尔 / air-uh-air）。
小知识：机场进城要买"Paris Région–Aéroports"票（2026 年 14 €），普通地铁票在机场站不能用；纸票正在停用，票装在 Navigo Easy 卡（2 €）或手机里。
来源：[IDFM 机场票](https://www.iledefrance-mobilites.fr/en/titres-et-tarifs/detail/ticket-paris-region-aeroports)、[IDFM Navigo Easy](https://www.iledefrance-mobilites.fr/titres-et-tarifs/supports/passe-navigo-easy)。

### 1-3 出租车 · 场景：出租车后座（taxi），司机（le chauffeur）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 司机 | Bonjour ! Vous allez où ? | 你好！去哪儿？ | Hello! Where to? | |
| 你 | Bonjour ! À cette adresse, s'il vous plaît. | 你好！去这个地址。 | Hello! To this address, please. | 空：adresse；动作：手机屏上的地址 |
| 司机 | Rue Bonaparte… C'est la rive gauche. | 波拿巴街……在左岸。 | Rue Bonaparte… That's the Left Bank. | |
| 你 | C'est combien ? | 多少钱？ | How much is it? | |
| 司机 | C'est un forfait : soixante-cinq euros. | 固定价：六十五欧。 | It's a flat fare: sixty-five euros. | |
| 你 | Avec les bagages ? | 包括行李吗？ | Including the luggage? | 错：Avec les baguettes ? → Des baguettes ? Vous avez faim ?（法棍？您饿了吗？/ Baguettes? Are you hungry?） |
| 司机 | Oui, tout compris. | 对，全包。 | Yes, everything included. | |
| 你 | Parfait, merci ! | 太好了，谢谢！ | Perfect, thanks! | |

教卡：l'adresse（地址）· la rive gauche（左岸）· le forfait（固定价，佛尔费 / for-FEH）· les bagages（行李，巴嘎日 / bah-GAHZH）· tout compris（全包）· parfait（太好了）。
小知识：戴高乐机场到巴黎的出租车是固定价：2026 年右岸 56 €、左岸 65 €，不加行李费。
来源：[service-public](https://www.service-public.gouv.fr/particuliers/actualites/A15396?lang=en)。

## 2 单元：酒店

### 2-1 入住 · 场景：小旅馆前台（reception），前台（le réceptionniste）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 前台 | Bonsoir ! | 晚上好！ | Good evening! | |
| 你 | Bonsoir. J'ai une réservation au nom de Lin. | 晚上好。我用 Lin 这个名字订了房。 | Good evening. I have a booking under the name Lin. | 空：réservation；错：J'ai une révolution au nom de Lin. → Une révolution ? Pas ce soir, j'espère !（革命？希望别是今晚！/ A revolution? Not tonight, I hope!） |
| 前台 | Oui, cinq nuits. Votre passeport, s'il vous plaît. | 对，五晚。请出示护照。 | Yes, five nights. Your passport, please. | |
| 你 | Voilà. Le petit-déjeuner est compris ? | 给您。含早餐吗？ | Here. Is breakfast included? | |
| 前台 | Non, il est en supplément. | 不含，要另外付钱。 | No, it's extra. | |
| 你 | D'accord. | 好的。 | OK. | |
| 前台 | Votre chambre est au troisième étage. Voici la clé. | 您的房间在四楼。这是钥匙。 | Your room is on the third floor. Here's the key. | 动作：递钥匙。英文按英式楼层写 third floor |
| 你 | Merci ! Il y a un ascenseur ? | 谢谢！有电梯吗？ | Thanks! Is there a lift? | |
| 前台 | Oui, à droite. | 有，在右边。 | Yes, on the right. | |

教卡：une réservation（预订）· au nom de（用……的名字）· la chambre（房间，尚布赫 / SHAHM-bruh）· le petit-déjeuner（早餐）· l'étage（楼层）· la clé（钥匙）· l'ascenseur（电梯，阿桑瑟 / ah-sahn-SUR）。
小知识：法国的楼层从 rez-de-chaussée（地面层）开始数，premier étage 是中国说的二楼，troisième étage 就是四楼。
来源：[Wikipedia: Storey](https://en.wikipedia.org/wiki/Storey#European_scheme)。

### 2-2 前台要东西 · 场景：前台（reception），同一位前台

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Excusez-moi, quel est le code du Wi-Fi ? | 打扰一下，Wi-Fi 密码是多少？ | Excuse me, what's the Wi-Fi code? | 空：code |
| 前台 | C'est sur la carte, dans la chambre. | 在房间里的卡片上。 | It's on the card in your room. | |
| 你 | Merci. Et je peux avoir une serviette, s'il vous plaît ? | 谢谢。能再给我一条毛巾吗？ | Thanks. And can I have a towel, please? | 空：serviette；错：Je peux avoir une cigarette ? → Une cigarette ? Ici, on ne fume pas !（香烟？这儿不许抽烟！/ A cigarette? No smoking here!） |
| 前台 | Bien sûr, tenez. | 当然，给您。 | Of course, here you are. | 动作：递毛巾 |
| 你 | Il n'y a pas d'eau chaude. | 没有热水。 | There's no hot water. | |
| 前台 | Oh, pardon ! J'envoie quelqu'un tout de suite. | 哦，抱歉！我马上叫人去。 | Oh, sorry! I'll send someone right away. | |
| 你 | Merci, c'est gentil. | 谢谢，您真好。 | Thanks, that's kind. | |

教卡：le code（密码）· une serviette（毛巾，塞尔维耶特 / sair-VYET）· l'eau chaude（热水）· il n'y a pas de（没有）· tout de suite（马上）· tenez（给您）。
小知识：不写。

### 2-3 退房、寄存行李 · 场景：前台（reception）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour ! Je pars aujourd'hui. Voici la clé. | 你好！我今天走。这是钥匙。 | Hello! I'm leaving today. Here's the key. | 动作：还钥匙 |
| 前台 | Merci. Il y a la taxe de séjour à payer. | 谢谢。还要交城市税。 | Thanks. There's the city tax to pay. | |
| 你 | C'est combien ? | 多少钱？ | How much is it? | |
| 前台 | Le montant est sur la facture. | 金额在账单上。 | The amount is on the bill. | 不写具体金额（按酒店等级和城市算） |
| 你 | D'accord. Je peux laisser mes bagages ici ? | 好的。我能把行李寄存在这儿吗？ | OK. Can I leave my luggage here? | 空：bagages；错：Je peux laisser mes enfants ici ? → Vos enfants ? Ici, ce n'est pas une crèche !（您的孩子？这儿不是托儿所！/ Your children? This isn't a nursery!） |
| 前台 | Oui. Jusqu'à quelle heure ? | 可以。存到几点？ | Yes. Until what time? | |
| 你 | Jusqu'à quinze heures. | 到下午三点。 | Until three p.m. | |
| 前台 | Pas de problème. Bonne journée ! | 没问题。祝您愉快！ | No problem. Have a nice day! | |

教卡：je pars（我走了）· la taxe de séjour（城市税）· la facture（账单）· laisser（留下）· jusqu'à（直到）· quinze heures（下午三点）。
小知识：法国用 24 小时制说时间：quinze heures 就是下午三点。巴黎的酒店按人按晚收城市税（taxe de séjour），通常退房时付。
来源：[service-public 巴黎城市税](https://www.service-public.gouv.fr/particuliers/actualites/A17929?lang=fr)（未满 18 岁免）；24 小时制是语言本身。

## 4 单元：出行

### 4-1 地铁 · 场景：地铁站台（metro），地铁站工作人员（l'agente）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour ! Pour aller au Louvre, s'il vous plaît ? | 你好！请问去卢浮宫怎么走？ | Hello! How do I get to the Louvre, please? | 空：Louvre |
| 工作人员 | Prenez la ligne 1, direction La Défense. | 坐 1 号线，往 La Défense 方向。 | Take line 1, towards La Défense. | |
| 你 | C'est direct ? | 是直达的吗？ | Is it direct? | 错：C'est gratuit ? → Gratuit ? Ah non, il faut un ticket !（免费？那可不行，要买票！/ Free? Oh no, you need a ticket!） |
| 工作人员 | Oui. Descendez à Palais-Royal. | 是。在 Palais-Royal 下车。 | Yes. Get off at Palais-Royal. | |
| 你 | Merci ! C'est combien d'arrêts ? | 谢谢！坐几站？ | Thanks! How many stops? | |
| 工作人员 | Cinq arrêts. | 五站。 | Five stops. | 从 Bastille 坐：Saint-Paul、Hôtel de Ville、Châtelet、Louvre-Rivoli、Palais-Royal |
| 你 | Merci beaucoup ! | 非常感谢！ | Thank you very much! | |

教卡：la ligne（线路）· la direction（方向）· descendre（下车）· l'arrêt（站，阿黑 / ah-REH）· direct（直达）· gratuit（免费，格哈蒂 / grah-TWEE）。
小知识：巴黎地铁按终点站认方向：看准"direction + 终点站名"再上车。卢浮宫在 1 号线 Palais-Royal – Musée du Louvre 站。
来源：[Wikipedia: Paris Métro Line 1](https://en.wikipedia.org/wiki/Paris_M%C3%A9tro_Line_1)。

### 4-2 问路 · 场景：广场边的街口（street），路人（un passant）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Excusez-moi, monsieur. La place des Vosges, c'est loin ? | 打扰一下，先生。孚日广场远吗？ | Excuse me, sir. Is the Place des Vosges far? | 空：loin |
| 路人 | Non, c'est à dix minutes à pied. | 不远，走路十分钟。 | No, it's ten minutes on foot. | |
| 你 | C'est par où ? | 往哪边走？ | Which way is it? | |
| 路人 | Allez tout droit, puis tournez à gauche. | 一直走，然后左转。 | Go straight on, then turn left. | 动作：指路 |
| 你 | Tout droit, puis à gauche ? | 一直走，然后左转？ | Straight on, then left? | 错：Tout droit, puis à droite ? → Non, à gauche ! À droite, c'est la Seine !（不，是左转！右转就到塞纳河了！/ No, left! Right takes you to the Seine!） |
| 路人 | C'est ça ! | 对！ | That's it! | |
| 你 | Merci, monsieur ! | 谢谢您，先生！ | Thank you, sir! | |

教卡：loin（远，路安 / lwan）· à pied（走路）· tout droit（一直走，图德瓦 / too DRWAH）· à gauche（左边，阿勾什 / ah GOHSH）· à droite（右边）· c'est par où ?（往哪边？）。
小知识：tout droit 是"一直往前"，不是"右"；droite 才是右。两个词很像，问路时最容易听错。来源：不需要（语言本身）。

### 4-3 坐火车去凡尔赛 · 场景：火车站的自动售票机和站台（station），站务员（l'agent）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour ! Je vais à Versailles. Quel train je prends ? | 你好！我去凡尔赛。坐哪趟车？ | Hello! I'm going to Versailles. Which train do I take? | 空：Versailles |
| 站务员 | Le RER C, direction Versailles Château Rive Gauche. | 坐 RER C，往凡尔赛城堡左岸站方向。 | The RER C, towards Versailles Château Rive Gauche. | |
| 你 | Il me faut un billet spécial ? | 要买特别的票吗？ | Do I need a special ticket? | |
| 站务员 | Non, un ticket normal suffit. Deux euros cinquante-cinq. | 不用，普通票就行。两欧五十五。 | No, a normal ticket is enough. Two fifty-five. | |
| 你 | Et pour le retour ? | 回来呢？ | And for the way back? | |
| 站务员 | Il faut un autre ticket. | 要再买一张。 | You need another ticket. | 错（你上一句）：Et pour le retard ? → Le retard ? J'espère qu'il n'y en aura pas !（晚点？希望不会晚点！/ The delay? I hope there won't be one!） |
| 你 | Alors deux tickets, s'il vous plaît. | 那就两张票。 | Two tickets, then, please. | 空：deux |
| 站务员 | Voilà. Bonne visite ! | 给您。参观愉快！ | Here you are. Enjoy your visit! | |

注：错句挂在"Et pour le retour ?"这一句上（retour / retard 是一对容易混的词）。
教卡：le train（火车）· le billet / le ticket（票）· le retour（回程，何图尔 / ruh-TOOR）· le retard（晚点）· suffit（够了）· bonne visite（参观愉快）。
小知识：2025 年起，巴黎大区（除机场外）坐地铁、RER 和火车都是一个价，凡尔赛也用普通票（2026 年 2,55 €）。
来源：[IDFM 2026 fares](https://tzen4.iledefrance-mobilites.fr/en/tarifs-titre-de-transport-en-commun-2026)、[RATP 2025 票制改革](https://www.ratp.fr/en/titres-et-tarifs/revolution-billettique-2025)。

## 5 单元：买

### 5-1 市场买奶酪 · 场景：露天市场的奶酪摊（cheese），摊主（la fromagère）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 摊主 | Bonjour ! Je vous sers quoi ? | 你好！要点什么？ | Hello! What can I get you? | |
| 你 | Bonjour ! Je peux goûter ce fromage ? | 你好！能尝尝这块奶酪吗？ | Hello! Can I taste this cheese? | 空：goûter；错：Je peux garder ce fromage ? → Le garder ? Il faut d'abord le payer !（留着？先得付钱呀！/ Keep it? You have to pay first!） |
| 摊主 | Bien sûr ! C'est du comté. Tenez. | 当然！这是孔泰奶酪。您尝。 | Of course! It's Comté. Here. | 动作：递一小块 |
| 你 | Mmm, c'est bon ! | 嗯，好吃！ | Mmm, that's good! | |
| 摊主 | Je vous en mets combien ? | 给您切多少？ | How much shall I cut? | |
| 你 | Deux cents grammes, s'il vous plaît. | 两百克。 | Two hundred grams, please. | 错：Deux kilos, s'il vous plaît. → Deux kilos ? Vous faites une fête ?（两公斤？您要办聚会吗？/ Two kilos? Are you throwing a party?） |
| 摊主 | Voilà. Six euros. | 给您。六欧。 | Here you are. Six euros. | 价格示意 |
| 你 | Merci, bonne journée ! | 谢谢，祝您愉快！ | Thanks, have a nice day! | |

教卡：le fromage（奶酪，佛候玛日 / froh-MAHZH）· goûter（尝，古泰 / goo-TAY）· c'est bon（好吃）· deux cents grammes（两百克）· le marché（市场）· je vous sers quoi ?（要点什么？）。
小知识：不写（市场开放的日子各区不同）。

### 5-2 买衣服 · 场景：服装店（boutique），店员（la vendeuse）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 店员 | Bonjour ! Je peux vous aider ? | 你好！需要帮忙吗？ | Hello! Can I help you? | |
| 你 | Non merci, je regarde. | 不用，谢谢，我随便看看。 | No thanks, I'm just looking. | |
| 店员 | D'accord ! | 好的！ | Sure! | |
| 你 | Excusez-moi, je peux essayer ce pull ? | 打扰一下，我能试试这件毛衣吗？ | Excuse me, can I try on this jumper? | 空：essayer |
| 店员 | Oui, la cabine est au fond. | 可以，试衣间在里面。 | Yes, the fitting room is at the back. | |
| 你 | Il est trop petit. Vous l'avez en plus grand ? | 太小了。有大一号的吗？ | It's too small. Do you have it in a bigger size? | 错：Il est trop petit. Vous l'avez en plus gras ? → Plus gras ? C'est un pull, pas un fromage !（更肥？这是毛衣，不是奶酪！/ Fattier? It's a jumper, not a cheese!） |
| 店员 | En L ? Je regarde… Oui, tenez. | L 号？我看看……有，给您。 | In L? Let me look… Yes, here. | |
| 你 | Parfait, je le prends ! | 正好，我买了！ | Perfect, I'll take it! | |

教卡：je regarde（我看看）· essayer（试，埃塞耶 / eh-seh-YAY）· la cabine（试衣间）· trop petit（太小）· plus grand（大一号）· je le prends（我买了）。
小知识：法国的打折季（les soldes）一年两次，冬季和夏季，各四个星期，日期由国家定。来源：[service-public 打折规则](https://www.service-public.gouv.fr/particuliers/vosdroits/F24037?lang=fr)。

### 5-3 纪念品和退税 · 场景：纪念品店的柜台（souvenirs），店员（le vendeur）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour ! C'est pour offrir. | 你好！这是送人的。 | Hello! It's a gift. | 空：offrir |
| 店员 | Je vous fais un paquet cadeau ? | 给您包成礼物吗？ | Shall I gift-wrap it? | |
| 你 | Oui, merci ! | 好，谢谢！ | Yes, thanks! | 动作：包装 |
| 店员 | Ça fait cent vingt euros. | 一共一百二十欧。 | That's 120 euros. | 价格示意 |
| 你 | Je peux avoir la détaxe ? | 可以退税吗？ | Can I get a tax refund? | 错：Je peux avoir la taxe ? → La taxe ? Vous voulez payer plus ?（税？您想多付钱？/ The tax? You want to pay more?） |
| 店员 | Oui, à partir de cent euros d'achat. Votre passeport ? | 可以，买满一百欧就行。护照呢？ | Yes, from 100 euros spent. Your passport? | |
| 你 | Voilà. | 给您。 | Here you are. | |
| 店员 | Merci. Vous validez la détaxe à l'aéroport. | 谢谢。到机场办退税确认。 | Thanks. You confirm the refund at the airport. | |

教卡：offrir（送人）· un paquet cadeau（礼物包装）· la détaxe（退税，代塔克斯 / day-TAHKS）· à partir de（从……起）· l'achat（购买）· valider（确认）。
小知识：住在欧盟以外的游客在一家店买满 100 € 以上可以办退税，离开欧盟时在机场的 PABLO 机器上确认。
来源：[法国海关 PABLO](https://www.douane.gouv.fr/en/fiche/tax-exemption-france-tourists-pablo)。

## 6 单元：景点和麻烦

### 6-1 博物馆买票 · 场景：博物馆售票处（museum），售票员（le guichetier）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour ! Un billet, s'il vous plaît. | 你好！一张票。 | Hello! One ticket, please. | |
| 售票员 | Vous avez moins de vingt-six ans ? | 您不满二十六岁吗？ | Are you under twenty-six? | |
| 你 | Oui, j'ai vingt-deux ans. | 是，我二十二岁。 | Yes, I'm twenty-two. | 空：ans |
| 售票员 | Vous habitez dans l'Union européenne ? | 您住在欧盟吗？ | Do you live in the European Union? | |
| 你 | Non, je suis en vacances. | 不，我是来度假的。 | No, I'm on holiday. | |
| 售票员 | Alors c'est le plein tarif. | 那就是全价。 | Then it's the full price. | |
| 你 | D'accord. Où est le vestiaire ? | 好的。寄存处在哪儿？ | OK. Where's the cloakroom? | 错：Où est le vestige ? → Le vestige ? Ici, tout est vieux !（遗迹？这儿到处都是古迹！/ The ruin? Everything here is old!） |
| 售票员 | En bas, à gauche. Bonne visite ! | 楼下左边。参观愉快！ | Downstairs, on the left. Enjoy your visit! | |

教卡：moins de（不满）· vingt-six ans（二十六岁）· l'Union européenne（欧盟）· le plein tarif（全价）· le vestiaire（寄存处，维斯迪耶尔 / ves-TYAIR）· en bas（楼下）。
小知识：法国的国家博物馆对未满 18 岁的人免费；18 到 25 岁、住在欧洲经济区的人也免费；别的游客买全价票。来源：[法国文化部](https://www.culture.gouv.fr/thematiques/musees/Les-musees-en-France/les-politiques-des-musees-de-france/politique-des-publics/la-gratuite-des-collections-permanentes-pour-les-moins-de-26-ans-dans-les-musees-nationaux)。

### 6-2 药店 · 场景：药店柜台，门外的绿十字（pharmacy），药剂师（la pharmacienne）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 药剂师 | Bonjour, je vous écoute. | 你好，您说。 | Hello, how can I help? | |
| 你 | Bonjour. J'ai mal à la tête. | 你好。我头疼。 | Hello. I have a headache. | 空：tête；错：J'ai mal à la fête. → À la fête ? Vous avez trop dansé ?（在聚会上疼？您跳舞跳多了？/ At the party? Did you dance too much?） |
| 药剂师 | Depuis quand ? | 从什么时候开始的？ | Since when? | |
| 你 | Depuis ce matin. | 从今天早上。 | Since this morning. | |
| 药剂师 | Vous avez de la fièvre ? | 发烧吗？ | Do you have a fever? | |
| 你 | Non, je ne crois pas. | 没有，我觉得没有。 | No, I don't think so. | |
| 药剂师 | Voilà du paracétamol. Lisez bien la notice. | 这是扑热息痛。请仔细看说明书。 | Here's some paracetamol. Read the leaflet carefully. | 不给剂量 |
| 你 | Merci beaucoup. | 非常感谢。 | Thank you very much. | |

教卡：j'ai mal à（我……疼）· la tête（头，泰特 / tet）· depuis quand（从什么时候）· la fièvre（发烧，菲耶夫赫 / FYEV-ruh）· la pharmacie（药店）· la notice（说明书）。
小知识：急救打 15（急救车）或 112（欧洲通用）。来源：[service-public](https://service-public.fr/particuliers/vosdroits/F33954?lang=en)。

### 6-3 丢了手机 · 场景：警察局的接待台（police），警察（la policière）

| 谁 | Français | 中文 | English | 备注 |
|---|---|---|---|---|
| 你 | Bonjour, madame. J'ai perdu mon téléphone. | 您好，女士。我的手机丢了。 | Hello, madam. I've lost my phone. | 空：perdu；错：J'ai perdu mon téléphérique. → Un téléphérique ? À Paris ? Il n'y en a pas !（缆车？巴黎可没有缆车！/ A cable car? In Paris? There aren't any!） |
| 警察 | Où ça ? | 在哪儿丢的？ | Where? | |
| 你 | Dans le métro, je crois. | 我觉得是在地铁上。 | On the metro, I think. | |
| 警察 | On vous l'a volé ? | 是被偷了吗？ | Was it stolen? | |
| 你 | Je ne sais pas. | 我不知道。 | I don't know. | |
| 警察 | Alors, allez d'abord aux objets trouvés. | 那您先去失物招领处看看。 | Then go to lost property first. | |
| 你 | Les objets trouvés… C'est où ? | 失物招领……在哪儿？ | Lost property… Where is it? | |
| 警察 | Je vous écris l'adresse. | 我把地址写给您。 | I'll write down the address for you. | 动作：写纸条 |
| 你 | Merci, madame. | 谢谢您，女士。 | Thank you, madam. | |

教卡：j'ai perdu（我丢了，佩赫杜 / pair-DEW）· le téléphone（手机）· volé（被偷）· je ne sais pas（我不知道）· les objets trouvés（失物招领）· d'abord（先）。
小知识：巴黎丢的东西会送到警察局的失物招领处（Service des objets trouvés）；被偷了要去警察局报案。
来源：[Ma Sécurité](https://www.masecurite.interieur.gouv.fr/en/orientation-police/lost-and-found-in-paris)。

## 这一批的新场景（给画图的人）

1 单元：airport（边检柜台，玻璃后面的警察；动作 stamp）、ticketdesk（售票柜台，墙上的线路牌；动作 card 举卡）、taxi（后座看出去，司机的后脑和后视镜；动作 phone 手机屏）。
2 单元：reception（小旅馆前台，墙上挂钥匙，旁边窄窄的电梯门；动作 key、towel）。
4 单元：metro（地铁站台，圆拱、瓷砖墙、线路牌；工作人员）、street（广场边的街口，拱廊和树）、station（火车站站台和售票机）。
5 单元：cheese（市场奶酪摊，大圆奶酪；动作 taste）、boutique（衣架、试衣间的帘子）、souvenirs（纪念品柜台，小铁塔、明信片；动作 wrap）。
6 单元：museum（博物馆售票处，高窗和石柱）、pharmacy（药店柜台，门外绿十字）、police（警察局接待台；动作 write）。
