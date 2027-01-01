/* 单王: ten years on the bike. Every ten days a new year opens with one thing that really happened to the people who do this
   work, and what it does to your day (the numbers are CK.YEARS in 10-rules.js; where each line comes from is in
   docs/decisions.md). Two lines of news, then what changes. The notes are what customers write under an order. */
var YEARS = [
  { news: [T0("3 公里的单", "Three kilometres."), T0("45 分钟要送到", "You get 45 minutes")], does: T0("平台抢骑手，冲单奖多一半", "Apps want you: bonus +50%") },
  { news: [T0("还是 3 公里", "The same 3 km."), T0("现在只给 38 分钟", "Now it is 38 minutes")], does: T0("每一单的时间都短了", "Less time for each order") },
  { news: [T0("电驴有了新国标", "New rules for e-bikes:"), T0("要上牌，限速 25", "a plate, and 25 km/h")], does: T0("租车一天贵 3 块", "Rental: $3 more a day") },
  { news: [T0("街上没有人", "Nobody in the streets."), T0("饭放在门口就走", "Leave it at the door")], does: T0("公交少一半，单子更多", "Half the buses, more orders") },
  { news: [T0("七个部门发话：", "Seven ministries say:"), T0("不许用最严的算法", "not the harshest algorithm")], does: T0("送餐时间放宽了", "More time for each order") },
  { news: [T0("骑手有了职业伤害保障", "Injury cover for riders,"), T0("北京上海广东重庆先试", "in seven provinces first")], does: T0("撞车医药费少一半", "Doctor's bills: half") },
  { news: [T0("光一个平台", "On one app alone:"), T0("就有 745 万个骑手", "7.45 million riders")], does: T0("人多了，单价低了一成", "Each order pays 10% less") },
  { news: [T0("全国送外卖的人", "Riders in the country:"), T0("超过一千万了", "more than ten million")], does: T0("单价又低了一点", "Orders pay a bit less") },
  { news: [T0("外卖大战", "The delivery war:"), T0("奶茶 0 元，一天上亿单", "free tea, 100m+ a day")], does: T0("单多价高，冲单奖多一半", "More, dearer, bonus +50%") },
  { news: [T0("大战停了", "The war is over."), T0("超时也不再罚钱", "Late costs no more money")], does: T0("单价掉下来，迟到改成扣分", "Lower pay. Late = a point") }
];
/* the notes under an order: a kind one comes with a tip, a slow kitchen takes the time out of yours */
var NOTES = {
  tip: [T0("备注：不急，路上慢点", "Note: no rush, ride safe"), T0("备注：辛苦了，喝瓶水", "Note: thanks. Have a drink"), T0("备注：孩子睡了，轻点敲", "Note: baby asleep, hush"), T0("备注：没电梯，不好意思", "Note: no lift, sorry!"),
    T0("备注：麻烦带下垃圾", "Note: take the rubbish?"), T0("备注：我腿脚不好，等等我", "Note: I walk slowly, wait"), T0("备注：今天我生日", "Note: it's my birthday")],
  slow: [T0("商家：刚出锅，催也没用", "Kitchen: it's ready now!"), T0("商家：前面还有八单", "Kitchen: eight before you"), T0("商家：忘做了，马上", "Kitchen: forgot. One sec")]
};
/* the lines of the evening's bill */
var BILL = {
  pay: T0("送了 {n} 单", "{n} orders"), twice: T0("最后 30 秒双倍", "Last 30 s, double"), ladder: T0("冲单奖，满 {n} 单", "Bonus for {n}"), tips: T0("顾客打赏", "Tips"), prize: T0("单王奖", "King's prize"), fans: T0("粉丝打赏", "Fans"),
  cut: T0("平台抽成 6%", "The app's 6%"), late: T0("迟到、投诉 {n} 次", "Late, angry: {n}"), doctor: T0("医药费", "Doctor"), bike: T0("租车、换电", "Bike, batteries"), own: T0("换电", "Batteries"), insure: T0("保险", "Insurance"), room: T0("房租", "Room"),
  total: T0("今天落袋", "Yours today"), minus: T0("今天倒贴", "Out of pocket")
};
/* the lines of a year's end */
var YEAREND = {
  title: T0("{n} 年底结算", "{n}: the year's end"), again: T0("又一年，年底结算", "Another year's end"), open: T0("开了一本存折", "A bankbook of your own"),
  earned: T0("这十天挣了", "These ten days"), times: T0("算一年，去掉吃用", "A year, less living"), add: T0("存进存折", "Into the bank"), left: T0("存折还剩", "In the bank"),
  moved: T0("口袋里多的", "From your pocket"), past: T0("这几年攒下的", "The years so far"),
  base: T0("付：打地基", "Paid: the footing"), ground: T0("付：盖一楼", "Paid: ground floor"), upper: T0("付：盖二楼", "Paid: upstairs"), top: T0("付：封顶", "Paid: the roof"), tiles: T0("付：贴瓷砖", "Paid: the tiles"), yard: T0("付：围院子", "Paid: the yard"),
  motor: T0("电机旧了一级", "Motor, a year older"), box: T0("后备箱旧了一级", "Box, a year older"), helmet: T0("安全帽旧了，要换", "Helmet worn out"), food: T0("一顿饭涨价", "A dinner costs"), rent: T0("房租涨价", "The room costs"),
  see: T0("看看房子", "See the house"), paid: T0("存折付了 ￥{n}", "From the bank: ${n}")
};
/* the end of the story, all the days in ten lines: [what, how much]. The ten million riders are the same news as 2024's */
var THEEND = {
  title: T0("十年总账", "Ten years, in all"), since: T0("总账，从第 {n} 天记起", "In all, since day {n}"),
  days: [T0("骑了", "Days"), T0("{n} 天", "{n}")], orders: [T0("送到", "Delivered"), T0("{n} 单", "{n}")], km: [T0("路程", "Distance"), T0("{n} 公里", "{n} km")],
  earned: [T0("挣了", "Earned"), T0("￥{n}", "${n}")], cut: [T0("平台抽走", "The app took"), T0("￥{n}", "${n}")], king: [T0("当单王", "King"), T0("{n} 次", "{n} times")],
  crashes: [T0("撞了", "Crashes"), T0("{n} 次", "{n}")], doctor: [T0("看病花了", "The doctor"), T0("￥{n}", "${n}")], house: [T0("老家的房子", "The house"), T0("￥{n}", "${n}")], book: [T0("存折里", "In the bank"), T0("￥{n}", "${n}")],
  road: T0("还有一千多万人在路上", "Ten million still ride"), home: T0("你到家了", "You are home"), you: T0("你也还在", "And so do you")
};
