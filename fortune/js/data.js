/*
 * Fortune Road — game data: the map, districts, characters, item cards and
 * events. Everything here is original to this project.
 * Text comes in pairs: { en, zh }.
 */
(function (root) {
  'use strict';

  const T = (en, zh) => ({ en, zh });

  const L = (d, en, zh, icon) => ({ type: 'land', d, name: T(en, zh), icon });
  const S = (type, en, zh, icon) => ({ type, name: T(en, zh), icon });
  // A big lot: one road tile plus a grass cell (`area`) where its facility stands.
  const B = (en, zh, area) => ({ type: 'big', name: T(en, zh), icon: '🏗️', area });

  /*
   * Maps. Each tile has a grid cell `at: [col, row]`. The road is a loop
   * (tile i leads to i + 1) unless `links` says otherwise: a tile with two
   * exits is a fork, where the player chooses which way to go. `prev` (the
   * way back) is worked out from `next` in finishMap().
   */

  // Classic: the original winding loop, plus two palm-lined shortcuts.
  const CLASSIC_PATH = [
    [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [10, 0],
    [10, 1], [10, 2], [9, 2], [8, 2], [8, 3], [8, 4], [9, 4], [10, 4], [10, 5], [10, 6], [10, 7],
    [10, 8], [9, 8], [8, 8], [7, 8], [6, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8],
    [0, 8], [0, 7], [0, 6], [1, 6], [2, 6], [2, 5], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1],
    [10, 3], [0, 5], // shortcuts
  ];
  const CLASSIC = {
    name: T('Fortune City', '财富城'),
    desc: T('The classic winding road, with two shortcuts.', '经典的蜿蜒大道，还有两条近路。'),
    cols: 11, rows: 9, center: [4, 9, 2, 9],
    districts: {
      A: { name: T('Harbor', '港湾'), color: '#8d6e63', price: 1000 },
      B: { name: T('Old Town', '老城'), color: '#4fc3f7', price: 1200 },
      C: { name: T('Bazaar', '集市'), color: '#ec6fa8', price: 1500 },
      D: { name: T('Garden', '花园'), color: '#ff9f43', price: 1800 },
      E: { name: T('Campus', '大学城'), color: '#e74c3c', price: 2200 },
      F: { name: T('Tech Park', '科技园'), color: '#f1c40f', price: 2600 },
      G: { name: T('Riverside', '滨江'), color: '#27ae60', price: 3000 },
      H: { name: T('Finance Row', '金融街'), color: '#16a085', price: 3500 },
      I: { name: T('Skyline', '天际'), color: '#3f51b5', price: 4000 },
      J: { name: T('Crown Hill', '皇冠山'), color: '#8e44ad', price: 5000 },
    },
    tiles: [
      S('start', 'Start', '起点', '🚩'),
      L('A', 'Fish Market', '鱼市', '🐟'),
      L('A', 'Anchor Bay', '锚湾', '⚓'),
      S('item', 'Gift Box', '礼物盒', '🎁'),
      L('B', 'Tea House', '茶馆', '🍵'),
      L('B', 'Lantern Lane', '灯笼巷', '🏮'),
      L('B', 'Clock Tower', '钟楼', '🕰️'),
      S('arcade', 'Arcade', '游乐场', '🎮'),
      L('C', 'Noodle Alley', '面馆巷', '🍜'),
      L('C', 'Night Market', '夜市', '🍢'),
      S('shop', 'Item Shop', '道具店', '🛒'),
      L('D', 'Rose Garden', '玫瑰园', '🌹'),
      L('D', 'Frog Pond', '青蛙池', '🐸'),
      S('garage', 'Car Dealer', '汽车行', '🚗'),
      L('D', 'Bamboo Grove', '竹林', '🎋'),
      S('news', 'News Stand', '报摊', '📰'),
      L('E', 'Library', '图书馆', '📚'),
      L('E', 'Science Hall', '科学馆', '🔬'),
      S('tax', 'Tax Office', '税务局', '🧾'),
      L('E', 'Stadium', '体育场', '🏟️'),
      B('Harbor Plaza', '港湾广场', [9, 6]),
      L('F', 'Robot Lab', '机器人馆', '🤖'),
      S('hospital', 'Hospital', '医院', '🏥'),
      L('F', 'Data Center', '数据中心', '💾'),
      L('F', 'Rocket Works', '火箭厂', '🚀'),
      S('police', 'Police Station', '警察局', '🚓'),
      L('G', 'Ferry Pier', '渡口', '⛴️'),
      L('G', 'River Walk', '江滨路', '🚶'),
      S('mystery', 'Mystery House', '神秘屋', '🏚️'),
      L('G', 'Bridge Plaza', '大桥广场', '🌉'),
      S('shop', 'Item Shop', '道具店', '🛒'),
      L('H', 'Stock Exchange', '交易所', '📈'),
      S('bank', 'City Bank', '城市银行', '🏛️'),
      L('H', 'Gold Vault', '金库', '💰'),
      L('H', 'Bank Tower', '银行大厦', '🏦'),
      S('lottery', 'Lottery Kiosk', '彩票亭', '🎟️'),
      L('I', 'Sky Garden', '空中花园', '🌿'),
      L('I', 'Grand Hotel', '大酒店', '🏨'),
      S('lab', 'Research Lab', '研究所', '🔬'),
      L('I', 'Opera House', '歌剧院', '🎭'),
      S('chance', 'Chance', '机会', '❓'),
      L('J', 'Peacock Villa', '孔雀别墅', '🦚'),
      L('J', 'Crown Palace', '皇冠宫', '👑'),
      B('Hilltop Plaza', '山顶广场', [1, 1]),
      S('points', 'Palm Path', '椰林小道', '🌴'),
      S('chance', 'Palm Path', '椰林小道', '🌴'),
    ].map((t, i) => ({ ...t, at: CLASSIC_PATH[i] })),
    loop: 44, // tiles 0..43 form the main loop
    links: { 12: [13, 44], 44: [18], 34: [35, 45], 45: [40] },
    deco: [
      [9, 3, '⛲'], [1, 5, '🎡'], [2, 1, '🌲'], [1, 2, '🦆'], [2, 2, '🌷'],
      [1, 3, '🌳'], [2, 3, '🏞️'], [8, 5, '🌲'], [9, 5, '🌳'], [8, 6, '🎠'],
      [8, 7, '🌳'], [9, 7, '🐿️'], [8, 1, '🌲'], [9, 1, '🌳'],
    ],
  };

  // Maple Valley: an outer ring with two parallel avenues and two crossroads.
  const ring = [];
  for (let c = 0; c <= 10; c++) ring.push([c, 0]); // 0..10 top, left to right
  for (let r = 1; r <= 7; r++) ring.push([10, r]); // 11..17 right side, down
  for (let c = 10; c >= 0; c--) ring.push([c, 8]); // 18..28 bottom, right to left
  for (let r = 7; r >= 1; r--) ring.push([0, r]); // 29..35 left side, up
  for (let r = 1; r <= 7; r++) ring.push([8, r]); // 36..42 east avenue, down
  for (let r = 7; r >= 1; r--) ring.push([2, r]); // 43..49 west avenue, up
  ring.push([9, 4], [1, 4]); // 50, 51 crossroads
  const VALLEY = {
    name: T('Maple Valley', '枫叶谷'),
    desc: T('A mountain town with forks everywhere: avenues, crossroads and a summit road that skips Start.', '处处岔路的山城：林荫大道、十字路口，还有一条绕过起点的山顶路。'),
    cols: 11, rows: 9, center: [4, 9, 2, 9],
    districts: {
      K: { name: T('Fishing Village', '渔村'), color: '#8d6e63', price: 900 },
      L: { name: T('Hot Springs', '温泉'), color: '#4fc3f7', price: 1100 },
      M: { name: T('Farm Market', '农贸市场'), color: '#ec6fa8', price: 1400 },
      N: { name: T('Orchard', '果园'), color: '#ff9f43', price: 1700 },
      O: { name: T('Ski Lodge', '滑雪场'), color: '#e74c3c', price: 2000 },
      P: { name: T('Lakeside', '湖畔'), color: '#f1c40f', price: 2400 },
      Q: { name: T('Artist Quarter', '艺术区'), color: '#27ae60', price: 2800 },
      R: { name: T('Cable Car', '缆车站'), color: '#16a085', price: 3200 },
      S: { name: T('Maple Ridge', '枫叶岭'), color: '#3f51b5', price: 3800 },
      T: { name: T('Summit', '山顶'), color: '#8e44ad', price: 4600 },
    },
    tiles: [
      S('start', 'Start', '起点', '🚩'), // 0
      L('K', 'Fishing Dock', '钓鱼码头', '🎣'),
      L('K', 'Crab Shack', '螃蟹小馆', '🦀'),
      S('arcade', 'Arcade', '游乐场', '🎮'),
      L('L', 'Bathhouse', '澡堂', '♨️'),
      L('L', 'Spa Garden', '水疗花园', '🧖'),
      L('L', 'Egg Spring', '温泉蛋', '🥚'),
      S('shop', 'Item Shop', '道具店', '🛒'),
      S('points', 'Lucky Star', '幸运星', '⭐'),
      L('M', 'Veggie Stall', '菜摊', '🥕'),
      L('M', 'Cheese Barn', '奶酪仓', '🧀'), // 10
      S('garage', 'Car Dealer', '汽车行', '🚗'),
      L('M', 'Honey Shop', '蜂蜜铺', '🍯'),
      L('N', 'Apple Grove', '苹果林', '🍎'),
      S('news', 'News Stand', '报摊', '📰'),
      L('N', 'Peach Hill', '桃山', '🍑'),
      L('N', 'Vineyard', '葡萄园', '🍇'),
      S('tax', 'Tax Office', '税务局', '🧾'),
      S('police', 'Police Station', '警察局', '🚓'),
      L('O', 'Ski Slope', '滑雪道', '⛷️'),
      S('chance', 'Chance', '机会', '❓'), // 20
      L('O', 'Board Park', '单板公园', '🏂'),
      L('O', 'Cocoa Hut', '可可小屋', '☕'),
      S('bank', 'Valley Bank', '山谷银行', '🏛️'),
      L('P', 'Canoe Club', '皮划艇俱乐部', '🛶'),
      L('P', 'Swan Pier', '天鹅码头', '🦢'),
      S('shop', 'Item Shop', '道具店', '🛒'),
      L('P', 'Campground', '露营地', '🏕️'),
      S('hospital', 'Hospital', '医院', '🏥'),
      L('Q', 'Paint Studio', '画室', '🎨'),
      L('Q', 'Pottery Barn', '陶艺坊', '🏺'), // 30
      S('lottery', 'Lottery Kiosk', '彩票亭', '🎟️'),
      S('points', 'Lucky Star', '幸运星', '⭐'),
      L('Q', 'Music Hall', '音乐厅', '🎻'),
      S('news', 'News Stand', '报摊', '📰'),
      B('Pine Plaza', '松林广场', [1, 1]),
      L('R', 'Cable Station', '缆车站', '🚡'),
      L('R', 'Lookout', '观景台', '🔭'),
      L('R', 'Eagle Rock', '鹰岩', '🦅'),
      S('chance', 'Chance', '机会', '❓'),
      L('S', 'Maple Lodge', '枫叶山庄', '🍁'), // 40
      L('S', 'Sunrise Point', '日出台', '🌄'),
      B('Maple Plaza', '枫叶广场', [9, 7]),
      L('T', 'Summit Peak', '山顶峰', '🏔️'),
      L('T', 'Cloud Temple', '云中寺', '🛕'),
      S('mystery', 'Mystery House', '神秘屋', '🏚️'),
      L('T', 'Sky Castle', '天空城堡', '🏰'),
      S('item', 'Gift Box', '礼物盒', '🎁'),
      L('T', 'Star Observatory', '观星台', '🔭'),
      S('chance', 'Chance', '机会', '❓'),
      L('S', 'Deer Meadow', '鹿苑', '🦌'), // 50
      S('lab', 'Research Lab', '研究所', '🔬'),
    ].map((t, i) => ({ ...t, at: ring[i] })),
    loop: 36,
    links: {
      8: [9, 36], 41: [42], 42: [20], 39: [40, 50], 50: [14], // east avenue and crossroads
      26: [27, 43], 49: [2], 32: [33, 51], 51: [46], // west avenue (skips Start) and crossroads
    },
    deco: [
      [9, 1, '🌲'], [9, 2, '🍁'], [9, 3, '🌲'], [9, 5, '🦌'], [9, 6, '🌳'],
      [1, 2, '🌲'], [1, 3, '🍁'], [1, 5, '🏞️'], [1, 6, '🌳'], [1, 7, '🦆'],
    ],
  };

  /** Fill in next / prev lists, district lots, banks and the hospital for a map. */
  function finishMap(id, m) {
    const n = m.tiles.length;
    m.id = id;
    m.next = m.tiles.map((_, i) => m.links[i] || [i < m.loop ? (i + 1) % m.loop : i + 1]);
    m.prev = m.tiles.map(() => []);
    m.next.forEach((outs, i) => outs.forEach((j) => m.prev[j].push(i)));
    m.prev.forEach((ins, i) => { if (!ins.length || m.next[i].some((j) => j >= n)) throw new Error(`map ${id}: tile ${i} is cut off`); });
    m.districtTiles = {};
    m.tiles.forEach((t, i) => { if (t.type === 'land') (m.districtTiles[t.d] = m.districtTiles[t.d] || []).push(i); });
    m.banks = m.tiles.map((t, i) => i).filter((i) => m.tiles[i].type === 'start' || m.tiles[i].type === 'bank');
    m.hospital = m.tiles.findIndex((t) => t.type === 'hospital');
    m.police = m.tiles.findIndex((t) => t.type === 'police');
    return m;
  }
  const MAPS = { classic: finishMap('classic', CLASSIC), valley: finishMap('valley', VALLEY) };

  // Facilities for big lots. Tolls depend on the visitor (see engine bigToll).
  const FACILITIES = {
    resort: { icon: '🏨', name: T('Resort', '度假村'), desc: T('Visitors pay {0} × their roll: the faster they travel, the more they pay.', '来客支付 {0} × 掷出的点数：走得越快付得越多。') },
    mall: { icon: '🏬', name: T('Mall', '购物中心'), desc: T('Visitors pay {0} for every lot the owner holds.', '主人每拥有一块地，来客就要多付 {0}。') },
    gas: { icon: '⛽', name: T('Gas Station', '加油站'), desc: T('Visitors pay {0}, or double if they are driving a car.', '来客支付 {0}，开车的人付双倍。') },
  };

  // Mystery House surprises.
  const MYSTERY = [
    { id: 'teleport', text: T('A trapdoor! You pop out somewhere else on the map.', '机关暗门！你从地图的另一个地方冒了出来。') },
    { id: 'treasure', text: T('You find a treasure chest in the attic: 10% of your worth (at least {m:200}, up to {m:5000}).', '你在阁楼找到一箱宝藏：总资产的 10%（最少 {m:200}，最多 {m:5000}）。') },
    { id: 'twoCards', text: T('A dusty box holds two item cards.', '一个落满灰的盒子里有两张道具卡。') },
    { id: 'freeLevel', text: T('A friendly ghost builds a free level on one of your lots.', '友善的幽灵帮你在一块地上免费加盖一层。') },
    { id: 'spirit', text: T('A spirit was hiding in the closet, and it follows you out.', '衣柜里躲着一只精灵，它跟着你出来了。') },
    { id: 'police', text: T('You set off the burglar alarm! The police take you away.', '你触发了防盗警报！被警察带走了。') },
    { id: 'bomb', text: T('Tick, tick… someone left a time bomb in your pocket.', '滴答，滴答……有人在你口袋里放了一颗定时炸弹。') },
    { id: 'robbed', text: T('A pickpocket in the dark! You lose 15% of your cash to the poorest player.', '黑暗中有扒手！你 15% 的现金落到了最穷的玩家手里。') },
  ];

  // Vehicles: how many dice you roll. Everyone starts with a scooter; cars are sold at the Car Dealer.
  const VEHICLES = {
    walk: { icon: '🚶', dice: 1, price: 0, name: T('On foot', '步行') },
    scooter: { icon: '🛵', dice: 2, price: 0, name: T('Scooter', '摩托车') },
    car: { icon: '🚗', dice: 3, price: 5000, name: T('Car', '汽车') },
  };

  const LEVELS = [
    { name: T('Vacant lot', '空地'), icon: '' },
    { name: T('Cottage', '小屋'), icon: '🛖' },
    { name: T('House', '洋房'), icon: '🏠' },
    { name: T('Apartments', '公寓'), icon: '🏢' },
    { name: T('Office Tower', '写字楼'), icon: '🏬' },
    { name: T('Skyscraper', '摩天楼'), icon: '🏙️' },
  ];

  // Item cards. `cost` is in points; `target` is what the player must choose;
  // `weight` makes strong cards rarer in gift boxes and chance draws (default 1).
  const ITEMS = {
    remote: { icon: '🎲', cost: 30, target: 'value', name: T('Remote Dice', '遥控骰子'), desc: T('Choose your next roll (from 1 to 6 per die you roll).', '自己决定下一次掷出的点数（每颗骰子 1–6 点）。') },
    roadblock: { icon: '🚧', cost: 20, target: 'tile', name: T('Roadblock', '路障'), desc: T('Place on a tile up to 8 ahead. Whoever reaches it stops there.', '放在前方 8 格内。经过的人会在那里停下。') },
    mine: { icon: '💣', cost: 40, target: 'tile', name: T('Landmine', '地雷'), desc: T('Place on a tile up to 8 ahead. Whoever steps on it goes to hospital.', '放在前方 8 格内。踩到的人会被送进医院。') },
    steal: { icon: '🧤', cost: 40, target: 'player', name: T('Pickpocket', '顺手牵羊'), desc: T('Take a random card from another player.', '随机拿走另一位玩家的一张卡。') },
    audit: { icon: '🔍', cost: 50, target: 'player', name: T('Tax Audit', '查税卡'), desc: T('Another player pays 20% of their cash to the bank.', '另一位玩家把 20% 的现金交给银行。') },
    share: { icon: '⚖️', cost: 60, target: 'none', name: T('Share the Wealth', '均富卡'), desc: T("Everyone's cash is split equally.", '所有人的现金平均分配。') },
    demolish: { icon: '🏗️', cost: 50, target: 'tile', name: T('Wrecking Ball', '拆迁卡'), desc: T("Knock one level off another player's building.", '把别人的建筑拆掉一级。') },
    turtle: { icon: '🐢', cost: 30, target: 'player', name: T('Turtle', '乌龟卡'), desc: T('Another player moves only 1 step for 3 turns.', '另一位玩家接下来 3 回合每次只走 1 步。') },
    freepass: { icon: '🎫', cost: 40, target: 'passive', name: T('Free Pass', '免费卡'), desc: T('Used automatically: skip one toll.', '自动使用：免付一次过路费。') },
    chime: { icon: '🎐', cost: 30, target: 'player', name: T('Wind Chime', '风铃'), desc: T("Ring it to send away anyone's spirit, even your own.", '摇响风铃，赶走任何人身上的精灵，包括你自己的。') },
    uturn: { icon: '↩️', cost: 30, target: 'player', name: T('U-Turn', '转向卡'), desc: T('Turn any player around, yourself included. They walk the other way from now on.', '让任何一位玩家（包括自己）掉头，从此往反方向走。') },
    stay: { icon: '⏸️', cost: 30, target: 'none', name: T('Stay Put', '停留卡'), desc: T("Don't move this turn: the tile you're on happens again (build again on your own lot!).", '本回合原地不动，再触发一次脚下的格子（可以在自己的地上再盖一层！）。') },
    bomb: { icon: '⏰', cost: 50, weight: 0.6, target: 'player', name: T('Time Bomb', '定时炸弹'), desc: T('Stick a bomb on another player. It goes off after 3 of their turns (hospital) unless they pass it on by walking onto someone else.', '把炸弹黏在另一位玩家身上。他的 3 回合后爆炸（住院），除非他走到别人身边把炸弹传出去。') },
    robot: { icon: '🤖', cost: 30, target: 'none', name: T('Cleaner Robot', '清道机器人'), desc: T('Clears every roadblock and landmine up to 10 steps ahead.', '清除前方 10 步内所有的路障和地雷。') },
    missile: { icon: '🚀', cost: 80, weight: 0.4, target: 'tile', name: T('Missile', '导弹'), desc: T('Hit any tile: a building there loses 2 levels and anyone standing there goes to hospital.', '轰炸任意一格：那里的建筑降两级，站在那里的人被送进医院。') },
    freeze: { icon: '❄️', cost: 40, weight: 0.7, target: 'player', name: T('Freeze', '冰冻卡'), desc: T('Another player is frozen and skips their next 2 turns (they still collect tolls).', '冻住另一位玩家，让他跳过接下来 2 回合（照样收过路费）。') },
    buyout: { icon: '🏷️', cost: 60, weight: 0.6, target: 'none', name: T('Buyout', '购地卡'), desc: T("Buy the rival lot you're standing on, building and all, paying its owner the full value.", '买下你脚下别人的地（连同建筑），按全价付给原主人。') },
    swapland: { icon: '🔁', cost: 60, weight: 0.5, target: 'tile', name: T('Land Swap', '换地卡'), desc: T('Swap your cheapest lot for a rival lot of your choice, buildings included.', '用你最便宜的一块地换别人的一块地，建筑一起交换。') },
    disaster: { icon: '🌋', cost: 50, weight: 0.5, target: 'tile', name: T('Earthquake', '地震卡'), desc: T('Pick a district: every building there loses a level (yours too!).', '选一个区域：那里每栋建筑都降一级（你的也不例外！）。') },
    alliance: { icon: '🤝', cost: 40, target: 'player', name: T('Alliance', '同盟卡'), desc: T('You and another player pay each other no tolls for 5 days.', '你和另一位玩家 5 天内互相不收过路费。') },
    swap: { icon: '🔄', cost: 40, target: 'player', name: T('Spirit Swap', '换灵卡'), desc: T('Swap spirits with another player.', '和另一位玩家交换身上的精灵。') },
  };

  // Spirits wander onto the road. Whoever passes one is followed by it for a few days.
  const SPIRITS = {
    luckycat: { icon: '🐱', good: true, name: T('Lucky Cat', '招财猫'), desc: T('Tolls you collect are doubled.', '你收到的过路费翻倍。') },
    owl: { icon: '🦉', good: true, name: T('Guardian Owl', '守护猫头鹰'), desc: T("Other players' cards can't touch you, and landmines fizzle.", '别人的道具卡对你无效，地雷也不会爆炸。') },
    fairy: { icon: '🧚', good: true, name: T('Builder Fairy', '建筑仙子'), desc: T('Building upgrades are free.', '升级建筑不用花钱。') },
    raincloud: { icon: '🌧️', good: false, name: T('Gloomy Cloud', '倒霉乌云'), desc: T('Tolls you pay are doubled.', '你支付的过路费翻倍。') },
    snail: { icon: '🐌', good: false, name: T('Sleepy Snail', '瞌睡蜗牛'), desc: T('You roll only one die.', '你只能掷一颗骰子。') },
    moth: { icon: '🦋', good: false, name: T('Money Moth', '吃钱飞蛾'), desc: T('Nibbles 5% of your cash at the start of each of your turns.', '每次轮到你时，吃掉你 5% 的现金。') },
  };

  // Companies on the stock market (all fictional). Prices are per share; trades are in lots of 100.
  const STOCKS = {
    rocket: { icon: '🚗', price: 30, vol: 0.07, name: T('Rocket Motors', '火箭汽车') },
    noodle: { icon: '🍜', price: 18, vol: 0.05, name: T('Noodle King', '面条大王') },
    pixel: { icon: '🎮', price: 42, vol: 0.1, name: T('Pixel Games', '像素游戏') },
    bloom: { icon: '💊', price: 25, vol: 0.06, name: T('Bloom Pharma', '花开制药') },
    wave: { icon: '🚢', price: 14, vol: 0.08, name: T('Wave Shipping', '浪花航运') },
    volt: { icon: '⚡', price: 36, vol: 0.06, name: T('Volt Energy', '闪电能源') },
  };

  const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  // Original characters. `ai` shapes how a bot plays them.
  const CHARACTERS = {
    candy: {
      icon: '🍬', color: '#e84393', name: T('Candy Tang', '唐糖'),
      bio: T('Sweet smile, ruthless builder.', '笑容甜美，盖楼毫不手软。'),
      ai: { reserve: 3000, upgrade: 0.6, itemUse: 0.5, saver: 0.3, trader: 0.4, gambler: 0.3, borrows: true, drives: true, likes: ['missile', 'buyout', 'demolish', 'stay', 'freepass', 'remote', 'robot'] },
      lines: {
        buy: [T('Mine now, sweetie!', '归我啦，亲爱的！'), T('Perfect spot for a tower.', '盖大楼的好地方。')],
        payBig: [T('Ouch, my pocket money!', '哎呀，我的零花钱！')],
        collect: [T('Thank you, come again!', '谢谢光临，欢迎再来！')],
        hospital: [T('Not my hair!', '我的发型！')],
        win: [T('Sweet victory!', '甜蜜的胜利！')],
        spiritGood: [T('Ooh, a new friend!', '哇，新朋友！')],
        spiritBad: [T('Shoo! Go bother someone else!', '走开！去烦别人吧！')],
      },
    },
    zhou: {
      icon: '👴', color: '#2e86de', name: T('Grandpa Zhou', '周爷爷'),
      bio: T('Saves every coin and never rushes.', '一分一毫都存着，从不着急。'),
      ai: { reserve: 6000, upgrade: 1.0, itemUse: 0.3, saver: 0.9, trader: 0.2, gambler: 0.1, borrows: false, drives: false, likes: ['freepass', 'alliance', 'robot', 'chime', 'stay', 'remote'] },
      lines: {
        buy: [T('A good investment, slow and steady.', '稳稳当当，好投资。')],
        payBig: [T('In my day, roads were free!', '我年轻时走路可不要钱！')],
        collect: [T('Every coin counts.', '积少成多啊。')],
        hospital: [T('My poor old back…', '哎哟，我的老腰……')],
        win: [T('Patience pays off.', '耐心总有回报。')],
        spiritGood: [T('Good fortune favours the patient.', '好运总是眷顾有耐心的人。')],
        spiritBad: [T('Bah, bad luck again.', '唉，又倒霉了。')],
      },
    },
    fei: {
      icon: '🛵', color: '#f39c12', name: T('Speedy Fei', '阿飞'),
      bio: T('Buys first, thinks later.', '先买了再说。'),
      ai: { reserve: 800, upgrade: 0.3, itemUse: 0.6, saver: 0, trader: 0.6, gambler: 0.9, borrows: true, drives: true, likes: ['bomb', 'remote', 'mine', 'uturn', 'freeze', 'roadblock'] },
      lines: {
        buy: [T("Sold! Don't think, just buy!", '成交！想那么多干嘛！'), T('Vroom! Got it!', '呜——拿下！')],
        payBig: [T('Easy come, easy go!', '来得快去得快！')],
        collect: [T('Ka-ching!', '叮当！')],
        hospital: [T('Who put that there?!', '谁放的地雷？！')],
        win: [T('Fastest fortune in town!', '全城最快的暴发户！')],
        spiritGood: [T('Lucky me, as always!', '我就是运气好！')],
        spiritBad: [T("Whatever, I'm still fast!", '无所谓，我照样快！')],
      },
    },
    lily: {
      icon: '🦊', color: '#8e44ad', name: T('Sly Lily', '狐狸莉莉'),
      bio: T('Never without a trick up her sleeve.', '袖子里永远藏着一招。'),
      ai: { reserve: 4000, upgrade: 0.8, itemUse: 0.85, saver: 0.4, trader: 0.5, gambler: 0.4, borrows: true, drives: true, likes: ['swapland', 'bomb', 'steal', 'freeze', 'audit', 'swap', 'uturn'] },
      lines: {
        buy: [T('This fits my plan nicely.', '正合我意。')],
        payBig: [T("I'll get that back, you'll see.", '我会讨回来的，等着瞧。')],
        collect: [T('Fufu, thank you~', '呵呵，谢啦～')],
        hospital: [T("Someone's going to pay for this!", '这笔账我记下了！')],
        win: [T('All according to plan.', '一切尽在掌握。')],
        spiritGood: [T('A useful little helper.', '好用的小帮手。')],
        spiritBad: [T('I know just who to pass this to…', '我知道该把它送给谁……')],
      },
    },
    hu: {
      icon: '🤓', color: '#16a085', name: T('Dr. Hu', '胡博士'),
      bio: T('Calculates the odds of everything.', '凡事都要算一算概率。'),
      ai: { reserve: 5000, upgrade: 0.9, itemUse: 0.5, saver: 0.5, trader: 0.9, gambler: 0.1, borrows: false, drives: true, likes: ['buyout', 'disaster', 'audit', 'remote', 'robot', 'alliance', 'freepass'] },
      lines: {
        buy: [T('Expected value: excellent.', '期望收益：非常好。')],
        payBig: [T('Statistically unlikely… and yet.', '从统计上看不太可能……然而。')],
        collect: [T('As calculated.', '和我算的一样。')],
        hospital: [T("I didn't account for that variable.", '这个变量我没算到。')],
        win: [T('Q.E.D.', '证毕。')],
        spiritGood: [T('A favourable variable.', '一个有利的变量。')],
        spiritBad: [T('Probability is cruel.', '概率真残酷。')],
      },
    },
    tiger: {
      icon: '🐯', color: '#d35400', name: T('Little Tiger', '小虎'),
      bio: T('Brave, cheerful, and a bit lucky.', '勇敢开朗，还有点运气。'),
      ai: { reserve: 4000, upgrade: 0.8, itemUse: 0.4, saver: 0.4, trader: 0.4, gambler: 0.5, borrows: true, drives: true, likes: ['missile', 'remote', 'stay', 'freepass', 'robot', 'swap', 'turtle'] },
      lines: {
        buy: [T('Roar! This one is mine!', '嗷呜！这块是我的！')],
        payBig: [T('Aww, my savings!', '呜，我的存钱罐！')],
        collect: [T('Yay, treats for me!', '耶，有零食吃了！')],
        hospital: [T("I'm OK… I'm OK…", '我没事……我没事……')],
        win: [T('Tiger power!', '老虎最棒！')],
        spiritGood: [T('Yay, a buddy!', '耶，有伙伴了！')],
        spiritBad: [T('Waaah, go away!', '哇——快走开！')],
      },
    },
  };

  // Chance cards (for whoever lands on a Chance tile).
  const CHANCE = [
    { id: 'wallet', effect: { type: 'money', amount: 1500 }, text: T('You find a wallet and the owner rewards you {m:1500}.', '你捡到钱包，失主奖励你 {m:1500}。') },
    { id: 'speeding', effect: { type: 'money', amount: -800 }, text: T('Speeding ticket: pay {m:800}.', '超速罚单：支付 {m:800}。') },
    { id: 'birthday', effect: { type: 'collectEach', amount: 300 }, text: T("It's your birthday! Everyone gives you {m:300}.", '你过生日！每人送你 {m:300}。') },
    { id: 'dinner', effect: { type: 'payEach', amount: 200 }, text: T('You treat everyone to dinner: pay each player {m:200}.', '你请大家吃饭：向每位玩家支付 {m:200}。') },
    { id: 'stars', effect: { type: 'points', amount: 40 }, text: T('Lucky streak! Gain 40 points.', '手气不错！获得 40 点券。') },
    { id: 'gift', effect: { type: 'item' }, text: T('A secret admirer sends you an item card.', '神秘人送你一张道具卡。') },
    { id: 'food', effect: { type: 'hospital' }, text: T('Bad street food! Off to hospital.', '路边摊吃坏了肚子！去医院吧。') },
    { id: 'shortcut', effect: { type: 'move', steps: 3 }, text: T('You find a shortcut: move forward 3.', '你发现一条近路：前进 3 格。') },
    { id: 'lost', effect: { type: 'move', steps: -3 }, text: T('You took a wrong turn: move back 3.', '你走错了路：后退 3 格。') },
    { id: 'stocks', effect: { type: 'percent', pct: 0.1, cap: 3000 }, text: T('Your side business booms: gain 10% of your cash (up to {m:3000}).', '你的副业大赚：获得现金的 10%（最多 {m:3000}）。') },
    { id: 'hotTip', effect: { type: 'stockTip', pct: 0.2 }, text: T('A hot tip! {s} shares jump 20%.', '内幕消息！{s}股价上涨 20%。') },
    { id: 'repairs', effect: { type: 'buildingTax', perLevel: 200 }, text: T('Repairs: pay {m:200} for each building level you own.', '房屋维修：每一级建筑支付 {m:200}。') },
    { id: 'lottery', effect: { type: 'money', amount: 3000 }, text: T('Scratch card winner! Collect {m:3000}.', '刮刮乐中奖！领取 {m:3000}。') },
  ];

  // News headlines (affect everyone).
  const NEWS = [
    { id: 'bonus', effect: { type: 'everyMoney', amount: 1000 }, text: T('City bonus day: everyone gets {m:1000}.', '城市福利日：每人获得 {m:1000}。') },
    { id: 'taxes', effect: { type: 'everyPercent', pct: 0.1 }, text: T('Tax season: everyone pays 10% of their cash.', '缴税季：每人缴纳 10% 的现金。') },
    { id: 'festival', effect: { type: 'everyPoints', amount: 30 }, text: T('Lantern festival: everyone gets 30 points.', '灯笼节：每人获得 30 点券。') },
    { id: 'typhoon', effect: { type: 'districtDown' }, text: T('A typhoon hits {d}: every building there loses a level.', '台风袭击{d}：那里的每栋建筑都降一级。') },
    { id: 'boom', effect: { type: 'districtUp' }, text: T('Building boom in {d}: every owned lot there gains a level.', '{d}掀起建设热潮：那里每块有主的地都升一级。') },
    { id: 'stockBoom', effect: { type: 'stockMove', pct: 0.3 }, text: T('Market rally: {s} shares soar 30%.', '股市大涨：{s}股价飙升 30%。') },
    { id: 'stockCrash', effect: { type: 'stockMove', pct: -0.3 }, text: T('Scandal! {s} shares crash 30%.', '丑闻曝光！{s}股价暴跌 30%。') },
    { id: 'robin', effect: { type: 'robinHood', amount: 2000 }, text: T('Charity drive: the richest player gives {m:2000} to the poorest.', '慈善募捐：最富有的玩家给最穷的玩家 {m:2000}。') },
  ];

  const Data = {
    START_CASH: 20000,
    SALARY: 2000,
    START_POINTS: 50,
    POINTS_TILE: 30,
    HAND_LIMIT: 6,
    HOSPITAL_TURNS: 2,
    TURTLE_TURNS: 3,
    BIG_PRICE: 6000,
    FACILITY_COST: 4000,
    BIG_EMPTY_TOLL: 500,
    RESORT_RATE: 350,
    MALL_RATE: 250,
    GAS_TOLL: 2000,
    JAIL_TURNS: 2,
    BAIL: 1000,
    LAB_OFFER: 3,
    STAKE: 500,
    SLOT_SYMBOLS: ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'],
    SLOT_TRIPLE: 10, // × stake for three of a kind
    SLOT_PAIR: 2, // × stake for a pair
    HILO_ROUNDS: 4,
    FACILITIES,
    MYSTERY,
    BOMB_TURNS: 3,
    FREEZE_TURNS: 2,
    ALLIANCE_DAYS: 5,
    ROBOT_RANGE: 10,
    MISSILE_LEVELS: 2,
    TAX_RATE: 0.1,
    AUDIT_RATE: 0.2,
    UPGRADE_RATE: 0.5,
    TOLL: [0.1, 0.35, 0.8, 1.5, 2.4, 3.8], // × land price, by building level
    DISTRICT_BONUS: 0.5, // +50% toll per other lot the owner holds in the district
    SELL_RATE: 0.5,
    MAX_LEVEL: 5,
    BLOCK_RANGE: 8,
    REMOTE_MAX: 18,
    BOT_LEVELS: ['easy', 'normal', 'hard'],
    SPIRIT_DAYS: 5,
    SPIRITS_ON_BOARD: 3,
    SPIRIT_SPAWN_CHANCE: 0.5,
    MOTH_RATE: 0.05,
    MONTH_POINTS: 20,
    DEPOSIT_RATE: 0.03, // interest on deposits, per month
    LOAN_RATE: 0.05, // interest on loans, per month
    LOAN_LIMIT: 0.6, // borrow up to 60% of your land's value
    LOT: 100, // shares per trade
    DIVIDEND: 0.02, // per month, × share price
    STOCK_MIN: 2,
    STOCK_HISTORY: 30,
    TICKET_PRICE: 500,
    TICKETS_PER_MONTH: 3,
    LOTTERY_NUMBERS: 20,
    LOTTERY_SEED: 5000, // the bank adds this to the pot at every draw
    STOCKS,
    MONTHS,
    SPIRITS,
    MAPS,
    VEHICLES,
    LEVELS,
    ITEMS,
    CHARACTERS,
    CHANCE,
    NEWS,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
  else (root.FR = root.FR || {}).Data = Data;
})(this);
