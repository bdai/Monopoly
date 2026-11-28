/*
 * Interface languages. English is written inline in the code and is the key;
 * other languages map those English strings to their own text.
 *
 *   tr('Buy for {0}', money(price))   → "Buy for $60" / "以 $60 购买"
 *   trLog(rawLogLine)                 → engine log line in the current language
 *   localizeTheme(theme)              → theme with names/cards/info in the current language
 *
 * The engine always logs in English (sounds and saves rely on that); lines
 * are translated only when displayed.
 */
(function (root) {
  'use strict';

  const KEY = 'ee-lang';
  const LANGS = { en: 'English', zh: '中文' };
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) || (/^zh/i.test(navigator.language || '') ? 'zh' : 'en'); } catch (e) { /* storage unavailable */ }
  if (!LANGS[lang]) lang = 'en';

  /* ---------- Simplified Chinese ---------- */

  const ZH_UI = {
    // setup
    'The classic property-trading board game — buy, build, trade and bankrupt your rivals. Pick a board style and players.':
      '经典地产交易棋盘游戏——购买、建造、交易，让对手破产。选择棋盘风格和玩家。',
    'You have a game in progress ({0}, turn {1}).': '你有一局未完成的游戏（{0}，第 {1} 回合）。',
    'Resume game': '继续游戏',
    'Board style': '棋盘风格',
    'More styles soon': '更多风格即将推出',
    'Cities, planets, foods… each style is one file in js/themes/.': '城市、行星、美食……每种风格都是 js/themes/ 中的一个文件。',
    'Players': '玩家',
    '{0} of 8': '{0} / 8',
    'Human': '真人',
    'Bot': '电脑',
    'Remove player': '移除玩家',
    'Token': '棋子',
    'Player name': '玩家名称',
    '+ Add player': '+ 添加玩家',
    'Start game': '开始游戏',
    'Player {0}': '玩家 {0}',
    'Language': '语言',

    // center panel
    '{0} wins!': '{0} 获胜！',
    'Final worth {0} after {1} turns.': '经过 {1} 回合，最终资产 {0}。',
    'Play again': '再来一局',
    'turn {0}': '第 {0} 回合',
    '🎲 Rolling…': '🎲 掷骰中…',
    '{0} is moving…': '{0} 正在移动…',
    '🤝 Trade': '🤝 交易',
    '🏗️ Build / mortgage': '🏗️ 建造 / 抵押',
    '{0} is in {1} — attempt {2} of {3}.': '{0} 在{1}——第 {2}/{3} 次尝试。',
    '🎲 Roll for doubles': '🎲 掷双数出狱',
    'Pay {0}': '支付 {0}',
    '🎫 Use card': '🎫 使用卡片',
    'Doubles — roll again': '双数——再掷一次',
    'Roll dice': '掷骰子',
    '{0} is for sale.': '{0} 正在出售。',
    'Buy for {0}': '以 {0} 购买',
    'Auction it': '拍卖',
    'Not enough cash. Mortgage or sell buildings to raise it, or send it to auction.': '现金不足。可以抵押或出售建筑筹钱，或将其拍卖。',
    '🏗️ Raise cash': '🏗️ 筹集现金',
    'End turn ➜': '结束回合 ➜',
    'Auction': '拍卖',
    'Highest bid {0} by {1}': '最高出价 {0}（{1}）',
    'No bids yet': '暂无出价',
    'Still bidding: {0}': '仍在竞拍：{0}',
    '{0}, your bid (cash {1}):': '{0}，请出价（现金 {1}）：',
    'Bid': '出价',
    'Drop out': '退出',
    'Trade offer': '交易提议',
    '{0} gives': '{0} 给出',
    '{0}, do you accept?': '{0}，你接受吗？',
    'Accept': '接受',
    'Reject': '拒绝',
    'the bank': '银行',
    'Payment due': '需要付款',
    '{0} owes {1} {2} but has {3}.': '{0} 欠 {1} {2}，但只有 {3}。',
    'Sell buildings or mortgage property to raise {0}. The debt is paid automatically once you have enough.':
      '出售建筑或抵押地产以筹集 {0}。钱够时会自动还债。',
    'Even selling everything only raises {0}. You are bankrupt.': '即使卖掉一切也只能筹到 {0}。你破产了。',
    'Declare bankruptcy': '宣布破产',
    '🤖 {0} is thinking…': '🤖 {0} 正在思考…',
    '(mortgaged)': '（已抵押）',
    'Get-out-of-jail card': '出狱卡',
    'nothing': '无',
    'details': '详情',
    '{0} accepted the trade.': '{0} 接受了交易。',
    '{0} rejected the trade.': '{0} 拒绝了交易。',

    // side panel
    '🚧 detained': '🚧 被扣留',
    'worth {0}': '资产 {0}',
    'See everything {0} owns': '查看 {0} 的全部资产',
    'BOT': '电脑',
    'Bankrupt': '已破产',
    'Turn sound on': '打开声音',
    'Mute sound': '静音',
    'Rules': '规则',
    'Menu': '菜单',
    'Houses / hotels left in the bank': '银行剩余的房屋 / 酒店',
    'Bank: {0}': '银行：{0}',
    'Bots': '电脑速度',
    'slow': '慢',
    'normal': '中',
    'fast': '快',

    // deed and info cards
    'About': '简介',
    '💡 Did you know?': '💡 你知道吗？',
    'Rent': '租金',
    'Rent with the full set': '拥有整组时租金',
    'With {0} {1}': '{0} 栋{1}',
    'With a {0}': '一座{0}',
    '{0}s cost {1} each; a {2} costs {1} plus 4 {3}s. Set: {4}.': '每栋{0} {1}；一座{2}需要 {1} 加 4 栋{3}。同组：{4}。',
    'Rent if {0} {1} owned': '拥有 {0} 个{1}时租金',
    'If one {0} is owned': '拥有一条{0}时',
    'If both {0}s are owned': '拥有两条{0}时',
    '4 × dice roll': '4 × 骰子点数',
    '10 × dice roll': '10 × 骰子点数',
    'Collect {0} salary every time you pass or land here.': '每次经过或停在这里，领取 {0} 薪水。',
    'Draw a {0} card.': '抽一张{0}卡。',
    'Pay {0} to the bank.': '向银行支付 {0}。',
    'Players sent here are detained. Leave by rolling doubles, paying {0}, or using a get-out card. Landing here normally is just visiting.':
      '被送到这里的玩家会被扣留。掷出双数、支付 {0} 或使用出狱卡即可离开。正常停在这里只是探访。',
    'A free resting space. Nothing happens.': '免费休息区，什么也不会发生。',
    'Go directly to {0}. Do not collect salary.': '直接前往{0}，不领取薪水。',
    'Here now: {0}': '当前在此：{0}',
    '(detained)': '（被扣留）',
    'Unowned': '无人拥有',
    'Owned by {0}': '属于 {0}',
    '1 {0}': '1 座{0}',
    '{0} {1}': '{0} 栋{1}',
    'Mortgaged': '已抵押',
    'current rent {0}': '当前租金 {0}',
    'Price {0} · Mortgage {1}': '价格 {0} · 抵押 {1}',
    'Close': '关闭',
    'Build {0} ({1})': '建造{0}（{1}）',
    'Sell {0} (+{1})': '出售{0}（+{1}）',
    'Unmortgage ({0})': '赎回（{0}）',
    'Mortgage (+{0})': '抵押（+{0}）',
    '{0} × roll': '{0} × 点数',

    // player assets
    '{0}s': '{0}',
    'Full set': '整组',
    'rent {0}': '租金 {0}',
    'Their turn': '轮到他们',
    'Detained in {0}': '被扣留在{0}',
    'On {0}': '位于{0}',
    '🎫 {0} get-out card': '🎫 {0}出狱卡',
    'Cash': '现金',
    'Property': '地产',
    'Buildings ({0} {1}, {2} {3})': '建筑（{0} 栋{1}，{2} 座{3}）',
    'Net worth': '净资产',
    'No properties yet.': '还没有地产。',

    // manage
    ' mortgaged': ' 已抵押',
    'You owe {0}. You have {1}.': '你欠 {0}，现有 {1}。',
    '{0} — your properties': '{0}——你的地产',
    "You don't own any property yet.": '你还没有任何地产。',
    'Build evenly: each property in a set must get a {0} before any gets a second. Mortgaging needs every building in the set sold first. Paying off a mortgage costs the loan plus 10%.':
      '均衡建造：同组每块地都要先有一栋{0}，才能建第二栋。抵押前需卖掉该组所有建筑。赎回抵押需支付贷款加 10%。',
    'Done': '完成',

    // trade
    'Sell the buildings in this set first': '请先出售这一组的建筑',
    'No property.': '没有地产。',
    'of {0}': '共 {0}',
    '🤝 Propose a trade': '🤝 提出交易',
    'Trade with': '交易对象',
    ' (bot)': '（电脑）',
    "Properties in a set with buildings can't be traded. Whoever receives a mortgaged property pays 10% interest straight away.":
      '有建筑的组内地产不能交易。收到已抵押地产的一方需立即支付 10% 利息。',
    'Cancel': '取消',
    'Propose trade': '提出交易',

    // menu / confirm
    'The game saves automatically in this browser after every move.': '每一步之后，游戏都会自动保存在这个浏览器中。',
    'Quit to new game': '退出并开始新游戏',
    'Declare bankruptcy? You will be out of the game.': '确定宣布破产吗？你将退出游戏。',
    'Quit this game and start a new one?': '退出本局并开始新游戏吗？',

    // keyboard shortcuts
    '⌨️ Keyboard shortcuts': '⌨️ 键盘快捷键',
    'Space': '空格',
    'Roll the dice': '掷骰子',
    'Buy the property': '购买地产',
    'Send it to auction': '进行拍卖',
    'End your turn': '结束回合',
    'Pay to leave jail': '付钱出狱',
    'Use a get-out-of-jail card': '使用出狱卡',
    'Auction: raise the bid by 1': '拍卖：加价 1',
    'Auction: raise the bid by 10': '拍卖：加价 10',
    'Auction: raise the bid by 50': '拍卖：加价 50',
    'Auction: raise the bid by 100': '拍卖：加价 100',
    'Auction: drop out': '拍卖：退出',
    'Accept a trade offer': '接受交易',
    'Reject a trade offer': '拒绝交易',
    'Propose a trade': '提出交易',
    'Build, sell or mortgage': '建造、出售或抵押',
    'Sound on / off': '打开 / 关闭声音',
    'Switch language': '切换语言',
    'Show these shortcuts': '显示快捷键列表',
    'Bigger / smaller text': '放大 / 缩小文字',
    'Text size': '文字大小',
    'Normal': '标准',
    'Large': '大',
    'Extra large': '特大',
    'Close a window': '关闭窗口',
    "Keys only work for a human player's own actions, when the matching button is on screen.": '快捷键只对真人玩家自己的操作有效，且对应按钮需显示在屏幕上。',

    // rules
    'How to play': '玩法说明',
    'Got it': '知道了',
  };

  const ZH_RULES = (m) => `
    <p>每位玩家起始资金 ${m(1500)}。掷两颗骰子前进。最后一位没有破产的玩家获胜。</p>
    <ul>
      <li><b>购买。</b>停在无人拥有的地产上，可以按价格买下。如果不买，它会进入拍卖，所有人（包括你）都可以出价。</li>
      <li><b>租金。</b>停在别人的地产上要付租金。拥有整组颜色地产时，没有建筑的地块租金翻倍。交通站拥有 1–4 个时收 ${m(25)}/${m(50)}/${m(100)}/${m(200)}；公用设施收骰子点数的 4 倍（两个都拥有时 10 倍）。已抵押的地产不收租金。</li>
      <li><b>建造。</b>拥有整组且组内没有抵押时，可以均衡建造房屋，每块最多 4 栋，然后升级为酒店。银行只有 32 栋房屋和 12 座酒店。建筑按半价均衡卖回。</li>
      <li><b>抵押。</b>可以按半价抵押地产（该组不能有建筑）。赎回时支付该金额加 10%。</li>
      <li><b>双数。</b>掷出双数可以再掷一次。连续三次双数会被送进监狱。</li>
      <li><b>监狱。</b>掷骰前支付 ${m(50)} 或使用出狱卡，或者尝试掷出双数。三次失败后必须支付 ${m(50)} 并移动。在监狱中仍可收租。</li>
      <li><b>起点 / 薪水。</b>每次经过或停在起点，领取 ${m(200)}。</li>
      <li><b>卡片。</b>两副各 16 张的卡片：移动、付款、收款、维修，或可保留到使用的出狱卡。</li>
      <li><b>交易。</b>在你的回合，可以和任何人交易地产、现金和出狱卡。有建筑的组不能交易。</li>
      <li><b>债务与破产。</b>付不起钱时，先出售建筑、抵押地产。如果仍然不够就破产：欠玩家的，对方获得你的全部资产；欠银行的，你的地产会被拍卖。</li>
    </ul>`;

  // Engine log lines. {P} player, {S} space, {M} money, {N} number, {D} deck, {C} card, {X} rest.
  const ZH_LOG = [
    ['{P} goes first.', '{1} 先手。'],
    ['Rolled {N} + {N} for the utility fee.', '为使用费掷出 {1} + {2}。'],
    ['{P} is short and must raise {M} more.', '{1} 现金不足，还需筹集 {2}。'],
    ['{P} passes {S} and collects {M}.', '{1} 经过{2}，领取 {3}。'],
    ['{P} goes to {S}.', '{1} 被送往{2}。'],
    ['{P} lands on {S}.', '{1} 停在{2}。'],
    ['{S} is mortgaged, so no rent is due.', '{1}已抵押，无需支付租金。'],
    ['{P} pays {P} {M} rent.', '{1} 向 {2} 支付租金 {3}。'],
    ['{P} pays {M} to the bank.', '{1} 向银行支付 {2}。'],
    ['{P} draws {D}: “{C}”', '{1} 抽到{2}卡：“{3}”'],
    ['{P} has {N} house(s) and {N} hotel(s): pays {M}.', '{1} 有 {2} 栋房屋和 {3} 座酒店：支付 {4}。'],
    ['{P} rolls {N} + {N} — doubles!', '{1} 掷出 {2} + {3}——双数！'],
    ['{P} rolls {N} + {N}', '{1} 掷出 {2} + {3}'],
    ['{P} rolled doubles and leaves {S}.', '{1} 掷出双数，离开{2}。'],
    ['Third try without doubles: {P} must pay {M} and move.', '第三次仍未掷出双数：{1} 必须支付 {2} 并移动。'],
    ['{P} stays in {S} (attempt {N} of {N}).', '{1} 留在{2}（第 {3}/{4} 次尝试）。'],
    ['Three doubles in a row! {P} is caught speeding.', '连续三次双数！{1} 因超速被抓。'],
    ['{S} goes up for auction.', '{1}进入拍卖。'],
    ['{P} wins {S} at auction for {M}.', '{1} 以 {3} 拍得{2}。'],
    ['No bids. {S} stays with the bank.', '无人出价，{1}仍归银行。'],
    ['{P} is bankrupt to the bank!', '{1} 欠银行债务，破产了！'],
    ['{P} is bankrupt to {P}!', '{1} 欠 {2} 债务，破产了！'],
    ['{P} pays {M} interest on mortgaged {S}.', '{1} 为已抵押的{3}支付利息 {2}。'],
    ['{P} wins the game!', '{1} 赢得了游戏！'],
    ["— {P}'s turn —", '—— 轮到 {1} ——'],
    ['{P} settles a debt of {M} with {P}.', '{1} 向 {3} 还清债务 {2}。'],
    ['{P} settles a debt of {M}.', '{1} 还清债务 {2}。'],
    ['{P} pays {M} to leave {S}.', '{1} 支付 {2} 离开{3}。'],
    ['{P} uses a card to leave {S}.', '{1} 使用出狱卡离开{2}。'],
    ['{P} buys {S} for {M}.', '{1} 以 {3} 买下{2}。'],
    ['{P} declines to buy {S}.', '{1} 放弃购买{2}。'],
    ['{P} bids {M}.', '{1} 出价 {2}。'],
    ['{P} drops out of the auction.', '{1} 退出拍卖。'],
    ['{P} builds a hotel on {S}.', '{1} 在{2}建造了一座酒店。'],
    ['{P} builds a house on {S}.', '{1} 在{2}建造了一栋房屋。'],
    ['{P} sells a building on {S} for {M}.', '{1} 以 {3} 卖出{2}上的一栋建筑。'],
    ['{P} mortgages {S} for {M}.', '{1} 抵押{2}，获得 {3}。'],
    ['{P} pays off the mortgage on {S} for {M}.', '{1} 支付 {3} 赎回{2}。'],
    ['{P} proposes a trade to {P}.', '{1} 向 {2} 提出交易。'],
    ['{P} rejects the trade.', '{1} 拒绝了交易。'],
    ['The trade is no longer valid: {X}', '交易已失效：{1}'],
    ['{P} accepts the trade with {P}.', '{1} 接受了与 {2} 的交易。'],
  ];

  // Engine error messages (shown as toasts).
  const ZH_ERRORS = {
    'Only properties can have buildings.': '只有地产可以建造建筑。',
    'You do not own this.': '这不是你的地产。',
    'You must own the whole set to build.': '必须拥有整组才能建造。',
    'Pay off the mortgages in this set first.': '请先赎回这一组的抵押。',
    'Already has a hotel.': '已经有酒店了。',
    'Build evenly across the set.': '同组需要均衡建造。',
    'The bank has no hotels left.': '银行没有剩余的酒店了。',
    'The bank has no houses left.': '银行没有剩余的房屋了。',
    'Not enough cash.': '现金不足。',
    'No buildings here.': '这里没有建筑。',
    'No buildings to sell.': '没有可出售的建筑。',
    'Sell evenly across the set.': '同组需要均衡出售。',
    'Cannot be mortgaged.': '不能抵押。',
    'Already mortgaged.': '已经抵押了。',
    'Sell all buildings in this set first.': '请先卖掉这一组的所有建筑。',
    'Not a property.': '这不是地产。',
    'Not mortgaged.': '没有抵押。',
    'Choose another active player.': '请选择另一位仍在游戏中的玩家。',
    'Cash must be a whole, positive number.': '现金必须是正整数。',
    'Duplicate property in trade.': '交易中有重复的地产。',
    "A chosen property cannot be traded (sell its set's buildings first).": '所选地产不能交易（请先卖掉该组的建筑）。',
    'Invalid get-out-of-jail card.': '无效的出狱卡。',
    'The trade is empty.': '交易内容为空。',
    'The game is over.': '游戏已经结束。',
    'It is not your move.': '还没轮到你。',
    'You cannot roll now.': '现在不能掷骰子。',
    'You are not in jail.': '你不在监狱里。',
    'You have no get-out-of-jail card.': '你没有出狱卡。',
    'Nothing to buy.': '没有可购买的东西。',
    'Not enough cash — mortgage or sell to raise it, or auction it.': '现金不足——抵押或出售来筹钱，或者拍卖。',
    'Nothing to decline.': '没有可放弃的东西。',
    'No auction running.': '当前没有拍卖。',
    'Bid must be higher than the current bid.': '出价必须高于当前出价。',
    'You cannot bid more than your cash.': '出价不能超过你的现金。',
    'You cannot build right now.': '现在不能建造。',
    'You cannot sell right now.': '现在不能出售。',
    'You cannot mortgage right now.': '现在不能抵押。',
    'You cannot unmortgage right now.': '现在不能赎回。',
    'You can only trade before or after rolling.': '只能在掷骰前后交易。',
    'No trade to answer.': '没有需要回应的交易。',
    'You have no debt.': '你没有债务。',
    'Not enough cash yet.': '现金还不够。',
    'You can still raise enough by selling buildings and mortgaging.': '你仍可以通过出售建筑和抵押筹够钱。',
    'Roll the dice first.': '请先掷骰子。',
    'Finish the current step first.': '请先完成当前步骤。',
  };

  const DICTS = { zh: { ui: ZH_UI, rules: ZH_RULES, log: ZH_LOG, errors: ZH_ERRORS } };

  /* ---------- helpers ---------- */

  const fill = (text, args) => String(text).replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m));

  function tr(en, ...args) {
    const d = DICTS[lang];
    const text = d && d.ui[en] !== undefined ? d.ui[en] : en;
    return fill(text, args);
  }

  const TOKENS = {
    P: '(\\{p:\\d+\\})', S: '(\\{s:\\d+\\})', M: '(\\{\\$:-?\\d+\\})', N: '(\\d+)',
    D: '(\\{deck:\\w+\\})', C: '(\\{card:\\w+\\})', X: '(.+)',
  };
  const compiled = {};
  function logRules(code) {
    if (!compiled[code]) {
      compiled[code] = DICTS[code].log.map(([en, out]) => {
        const src = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{([PSMNDCX])\\\}/g, (_, k) => TOKENS[k]);
        return [new RegExp(`^${src}$`), out];
      });
    }
    return compiled[code];
  }

  function trError(text) {
    const d = DICTS[lang];
    return (d && d.errors[text]) || text;
  }

  function trLog(text) {
    const d = DICTS[lang];
    if (!d) return text;
    for (const [re, out] of logRules(lang)) {
      const m = re.exec(text);
      if (m) return fill(out, m.map((g, i) => (i && /^The trade/.test(text) ? trError(g) : g)));
    }
    return text;
  }

  /** A copy of `theme` with its `i18n[lang]` overrides merged in. */
  function localizeTheme(theme) {
    if (!theme) return theme;
    const o = theme.i18n && theme.i18n[lang];
    if (!o) return theme;
    const t = { ...theme };
    for (const k of ['name', 'description', 'currency']) if (o[k] !== undefined) t[k] = o[k];
    t.words = { ...theme.words, ...(o.words || {}) };
    t.groups = Object.fromEntries(Object.entries(theme.groups).map(([g, v]) => [g, { ...v, ...((o.groups || {})[g] || {}) }]));
    t.decks = Object.fromEntries(Object.entries(theme.decks).map(([d, v]) => [d, { ...v, ...((o.decks || {})[d] || {}) }]));
    t.spaces = theme.spaces.map((sp, i) => ({ ...sp, ...((o.spaces || [])[i] || {}) }));
    t.cards = { ...(theme.cards || {}), ...(o.cards || {}) };
    t.about = { ...(theme.about || {}), ...(o.about || {}) };
    return t;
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
    trLog,
    trError,
    rulesHTML(m) { const d = DICTS[lang]; return d && d.rules ? d.rules(m) : null; },
    localizeTheme,
  };
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';

  (root.EE = root.EE || {}).I18n = I18n;
})(this);
