/* Pick One: an optional open-source dish pack, added to the offline banks only when the player asks.
   Dish names come from HowToCook (https://github.com/Anduin2017/HowToCook), released into the public domain
   under the Unlicense (see NOTICE and LICENSING.md). A hand-picked subset: common home dishes, no alcohol,
   no brand names, no appliance names. */
var POPack = {
  name: "HowToCook",
  source: "https://github.com/Anduin2017/HowToCook",
  license: "Unlicense",
  scenes: {
    breakfast: ["鸡蛋三明治", "煎饺", "牛奶燕麦", "手抓饼", "水煮玉米", "吐司果酱", "蒸花卷", "蒸水蛋", "茶叶蛋", "美式炒蛋", "燕麦鸡蛋饼", "太阳蛋"],
    lunch: ["西红柿炒鸡蛋", "蛋炒饭", "扬州炒饭", "葱油拌面", "炸酱面", "西红柿鸡蛋挂面", "手工水饺", "肉蛋盖饭", "日式咖喱饭", "照烧鸡腿饭"],
    dinner: ["宫保鸡丁", "麻婆豆腐", "鱼香肉丝", "回锅肉", "红烧鸡翅", "黄焖鸡", "糖醋排骨", "清蒸鲈鱼", "白灼虾", "地三鲜", "酸辣土豆丝", "西红柿牛腩"],
    late: ["小米粥", "皮蛋瘦肉粥", "西红柿鸡蛋汤", "紫菜蛋花汤", "银耳莲子粥", "米粥", "腊八粥", "番茄牛肉蛋花汤", "白萝卜丝清汤", "金针菇汤"],
    drink: ["酸梅汤", "奶茶", "冬瓜茶", "杨枝甘露", "冰粉", "百香果橙子特调", "砂糖椰子冰沙", "耙耙柑茶"]
  }
};
