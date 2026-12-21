/* Odd Word (谁是卧底): the word pairs (MIT). Fewer and better: a pair is kept only when
   - both are the same kind of everyday thing, met in the same places by the same people, so the first round or two of
     clues fit either;
   - there is still one real difference a careful listener can catch (what it is made of, when you use it, how it feels),
     so the game can be won by listening and not by luck; near synonyms nobody can tell apart are left out;
   - a single clue cannot give it away (cat and dog), and neither word holds the other or shares a whole word with it
     (tour guide and tour leader);
   - no brands, no names, nothing that needs one region's knowledge.
   Several pairs, among them the feelings and words like 梦想 / 理想, come from a list the owner shared (2026-12-21).
   One of the two goes to the odd players, the other to everyone else, at random. */
var OW_WORDS = {
  zh: [
    /* things at home */
    ["保温杯", "焖烧杯"], ["冰箱", "冷柜"], ["枕头", "靠垫"], ["被子", "毯子"], ["电饭锅", "高压锅"], ["微波炉", "烤箱"],
    ["吸尘器", "扫地机器人"], ["台灯", "落地灯"], ["闹钟", "计时器"], ["充电宝", "充电器"], ["耳机", "音箱"], ["摄像头", "照相机"],
    ["洗发水", "沐浴露"], ["口红", "唇膏"], ["香水", "空气清新剂"], ["口香糖", "薄荷糖"], ["太阳镜", "近视眼镜"], ["围巾", "披肩"],
    ["钥匙", "门禁卡"], ["钢笔", "圆珠笔"], ["橡皮", "修正带"], ["日记", "备忘录"],
    /* food and drink */
    ["馄饨", "饺子"], ["果冻", "布丁"], ["奶茶", "奶昔"], ["牛奶", "豆浆"], ["炒饭", "盖浇饭"], ["火锅", "麻辣烫"], ["拉面", "米线"],
    ["寿司", "饭团"], ["蛋挞", "泡芙"], ["薯条", "薯片"], ["冰淇淋", "冰沙"], ["红茶", "乌龙茶"], ["啤酒", "香槟"], ["橘子", "柚子"],
    ["蜂蜜", "糖浆"], ["豆腐", "豆干"], ["包子", "烧卖"], ["月饼", "蛋黄酥"],
    /* places and getting about */
    ["酒店", "民宿"], ["电影院", "剧院"], ["书店", "图书馆"], ["超市", "菜市场"], ["健身房", "瑜伽馆"], ["动物园", "水族馆"],
    ["地铁", "轻轨"], ["出租车", "网约车"], ["电梯", "扶梯"], ["机场", "火车站"],
    /* things people do */
    ["面试", "相亲"], ["开会", "培训"], ["体检", "安检"], ["装修", "翻新"], ["旅游", "出差"], ["加班", "值班"], ["请假", "调休"],
    ["露营", "野餐"], ["游泳", "潜水"], ["滑雪", "滑冰"], ["羽毛球", "网球"], ["直播", "短视频"], ["点赞", "收藏"], ["网购", "代购"],
    ["婚礼", "订婚宴"], ["失眠", "熬夜"],
    /* people */
    ["导游", "领队"], ["老师", "教练"], ["医生", "药剂师"], ["护士", "护工"], ["警察", "保安"], ["快递员", "外卖员"],
    ["理发师", "化妆师"], ["歌手", "主播"], ["作家", "编剧"], ["同学", "同事"], ["邻居", "房东"],
    /* feelings and ideas: the hardest, the best talk */
    ["孤独", "寂寞"], ["后悔", "遗憾"], ["梦想", "理想"], ["记忆", "回忆"], ["紧张", "兴奋"], ["习惯", "爱好"], ["盗版", "山寨"],
    ["罚款", "赔偿"], ["工资", "奖金"],
    /* weather and nature */
    ["雾", "霾"], ["彩虹", "晚霞"], ["流星", "烟花"], ["蝴蝶", "蜻蜓"], ["蜜蜂", "马蜂"], ["玫瑰", "月季"], ["金鱼", "锦鲤"]
  ],
  en: [
    /* things at home */
    ["thermos", "lunch box"], ["fridge", "freezer"], ["pillow", "cushion"], ["blanket", "quilt"], ["oven", "microwave"],
    ["alarm clock", "timer"], ["headphones", "speaker"], ["camera", "camcorder"], ["shampoo", "conditioner"],
    ["perfume", "air freshener"], ["gum", "mints"], ["sunglasses", "reading glasses"], ["lipstick", "lip balm"], ["scarf", "shawl"],
    ["gloves", "mittens"], ["key", "access card"], ["pen", "marker"], ["notebook", "diary"], ["lamp", "flashlight"],
    /* food and drink */
    ["dumplings", "ravioli"], ["jelly", "pudding"], ["smoothie", "milkshake"], ["pancakes", "crepes"], ["muffin", "cupcake"],
    ["donut", "bagel"], ["burger", "sandwich"], ["sushi", "rice ball"], ["soup", "stew"], ["chips", "fries"], ["lemon", "lime"],
    ["strawberry", "raspberry"], ["beer", "cider"], ["wine", "champagne"], ["jam", "honey"], ["latte", "hot chocolate"],
    /* places and getting about */
    ["hotel", "bed and breakfast"], ["apartment", "condo"], ["cinema", "theater"], ["bookstore", "library"], ["gym", "yoga studio"],
    ["zoo", "aquarium"], ["taxi", "rideshare"], ["elevator", "escalator"], ["airport", "train station"],
    /* things people do */
    ["job interview", "first date"], ["checkup", "security screening"], ["renovation", "remodeling"], ["meeting", "training"],
    ["vacation", "business trip"], ["camping", "picnic"], ["swimming", "diving"], ["skiing", "snowboarding"],
    ["tennis", "badminton"], ["livestream", "podcast"], ["wedding", "engagement party"], ["insomnia", "jet lag"],
    /* people */
    ["referee", "umpire"], ["teacher", "coach"], ["doctor", "pharmacist"], ["nurse", "caregiver"],
    ["police officer", "security guard"], ["courier", "delivery rider"], ["singer", "streamer"], ["novelist", "screenwriter"],
    ["classmate", "coworker"], ["neighbor", "landlord"],
    /* feelings and ideas: the hardest, the best talk */
    ["loneliness", "solitude"], ["regret", "remorse"], ["dream", "ambition"], ["memory", "nostalgia"], ["nerves", "excitement"],
    ["habit", "routine"], ["forgery", "counterfeit"], ["fine", "compensation"], ["salary", "bonus"],
    /* weather and nature */
    ["fog", "smog"], ["rainbow", "sunset"], ["shooting star", "fireworks"], ["butterfly", "dragonfly"], ["bee", "wasp"],
    ["rose", "carnation"], ["goldfish", "koi"]
  ]
};
