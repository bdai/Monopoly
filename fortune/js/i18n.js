/*
 * Fortune Road — interface text in English and Simplified Chinese.
 * tr('key', ...args) fills {0}, {1}… in the current language.
 */
(function (root) {
  'use strict';

  const KEY = 'fr-lang';
  const LANGS = { en: 'English', zh: '中文' };
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) || (/^zh/i.test(navigator.language || '') ? 'zh' : 'en'); } catch (e) { /* storage unavailable */ }
  if (!LANGS[lang]) lang = 'en';

  const TEXT = {
    // setup
    title: ['Fortune Road', '财富大道'],
    tagline: ['Buy land, build skyscrapers, play sneaky cards, and be the richest on the road.', '买地盖楼，打出妙招道具卡，成为大道上最富有的人。'],
    resumeLine: ['You have a game in progress (day {0}).', '你有一局未完成的游戏（第 {0} 天）。'],
    resume: ['Resume game', '继续游戏'],
    players: ['Players', '玩家'],
    human: ['Human', '真人'],
    bot: ['Bot', '电脑'],
    addPlayer: ['+ Add player', '+ 添加玩家'],
    remove: ['Remove', '移除'],
    length: ['Game length', '游戏时长'],
    rounds: ['{0} days', '{0} 天'],
    untilOne: ['Until one player is left', '直到只剩一位玩家'],
    start: ['Start game', '开始游戏'],
    language: ['Language', '语言'],

    // game
    round: ['Day {0}', '第 {0} 天'],
    roundOf: ['Day {0} of {1}', '第 {0} / {1} 天'],
    monthsShort: [['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], null],
    monthsLong: [['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], null],
    spiritDays: ['{0} days', '{0} 天'],
    freeCost: ['free (Builder Fairy)', '免费（建筑仙子）'],
    spiritHere: ['{0} is waiting here. Pass by and it will follow you for {1} days.', '{0}在这里等着。经过这里，它会跟着你 {1} 天。'],
    spiritsTitle: ['Spirits', '精灵'],
    spiritsIntro: ['Spirits wait on the road. Pass one and it follows you for {0} days; a new one replaces the old. A Wind Chime sends one away, and a Spirit Swap trades them.', '精灵会在大道上等候。经过它，它会跟着你 {0} 天；遇到新的精灵会替换旧的。风铃可以赶走精灵，换灵卡可以交换精灵。'],
    good: ['Good', '好运'],
    bad: ['Bad', '霉运'],
    rolling: ['🎲 Rolling…', '🎲 掷骰中…'],
    moving: ['{0} is moving…', '{0} 正在移动…'],
    thinking: ['🤖 {0} is thinking…', '🤖 {0} 正在思考…'],
    roll: ['🎲 Roll dice', '🎲 掷骰子'],
    remoteReady: ['Remote dice set to {0}', '遥控骰子已设为 {0} 点'],
    turtleNow: ['🐢 Turtle: only 1 step this turn', '🐢 乌龟状态：本回合只走 1 步'],
    yourCards: ['Your cards (play before rolling)', '你的道具卡（掷骰前使用）'],
    noCards: ['No cards. Visit a 🛒 shop or 🎁 gift box.', '没有道具卡。去 🛒 道具店或 🎁 礼物盒看看吧。'],
    passive: ['works automatically', '自动生效'],
    buyQ: ['Buy {0} for {1}?', '以 {1} 买下{0}吗？'],
    upgradeQ: ['Build {0} on {1} for {2}?', '花 {2} 在{1}建成{0}吗？'],
    tollNow: ['Toll now {0} → after {1}', '过路费 {0} → 升级后 {1}'],
    yes: ['Yes', '是'],
    no: ['No', '否'],
    buy: ['Buy', '购买'],
    build: ['Build', '建造'],
    skip: ['Skip', '跳过'],
    endTurn: ['End turn ➜', '结束回合 ➜'],
    shopTitle: ['🛒 Item Shop — you have {0} points', '🛒 道具店——你有 {0} 点券'],
    shopDone: ['Leave shop', '离开商店'],
    pts: ['{0} pts', '{0} 点券'],
    handFullShort: ['Hand full', '手牌已满'],
    choosePlayer: ['Use {0} on whom?', '对谁使用{0}？'],
    chooseTile: ['Click a highlighted tile for {0}.', '点击高亮的格子放置{0}。'],
    chooseValue: ['Choose your next roll:', '选择下一次掷出的点数：'],
    cancel: ['Cancel', '取消'],
    noTargets: ['No valid target for this card right now.', '现在没有可以使用这张卡的目标。'],
    winnerIs: ['{0} wins!', '{0} 获胜！'],
    finalWorth: ['Net worth {0} after {1} days.', '经过 {1} 天，总资产 {0}。'],
    playAgain: ['Play again', '再来一局'],
    chanceCard: ['Chance', '机会'],
    newsCard: ['News', '新闻'],

    // side panel
    cash: ['Cash', '现金'],
    points: ['Points', '点券'],
    worth: ['Worth {0}', '总资产 {0}'],
    cards: ['Cards', '道具卡'],
    inHospitalShort: ['🏥 {0}', '🏥 {0}'],
    bankruptShort: ['Bankrupt', '已破产'],
    BOT: ['BOT', '电脑'],
    menu: ['Menu', '菜单'],
    help: ['Help', '帮助'],
    soundOn: ['Turn sound on', '打开声音'],
    soundOff: ['Mute sound', '静音'],
    speed: ['Bots', '电脑速度'],
    slow: ['slow', '慢'],
    normal: ['normal', '中'],
    fast: ['fast', '快'],

    // tile info
    district: ['District: {0}', '区域：{0}'],
    price: ['Price', '价格'],
    upgradeCost: ['Each upgrade', '每次升级'],
    owner: ['Owner', '主人'],
    nobody: ['Nobody yet', '暂无'],
    level: ['Building', '建筑'],
    currentToll: ['Toll now', '当前过路费'],
    tollTable: ['Toll by building (one lot owned)', '各级过路费（只拥有一块时）'],
    districtNote: ['Owning more lots in the same district raises every toll there by 50% per extra lot.', '在同一区域每多拥有一块地，那里每块地的过路费都提高 50%。'],
    close: ['Close', '关闭'],
    blockHere: ['⚠️ {0} on this tile', '⚠️ 此格有{0}'],
    tileHelp: {
      start: ['Collect {0} every time you pass.', '每次经过领取 {0}。'],
      item: ['Get a free item card.', '免费获得一张道具卡。'],
      chance: ['Draw a chance card: good luck or bad.', '抽一张机会卡：可能是好运，也可能是霉运。'],
      shop: ['Spend points on item cards.', '用点券购买道具卡。'],
      points: ['Earn {0} points.', '获得 {0} 点券。'],
      news: ['A headline that affects everyone.', '影响所有人的新闻。'],
      tax: ['Pay 10% of your cash.', '缴纳 10% 的现金。'],
      hospital: ['Landmine victims rest here for {0} turns. Visitors are fine.', '踩到地雷的人在此住院 {0} 回合。路过没事。'],
      park: ['A peaceful rest. Nothing happens.', '安静休息，什么也不会发生。'],
    },

    // menu / help
    menuTitle: ['Menu', '菜单'],
    saved: ['The game saves automatically in this browser.', '游戏会自动保存在这个浏览器中。'],
    quit: ['Quit to new game', '退出并开始新游戏'],
    quitQ: ['Quit this game and start a new one?', '退出本局并开始新游戏吗？'],
    howTo: ['How to play', '玩法说明'],
    gotIt: ['Got it', '知道了'],
    rulesList: [
      [
        'Roll two dice and move along the road. Pass Start to collect {0}.',
        'Land on an empty lot to buy it. Land on your own lot again to build one level higher, from a cottage up to a skyscraper.',
        "Land on someone else's lot and pay their toll. Owning several lots in one district raises the toll. Owners in hospital can't collect.",
        'Play item cards before rolling. Get them from 🎁 gift boxes, ⭐ points and the 🛒 shop.',
        "Can't pay? Your cheapest lots are sold to the bank at half value. If that's not enough, you're bankrupt.",
        'The last player left wins — or, with a round limit, the richest player when time runs out.',
      ],
      [
        '掷两颗骰子沿着大道前进。经过起点领取 {0}。',
        '停在空地上可以买下它。再次停在自己的地上可以加盖一级，从小屋一直盖到摩天楼。',
        '停在别人的地上要付过路费。在同一区域拥有多块地，过路费会更高。主人住院时收不到过路费。',
        '掷骰前可以使用道具卡。道具卡来自 🎁 礼物盒、⭐ 点券和 🛒 道具店。',
        '付不起钱？你最便宜的地会以半价卖给银行。还不够就破产。',
        '最后留下的玩家获胜；如果设了回合上限，时间到时最富有的玩家获胜。',
      ],
    ],
    keysTitle: ['Keyboard', '键盘'],
    keysList: [
      ['R / Space: roll · Y / N: yes / no · E: end turn · 1–6: play a card · Esc: cancel · L: language · S: sound · ?: help',
        'R / 空格：掷骰 · Y / N：是 / 否 · E：结束回合 · 1–6：使用道具卡 · Esc：取消 · L：语言 · S：声音 · ?：帮助'],
    ],

    // errors
    errors: {
      'No such card.': ['No such card.', '没有这张卡。'],
      'This card works automatically.': ['This card works automatically.', '这张卡会自动生效。'],
      'Choose a number from 2 to 12.': ['Choose a number from 2 to 12.', '请选择 2 到 12 之间的数字。'],
      'Choose one of the highlighted tiles.': ['Choose one of the highlighted tiles.', '请选择高亮的格子。'],
      'Choose another player.': ['Choose another player.', '请选择另一位玩家。'],
      'Not enough points.': ['Not enough points.', '点券不足。'],
      'Your hand is full.': ['Your hand is full.', '你的手牌已满。'],
    },

    // log
    log: {
      gameStart: ['The game begins! Everyone starts with one item card.', '游戏开始！每人先获得一张道具卡。'],
      turnOf: ["— {0}'s turn —", '—— 轮到 {0} ——'],
      rolls: ['{0} rolls {1}.', '{0} 掷出 {1} 点。'],
      remoteRoll: ['{0} rolls {1} with the remote dice.', '{0} 用遥控骰子掷出 {1} 点。'],
      turtleStep: ['{0} crawls 1 step like a turtle.', '{0} 像乌龟一样只走 1 步。'],
      passStart: ['{0} passes Start and collects {1}.', '{0} 经过起点，领取 {1}。'],
      landsOn: ['{0} arrives at {1}.', '{0} 来到{1}。'],
      buy: ['{0} buys {1} for {2}.', '{0} 以 {2} 买下{1}。'],
      upgrade: ['{0} builds {1} on {2} for {3}.', '{0} 花 {3} 在{2}建成{1}。'],
      skipBuy: ['{0} passes on {1}.', '{0} 放弃了{1}。'],
      cantAfford: ["{0} can't afford {1}.", '{0} 买不起{1}。'],
      toll: ['{0} pays {1} a toll of {2}.', '{0} 向 {1} 支付过路费 {2}。'],
      ownerAway: ['{0} is in hospital, so {1} pays nothing!', '{0} 正在住院，{1} 免费通过！'],
      freePass: ['{0} shows a Free Pass and pays nothing.', '{0} 出示免费卡，一分不付。'],
      getItem: ['{0} gets a card: {1}.', '{0} 获得道具卡：{1}。'],
      handFull: ["{0}'s hand is full.", '{0} 的手牌已满。'],
      points: ['{0} earns {1} points.', '{0} 获得 {1} 点券。'],
      tax: ['{0} pays {1} in tax.', '{0} 缴税 {1}。'],
      mine: ['Boom! {0} steps on a landmine at {1}.', '轰！{0} 在{1}踩到了地雷。'],
      block: ['{0} is stopped by a roadblock at {1}.', '{0} 在{1}被路障拦住。'],
      hospital: ['{0} goes to hospital for {1} turns.', '{0} 被送进医院，住院 {1} 回合。'],
      inHospital: ['{0} rests in hospital ({1} turns left).', '{0} 在医院休养（还剩 {1} 回合）。'],
      spiritAppears: ['{0} appears at {1}.', '{0}出现在{1}。'],
      spiritJoins: ['{0} is now followed by {1} for {2} days.', '{1}跟上了 {0}，持续 {2} 天。'],
      spiritLeaves: ['{1} leaves {0}.', '{1}离开了 {0}。'],
      newMonth: ['A new month begins: {0}! Everyone gets {1} points.', '新的一个月开始了：{0}！每人获得 {1} 点券。'],
      mineFizzle: ['The Guardian Owl defuses a landmine at {1} for {0}.', '守护猫头鹰帮 {0} 拆除了{1}的地雷。'],
      upgradeFree: ['{0} builds {1} on {2} for free, thanks to the Builder Fairy.', '在建筑仙子的帮助下，{0} 免费在{2}建成{1}。'],
      snailRoll: ['The Sleepy Snail lets {0} roll only one die: {1}.', '瞌睡蜗牛缠着 {0}，只能掷一颗骰子：{1} 点。'],
      mothBites: ['The Money Moth nibbles {1} from {0}.', '吃钱飞蛾从 {0} 那里吃掉了 {1}。'],
      owlBlocks: ['The Guardian Owl protects {0}. The card has no effect!', '守护猫头鹰保护了 {0}，道具卡无效！'],
      chimeAway: ['The chime rings and {1} leaves {0}.', '风铃一响，{1}离开了 {0}。'],
      swapped: ['{0} and {1} swap spirits.', '{0} 和 {1} 交换了精灵。'],
      lastHospital: ['{0} rests in hospital and will be back next turn.', '{0} 在医院休养，下回合出院。'],
      sold: ['{0} sells {1} to the bank for {2}.', '{0} 把{1}卖给银行，得到 {2}。'],
      bankrupt: ['{0} is bankrupt and leaves the game!', '{0} 破产出局！'],
      winner: ['{0} wins the game!', '{0} 赢得了游戏！'],
      roundsOver: ['The last round is over. The richest player wins.', '最后一回合结束，最富有的玩家获胜。'],
      used: ['{0} plays {1}.', '{0} 使用了{1}。'],
      usedOn: ['{0} plays {1} on {2}.', '{0} 对 {2} 使用了{1}。'],
      usedAt: ['{0} plays {1} on {2}.', '{0} 在{2}使用了{1}。'],
      remoteSet: ['{0} sets the remote dice to {1}.', '{0} 把遥控骰子设为 {1} 点。'],
      stole: ['{0} snatches {1} from {2}.', '{0} 从 {2} 那里拿走了{1}。'],
      audited: ['{0} pays {1} in back taxes.', '{0} 被查税，补缴 {1}。'],
      shared: ['Everyone now has {0}.', '现在每个人都有 {0}。'],
      demolished: ['{0} loses a level.', '{0}降了一级。'],
      turtled: ['{0} will move only 1 step for {1} turns.', '{0} 接下来 {1} 回合每次只走 1 步。'],
      shopBuy: ['{0} buys {1} for {2} points.', '{0} 花 {2} 点券买了{1}。'],
      chance: ['{0} — Chance: {1}', '{0}——机会：{1}'],
      news: ['📰 {0}', '📰 {0}'],
    },
  };

  const fill = (text, args) => String(text).replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m));
  const pickLang = (pair) => (Array.isArray(pair) ? pair[lang === 'zh' ? 1 : 0] : pair);

  function tr(key, ...args) {
    const v = key.split('.').reduce((o, k) => (o ? o[k] : undefined), TEXT);
    return v === undefined ? key : fill(pickLang(v), args);
  }

  const I18n = {
    LANGS,
    get lang() { return lang; },
    setLang(code) {
      if (!LANGS[code]) return;
      lang = code;
      try { localStorage.setItem(KEY, code); } catch (e) { /* storage unavailable */ }
      document.documentElement.lang = code === 'zh' ? 'zh-Hans' : 'en';
    },
    tr,
    t: (pair) => (pair && typeof pair === 'object' && 'en' in pair ? pair[lang] || pair.en : pair),
    error: (msg) => (TEXT.errors[msg] ? pickLang(TEXT.errors[msg]) : msg),
    list: (key) => pickLang(TEXT[key]),
  };
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';

  (root.FR = root.FR || {}).I18n = I18n;
})(this);
