/*
 * Fortune Road — game data: the map, districts, characters, item cards and
 * events. Everything here is original to this project.
 * Text comes in pairs: { en, zh }.
 */
(function (root) {
  'use strict';

  const T = (en, zh) => ({ en, zh });

  // The road winds around an 11 × 9 grid; the center of the board holds the panel.
  const PATH = [
    [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [10, 0],
    [10, 1], [10, 2], [9, 2], [8, 2], [8, 3], [8, 4], [9, 4], [10, 4], [10, 5], [10, 6], [10, 7],
    [10, 8], [9, 8], [8, 8], [7, 8], [6, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8],
    [0, 8], [0, 7], [0, 6], [1, 6], [2, 6], [2, 5], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1],
  ];

  const DISTRICTS = {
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
  };

  const L = (d, en, zh, icon) => ({ type: 'land', d, name: T(en, zh), icon });
  const S = (type, en, zh, icon) => ({ type, name: T(en, zh), icon });

  // One entry per PATH position.
  const TILES = [
    S('start', 'Start', '起点', '🚩'),
    L('A', 'Fish Market', '鱼市', '🐟'),
    L('A', 'Anchor Bay', '锚湾', '⚓'),
    S('item', 'Gift Box', '礼物盒', '🎁'),
    L('B', 'Tea House', '茶馆', '🍵'),
    L('B', 'Lantern Lane', '灯笼巷', '🏮'),
    L('B', 'Clock Tower', '钟楼', '🕰️'),
    S('chance', 'Chance', '机会', '❓'),
    L('C', 'Noodle Alley', '面馆巷', '🍜'),
    L('C', 'Night Market', '夜市', '🍢'),
    S('shop', 'Item Shop', '道具店', '🛒'),
    L('D', 'Rose Garden', '玫瑰园', '🌹'),
    L('D', 'Frog Pond', '青蛙池', '🐸'),
    S('points', 'Lucky Star', '幸运星', '⭐'),
    L('D', 'Bamboo Grove', '竹林', '🎋'),
    S('news', 'News Stand', '报摊', '📰'),
    L('E', 'Library', '图书馆', '📚'),
    L('E', 'Science Hall', '科学馆', '🔬'),
    S('tax', 'Tax Office', '税务局', '🧾'),
    L('E', 'Stadium', '体育场', '🏟️'),
    S('item', 'Gift Box', '礼物盒', '🎁'),
    L('F', 'Robot Lab', '机器人馆', '🤖'),
    S('hospital', 'Hospital', '医院', '🏥'),
    L('F', 'Data Center', '数据中心', '💾'),
    L('F', 'Rocket Works', '火箭厂', '🚀'),
    S('chance', 'Chance', '机会', '❓'),
    L('G', 'Ferry Pier', '渡口', '⛴️'),
    L('G', 'River Walk', '江滨路', '🚶'),
    S('points', 'Lucky Star', '幸运星', '⭐'),
    L('G', 'Bridge Plaza', '大桥广场', '🌉'),
    S('shop', 'Item Shop', '道具店', '🛒'),
    L('H', 'Stock Exchange', '交易所', '📈'),
    S('bank', 'City Bank', '城市银行', '🏛️'),
    L('H', 'Gold Vault', '金库', '💰'),
    L('H', 'Bank Tower', '银行大厦', '🏦'),
    S('lottery', 'Lottery Kiosk', '彩票亭', '🎟️'),
    L('I', 'Sky Garden', '空中花园', '🌿'),
    L('I', 'Grand Hotel', '大酒店', '🏨'),
    S('item', 'Gift Box', '礼物盒', '🎁'),
    L('I', 'Opera House', '歌剧院', '🎭'),
    S('chance', 'Chance', '机会', '❓'),
    L('J', 'Peacock Villa', '孔雀别墅', '🦚'),
    L('J', 'Crown Palace', '皇冠宫', '👑'),
    S('points', 'Lucky Star', '幸运星', '⭐'),
  ];

  // Decorations for empty grid cells inside the road.
  const DECO = [
    [9, 3, '⛲'], [1, 5, '🎡'], [1, 1, '🌳'], [2, 1, '🌲'], [1, 2, '🦆'], [2, 2, '🌷'],
    [1, 3, '🌳'], [2, 3, '🏞️'], [8, 5, '🌲'], [9, 5, '🌳'], [8, 6, '🎠'], [9, 6, '🌷'],
    [8, 7, '🌳'], [9, 7, '🐿️'], [8, 1, '🌲'], [9, 1, '🌳'], [10, 3, '🌴'], [0, 5, '🌴'],
  ];

  const LEVELS = [
    { name: T('Vacant lot', '空地'), icon: '' },
    { name: T('Cottage', '小屋'), icon: '🛖' },
    { name: T('House', '洋房'), icon: '🏠' },
    { name: T('Apartments', '公寓'), icon: '🏢' },
    { name: T('Office Tower', '写字楼'), icon: '🏬' },
    { name: T('Skyscraper', '摩天楼'), icon: '🏙️' },
  ];

  // Item cards. `cost` is in points; `target` is what the player must choose.
  const ITEMS = {
    remote: { icon: '🎲', cost: 30, target: 'value', name: T('Remote Dice', '遥控骰子'), desc: T('Choose your next roll (2–12).', '自己决定下一次掷出的点数（2–12）。') },
    roadblock: { icon: '🚧', cost: 20, target: 'tile', name: T('Roadblock', '路障'), desc: T('Place on a tile up to 8 ahead. Whoever reaches it stops there.', '放在前方 8 格内。经过的人会在那里停下。') },
    mine: { icon: '💣', cost: 40, target: 'tile', name: T('Landmine', '地雷'), desc: T('Place on a tile up to 8 ahead. Whoever steps on it goes to hospital.', '放在前方 8 格内。踩到的人会被送进医院。') },
    steal: { icon: '🧤', cost: 40, target: 'player', name: T('Pickpocket', '顺手牵羊'), desc: T('Take a random card from another player.', '随机拿走另一位玩家的一张卡。') },
    audit: { icon: '🔍', cost: 50, target: 'player', name: T('Tax Audit', '查税卡'), desc: T('Another player pays 20% of their cash to the bank.', '另一位玩家把 20% 的现金交给银行。') },
    share: { icon: '⚖️', cost: 60, target: 'none', name: T('Share the Wealth', '均富卡'), desc: T("Everyone's cash is split equally.", '所有人的现金平均分配。') },
    demolish: { icon: '🏗️', cost: 50, target: 'tile', name: T('Wrecking Ball', '拆迁卡'), desc: T("Knock one level off another player's building.", '把别人的建筑拆掉一级。') },
    turtle: { icon: '🐢', cost: 30, target: 'player', name: T('Turtle', '乌龟卡'), desc: T('Another player moves only 1 step for 3 turns.', '另一位玩家接下来 3 回合每次只走 1 步。') },
    freepass: { icon: '🎫', cost: 40, target: 'passive', name: T('Free Pass', '免费卡'), desc: T('Used automatically: skip one toll.', '自动使用：免付一次过路费。') },
    chime: { icon: '🎐', cost: 30, target: 'player', name: T('Wind Chime', '风铃'), desc: T("Ring it to send away anyone's spirit, even your own.", '摇响风铃，赶走任何人身上的精灵，包括你自己的。') },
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
      ai: { reserve: 3000, upgrade: 0.6, itemUse: 0.5, saver: 0.3, trader: 0.4, gambler: 0.3, borrows: true, likes: ['demolish', 'freepass', 'remote', 'roadblock'] },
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
      ai: { reserve: 6000, upgrade: 1.0, itemUse: 0.3, saver: 0.9, trader: 0.2, gambler: 0.1, borrows: false, likes: ['freepass', 'chime', 'remote', 'turtle'] },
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
      ai: { reserve: 800, upgrade: 0.3, itemUse: 0.6, saver: 0, trader: 0.6, gambler: 0.9, borrows: true, likes: ['remote', 'mine', 'roadblock', 'turtle'] },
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
      ai: { reserve: 4000, upgrade: 0.8, itemUse: 0.85, saver: 0.4, trader: 0.5, gambler: 0.4, borrows: true, likes: ['swap', 'steal', 'audit', 'turtle', 'mine', 'share'] },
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
      ai: { reserve: 5000, upgrade: 0.9, itemUse: 0.5, saver: 0.5, trader: 0.9, gambler: 0.1, borrows: false, likes: ['audit', 'remote', 'chime', 'share', 'freepass'] },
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
      ai: { reserve: 4000, upgrade: 0.8, itemUse: 0.4, saver: 0.4, trader: 0.4, gambler: 0.5, borrows: true, likes: ['remote', 'freepass', 'swap', 'turtle', 'roadblock'] },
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
    TAX_RATE: 0.1,
    AUDIT_RATE: 0.2,
    UPGRADE_RATE: 0.5,
    TOLL: [0.1, 0.35, 0.8, 1.5, 2.4, 3.8], // × land price, by building level
    DISTRICT_BONUS: 0.5, // +50% toll per other lot the owner holds in the district
    SELL_RATE: 0.5,
    MAX_LEVEL: 5,
    BLOCK_RANGE: 8,
    SPIRIT_DAYS: 5,
    SPIRITS_ON_BOARD: 3,
    SPIRIT_SPAWN_CHANCE: 0.5,
    MOTH_RATE: 0.05,
    MONTH_POINTS: 20,
    BANKS: [0, TILES.findIndex((t) => t.type === 'bank')], // Start also counts as a bank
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
    COLS: 11,
    ROWS: 9,
    PATH,
    TILES,
    DISTRICTS,
    DECO,
    LEVELS,
    ITEMS,
    CHARACTERS,
    CHANCE,
    NEWS,
    HOSPITAL: TILES.findIndex((t) => t.type === 'hospital'),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
  else (root.FR = root.FR || {}).Data = Data;
})(this);
