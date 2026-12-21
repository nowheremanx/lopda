/* Odd Word (谁是卧底): the word pairs, written for this app (MIT). Each pair is two everyday things that share most of
   what you could say about them (where, when, who, what for), so it takes a few rounds of clues to tell them apart;
   pairs a single clue gives away (cat and dog, sun and moon) are left out. One of the two goes to the odd players, the
   other to everyone else. No brands, no names. */
var OW_WORDS = {
  zh: [
    ["牛奶", "豆浆"], ["饺子", "馄饨"], ["汤圆", "元宵"], ["油条", "麻花"], ["火锅", "麻辣烫"], ["包子", "烧卖"], ["粽子", "年糕"],
    ["蛋挞", "泡芙"], ["酸奶", "奶昔"], ["冰淇淋", "冰沙"], ["薯条", "薯片"], ["奶茶", "果茶"], ["红茶", "乌龙茶"], ["橙汁", "柠檬水"],
    ["啤酒", "香槟"], ["炒饭", "盖浇饭"], ["拉面", "米线"], ["寿司", "饭团"], ["煎饼", "烧饼"], ["月饼", "蛋黄酥"], ["巧克力", "太妃糖"],
    ["橘子", "柚子"], ["葡萄", "提子"], ["草莓", "树莓"], ["桃子", "李子"], ["蜂蜜", "糖浆"], ["香菜", "芹菜"], ["生菜", "油麦菜"],
    ["红薯", "山药"], ["豆腐", "豆干"], ["枕头", "靠垫"], ["被子", "毯子"], ["毛巾", "手帕"], ["牙膏", "洗面奶"], ["洗发水", "沐浴露"],
    ["口红", "唇膏"], ["香水", "花露水"], ["雨伞", "遮阳伞"], ["拖鞋", "凉鞋"], ["围巾", "披肩"], ["手套", "袖套"], ["眼镜", "墨镜"],
    ["背包", "挎包"], ["钱包", "卡包"], ["钥匙", "门禁卡"], ["钢笔", "圆珠笔"], ["橡皮", "修正带"], ["日记", "备忘录"], ["台灯", "落地灯"],
    ["闹钟", "计时器"], ["电饭锅", "高压锅"], ["微波炉", "烤箱"], ["吸尘器", "扫地机器人"], ["充电宝", "充电器"], ["耳机", "音箱"],
    ["相机", "摄像机"], ["开会", "培训"], ["面试", "考试"], ["健身房", "瑜伽馆"], ["电影院", "剧院"], ["超市", "菜市场"],
    ["图书馆", "自习室"], ["动物园", "水族馆"], ["游乐园", "公园"], ["火车", "高铁"], ["地铁", "轻轨"], ["出租车", "网约车"],
    ["自行车", "共享单车"], ["电梯", "扶梯"], ["机场", "火车站"], ["酒店", "民宿"], ["婚礼", "订婚宴"], ["生日", "纪念日"],
    ["春节", "元旦"], ["中秋节", "端午节"], ["露营", "野餐"], ["跑步", "散步"], ["游泳", "潜水"], ["钓鱼", "捞鱼"], ["滑雪", "滑冰"],
    ["羽毛球", "网球"], ["篮球", "排球"], ["象棋", "围棋"], ["扑克", "麻将"], ["唱歌", "朗诵"], ["跳舞", "健身操"], ["旅游", "出差"],
    ["加班", "值班"], ["请假", "调休"], ["搬家", "装修"], ["相亲", "约会"], ["网购", "代购"], ["直播", "短视频"], ["点赞", "收藏"],
    ["红包", "压岁钱"], ["工资", "奖金"], ["老师", "教练"], ["医生", "药剂师"], ["护士", "护工"], ["警察", "保安"], ["厨师", "面点师"],
    ["快递员", "外卖员"], ["理发师", "化妆师"], ["歌手", "主播"], ["作家", "编剧"], ["摄影师", "画家"], ["律师", "法官"],
    ["同学", "同事"], ["邻居", "房东"], ["雾", "霾"], ["台风", "暴雨"], ["彩虹", "晚霞"], ["流星", "烟花"], ["蝴蝶", "蜻蜓"],
    ["蜜蜂", "马蜂"], ["鸽子", "麻雀"], ["老虎", "豹子"], ["兔子", "仓鼠"], ["金鱼", "锦鲤"], ["向日葵", "菊花"], ["玫瑰", "月季"]
  ],
  en: [
    ["latte", "hot chocolate"], ["dumplings", "ravioli"], ["pancakes", "waffles"], ["muffin", "cupcake"], ["donut", "bagel"],
    ["croissant", "bread roll"], ["jam", "honey"], ["pizza", "flatbread"], ["burger", "sandwich"], ["sushi", "rice ball"],
    ["noodles", "pasta"], ["soup", "stew"], ["yogurt", "smoothie"], ["ice cream", "frozen yogurt"], ["chips", "fries"],
    ["orange", "grapefruit"], ["lemon", "lime"], ["strawberry", "raspberry"], ["peach", "plum"], ["lemonade", "iced tea"],
    ["beer", "cider"], ["wine", "champagne"], ["pillow", "cushion"], ["blanket", "quilt"], ["towel", "bathrobe"],
    ["shampoo", "body wash"], ["lipstick", "lip balm"], ["perfume", "deodorant"], ["umbrella", "raincoat"], ["sandals", "flip-flops"],
    ["scarf", "shawl"], ["gloves", "mittens"], ["glasses", "contact lenses"], ["backpack", "handbag"], ["wallet", "purse"],
    ["key", "access card"], ["pen", "marker"], ["notebook", "diary"], ["lamp", "flashlight"], ["alarm clock", "timer"],
    ["oven", "microwave"], ["vacuum", "broom"], ["headphones", "speaker"], ["camera", "camcorder"], ["sofa", "armchair"],
    ["meeting", "training"], ["interview", "exam"], ["gym", "yoga studio"], ["cinema", "theater"], ["supermarket", "farmers market"],
    ["library", "study hall"], ["zoo", "aquarium"], ["theme park", "fair"], ["train", "subway"], ["taxi", "rideshare"],
    ["bicycle", "scooter"], ["elevator", "escalator"], ["airport", "train station"], ["hotel", "hostel"], ["wedding", "engagement party"],
    ["birthday", "anniversary"], ["camping", "picnic"], ["running", "hiking"], ["swimming", "diving"], ["skiing", "snowboarding"],
    ["tennis", "badminton"], ["basketball", "volleyball"], ["chess", "checkers"], ["dancing", "aerobics"], ["vacation", "business trip"],
    ["overtime", "night shift"], ["moving house", "renovating"], ["date", "matchmaking"], ["livestream", "podcast"], ["salary", "bonus"],
    ["teacher", "coach"], ["doctor", "pharmacist"], ["nurse", "caregiver"], ["police officer", "security guard"], ["chef", "baker"],
    ["courier", "delivery rider"], ["barber", "makeup artist"], ["singer", "streamer"], ["novelist", "screenwriter"], ["lawyer", "judge"],
    ["classmate", "coworker"], ["neighbor", "landlord"], ["fog", "smog"], ["typhoon", "rainstorm"], ["rainbow", "sunset"],
    ["shooting star", "fireworks"], ["butterfly", "dragonfly"], ["bee", "wasp"], ["pigeon", "sparrow"], ["tiger", "leopard"],
    ["rabbit", "hamster"], ["goldfish", "koi"], ["sunflower", "daisy"], ["rose", "carnation"]
  ]
};
