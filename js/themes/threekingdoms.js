/*
 * Theme: Three Kingdoms — places and episodes from the classic novel
 * Romance of the Three Kingdoms (三国演义, 14th century).
 *
 * Like every theme, this only changes how the board looks. Prices, rents and
 * rules come from js/board.js. Chinese text is in threekingdoms.zh.js.
 */
(function (root) {
  'use strict';

  const R = (today, kingdom, famous) => [['Today', today], ['Kingdom', kingdom], ['Famous for', famous]];

  const theme = {
    id: 'threekingdoms',
    name: 'Three Kingdoms',
    description: 'Win the cities of Wei, Shu and Wu, raise barracks and citadels, and hold the great mountain gates.',
    emblem: '🐉',
    currency: '¥',
    houseIcon: '⛺',
    hotelIcon: '🏯',
    words: { house: 'barracks', hotel: 'citadel', railroad: 'gate', utility: 'mine' },

    style: {
      table: '#3a1712',
      board: '#e9dcbc',
      cell: '#f8f0dc',
      center: 'radial-gradient(circle at 50% 45%, #f6ecd2 0%, #e3d2a8 75%)',
      ink: '#2a1a12',
      accent: '#a3281e',
    },

    decks: {
      chance: { name: 'Silk Pouch', icon: '👝', color: '#a3281e' },
      chest: { name: 'Imperial Edict', icon: '📜', color: '#b8860b' },
    },

    groups: {
      g1: { name: 'Nanzhong', color: '#8b5a2b' },
      g2: { name: 'Xiliang', color: '#7fb3c8' },
      g3: { name: 'Jingxiang', color: '#c2577f' },
      g4: { name: 'Jiangdong', color: '#d9822b' },
      g5: { name: 'Ba-Shu', color: '#b8322a' },
      g6: { name: 'Hebei', color: '#d8b330' },
      g7: { name: 'Central Plains', color: '#3f8a4d' },
      g8: { name: 'The Two Capitals', color: '#3b4c9b' },
    },

    // One entry per board position, 0–39.
    spaces: [
      { name: 'Peach Garden', icon: '🍑', note: 'Collect {$:200} each time you pass' },
      { name: 'Jianning', icon: '🐘' },
      { name: 'Imperial Edict', icon: '📜' },
      { name: 'Yongchang', icon: '🌴' },
      { name: 'Army Rations', icon: '🍚' },
      { name: 'Hulao Gate', icon: '🏰' },
      { name: 'Wuwei', icon: '🐎' },
      { name: 'Silk Pouch', icon: '👝' },
      { name: 'Tianshui', icon: '🏔️' },
      { name: 'Jieting', icon: '⛺' },
      { name: 'Dungeon', icon: '⛓️', note: 'Just visiting' },
      { name: 'Xinye', icon: '🌾' },
      { name: 'Salt Mine', icon: '🧂' },
      { name: 'Jiangling', icon: '⛵' },
      { name: 'Xiangyang', icon: '🏯' },
      { name: 'Tong Gate', icon: '🏰' },
      { name: 'Kuaiji', icon: '🌊' },
      { name: 'Imperial Edict', icon: '📜' },
      { name: 'Chaisang', icon: '🚣' },
      { name: 'Jianye', icon: '🐅' },
      { name: 'Longzhong Cottage', icon: '🛖', note: 'Rest a while' },
      { name: 'Hanzhong', icon: '🌄' },
      { name: 'Silk Pouch', icon: '👝' },
      { name: 'Mianzhu', icon: '🎋' },
      { name: 'Chengdu', icon: '🏮' },
      { name: 'Jianmen Gate', icon: '🏰' },
      { name: 'Beiping', icon: '❄️' },
      { name: 'Guandu', icon: '🔥' },
      { name: 'Iron Mine', icon: '⚒️' },
      { name: 'Ye', icon: '🕊️' },
      { name: 'Ambushed!', icon: '🏹', note: 'Go to the Dungeon' },
      { name: 'Xuzhou', icon: '🛡️' },
      { name: 'Wancheng', icon: '⚔️' },
      { name: 'Imperial Edict', icon: '📜' },
      { name: 'Xuchang', icon: '👑' },
      { name: 'Yangping Gate', icon: '🏰' },
      { name: 'Silk Pouch', icon: '👝' },
      { name: "Chang'an", icon: '🏛️' },
      { name: 'Tribute', icon: '🎁' },
      { name: 'Luoyang', icon: '🌺' },
    ],

    tokens: ['🐎', '⚔️', '🏹', '🛡️', '🐉', '🐅', '🏮', '📯'],

    cards: {
      c_go: 'Recalled to the Peach Garden. Advance to {s:0} and collect {$:200}.',
      c_24: 'Liu Bei invites you into Shu. Advance to {s:24}. If you pass {s:0}, collect {$:200}.',
      c_11: 'Ride to defend {s:11}. If you pass {s:0}, collect {$:200}.',
      c_util: 'Escort the supply train! Advance to the nearest mine. If unowned, you may buy it. If owned, roll the dice and pay the owner 10 times the roll.',
      c_rail1: 'Forced march! Advance to the nearest gate. If unowned, you may buy it. If owned, pay the owner twice the toll.',
      c_rail2: 'Outflank the enemy! Advance to the nearest gate. If unowned, you may buy it. If owned, pay the owner twice the toll.',
      c_div: 'Your granaries overflow. Collect {$:50}.',
      c_free: 'Pardoned by the Emperor. Get out of {s:10} free. Keep this card until needed or traded.',
      c_back3: 'Lost in the Stone Sentinel Maze. Go back 3 spaces.',
      c_jail: 'Caught in an ambush! Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.',
      c_repairs: 'Repair your defences: pay {$:25} per barracks and {$:100} per citadel.',
      c_fine: 'Drunk on duty, like Zhang Fei. Pay a fine of {$:15}.',
      c_5: 'Join the coalition against Dong Zhuo at {s:5}. If you pass {s:0}, collect {$:200}.',
      c_39: 'Summoned to court at {s:39}. Advance there.',
      c_chair: 'You host a banquet for the warlords. Pay each player {$:50}.',
      c_loan: 'Borrowing arrows with straw boats pays off. Collect {$:150}.',
      e_go: 'Promoted by imperial decree. Advance to {s:0} and collect {$:200}.',
      e_error: "The court treasurer's error is in your favour. Collect {$:200}.",
      e_doctor: 'Hua Tuo treats your wounds. Pay {$:50}.',
      e_stock: 'You sell a fine warhorse. Collect {$:50}.',
      e_free: 'A general amnesty. Get out of {s:10} free. Keep this card until needed or traded.',
      e_jail: 'Accused of treason! Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.',
      e_holiday: 'A bumper harvest. Collect {$:100}.',
      e_refund: 'Your province is granted tax relief. Collect {$:20}.',
      e_bday: 'A victory feast in your honour! Every player sends you {$:10}.',
      e_life: 'Your general returns with the spoils of war. Collect {$:100}.',
      e_hospital: 'Plague strikes the camp. Pay {$:100}.',
      e_school: 'You hire a strategist. Pay {$:50}.',
      e_consult: 'You advise a warlord on strategy. Receive {$:25}.',
      e_street: 'Rebuild the city walls: pay {$:40} per barracks and {$:115} per citadel.',
      e_contest: 'Second place in an archery contest. Collect {$:10}.',
      e_inherit: 'An old ally leaves you {$:100}.',
    },

    // Info cards: where each place is today and its moment in the novel.
    about: {
      0: { rows: [['Today', 'Zhuozhou, Hebei'], ['Famous for', 'The oath of brotherhood']], fact: 'Liu Bei, Guan Yu and Zhang Fei swore to be brothers in a peach garden, the scene that opens the novel.' },
      1: { rows: R('Qujing, Yunnan', 'Shu', 'The southern campaign'), fact: 'In the far south, Zhuge Liang captured the chieftain Meng Huo seven times and freed him each time, until Meng Huo pledged loyalty for good.' },
      3: { rows: R('Baoshan, Yunnan', 'Shu', 'Staying loyal'), fact: 'While the south rebelled, the official Lü Kai kept Yongchang loyal and gave Zhuge Liang a map for the southern campaign.' },
      6: { rows: R('Wuwei, Gansu', 'Wei', 'Jia Xu, the strategist'), fact: 'Home of Jia Xu, a cunning adviser who served Dong Zhuo, Zhang Xiu and finally Cao Cao.' },
      8: { rows: R('Tianshui, Gansu', 'Wei, then Shu', 'Winning over Jiang Wei'), fact: 'Here Zhuge Liang won over the young general Jiang Wei, who became his chosen successor.' },
      9: { rows: R("Qin'an County, Gansu", 'Wei', "Ma Su's defeat"), fact: 'Ma Su ignored orders and camped on a hilltop. Losing Jieting forced Zhuge Liang to retreat, and he executed Ma Su in tears.' },
      11: { rows: R('Xinye, Henan', 'Liu Bei', 'Burning Xinye'), fact: "Zhuge Liang's first victory: he let Cao Ren's army into empty Xinye and set it on fire." },
      13: { rows: R('Jingzhou, Hubei', 'Contested', 'Crossing in white robes'), fact: "Lü Meng's soldiers disguised themselves as merchants in white robes and took Jingzhou from Guan Yu." },
      14: { rows: R('Xiangyang, Hubei', 'Contested', "Liu Bei's leap"), fact: 'Fleeing a trap at a banquet, Liu Bei made his horse Dilu leap across the Tan Stream.' },
      16: { rows: R('Shaoxing, Zhejiang', 'Wu', "Sun Ce's conquests"), fact: 'Sun Ce took Kuaiji while carving out the lands that became the Kingdom of Wu.' },
      18: { rows: R('Jiujiang, Jiangxi', 'Wu', 'Forging the alliance'), fact: 'Zhuge Liang came here to out-argue the Wu scholars and persuade Sun Quan to fight Cao Cao.' },
      19: { rows: R('Nanjing, Jiangsu', 'Wu (capital)', "Sun Quan's capital"), fact: 'Sun Quan made Jianye his capital. Today it is the city of Nanjing.' },
      21: { rows: R('Hanzhong, Shaanxi', 'Shu', 'King of Hanzhong'), fact: 'After Huang Zhong killed Xiahou Yuan at Mount Dingjun, Liu Bei declared himself King of Hanzhong.' },
      23: { rows: R('Mianzhu, Sichuan', 'Shu', 'The last stand'), fact: "Zhuge Liang's son Zhuge Zhan died defending Mianzhu against Deng Ai, just before Shu surrendered." },
      24: { rows: R('Chengdu, Sichuan', 'Shu (capital)', 'Capital of Shu Han'), fact: 'The Wuhou Shrine, honouring Zhuge Liang and Liu Bei, still stands in Chengdu today.' },
      26: { rows: R('Eastern Hebei', 'Gongsun Zan', 'The White Horse Volunteers'), fact: 'Base of Gongsun Zan and his white-horse cavalry. Zhao Yun first served here before joining Liu Bei.' },
      27: { rows: R('Zhongmu, Henan', 'Wei', 'Battle of Guandu'), fact: "Cao Cao beat Yuan Shao's far larger army by burning his grain stores at Wuchao." },
      29: { rows: R('Linzhang, Hebei', 'Wei', 'Bronze Sparrow Terrace'), fact: 'Cao Cao built the grand Bronze Sparrow Terrace here.' },
      31: { rows: R('Xuzhou, Jiangsu', 'Contested', 'Three offers'), fact: 'Governor Tao Qian offered Xuzhou to Liu Bei three times before Liu Bei finally accepted.' },
      32: { rows: R('Nanyang, Henan', 'Zhang Xiu', 'A night attack'), fact: "Zhang Xiu's surprise attack nearly killed Cao Cao. His bodyguard Dian Wei died holding the gate." },
      34: { rows: R('Xuchang, Henan', 'Wei', 'Holding the emperor'), fact: 'Cao Cao kept Emperor Xian here and issued orders in his name.' },
      37: { rows: R("Xi'an, Shaanxi", 'Han, later Wei', 'The chain stratagem'), fact: 'Wang Yun used Diaochan to turn Lü Bu against Dong Zhuo, who was killed here.' },
      39: { rows: R('Luoyang, Henan', 'Han, later Wei', 'The Han capital'), fact: 'Dong Zhuo burned Luoyang and dragged the court west to Chang\'an.' },
      5: { rows: [['Today', 'Xingyang, Henan']], fact: 'Liu Bei, Guan Yu and Zhang Fei fought Lü Bu together here, three against one.' },
      15: { rows: [['Today', 'Tongguan, Shaanxi']], fact: 'Chased by Ma Chao, Cao Cao cut off his beard and threw away his robe so he would not be recognised.' },
      25: { rows: [['Today', 'Jiange, Sichuan']], fact: "Jiang Wei held this gate against Zhong Hui's army, but Deng Ai slipped around it through the mountains." },
      35: { rows: [['Today', 'Ningqiang, Shaanxi']], fact: 'Stuck in a stalemate for Hanzhong, Cao Cao muttered "chicken ribs": not worth eating, a pity to throw away. He soon retreated.' },
      12: { rows: [['Product', 'Salt']], fact: 'Salt and iron were state monopolies in Han China and a key source of money for the court.' },
      28: { rows: [['Product', 'Iron']], fact: "Merchants gave the three brothers iron, from which Guan Yu's Green Dragon blade and Zhang Fei's serpent spear were forged." },
    },
  };

  (root.EE = root.EE || {}).themes = root.EE.themes || {};
  root.EE.themes[theme.id] = theme;
})(this);
