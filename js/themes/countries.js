/*
 * Theme: Countries of the World.
 *
 * A theme only describes how the board LOOKS — names, icons, colours and card
 * wording. Prices, rents and rules come from js/board.js and never change.
 * Copy this file to make a new theme, then add a <script> tag in index.html.
 */
(function (root) {
  'use strict';

  const theme = {
    id: 'countries',
    name: 'Countries of the World',
    description: 'Buy up nations, build embassies and grand hotels, and fly between the world\'s great airports.',
    emblem: '🌍',
    currency: '$',
    houseIcon: '🏠',
    hotelIcon: '🏨',
    words: { house: 'house', hotel: 'hotel', railroad: 'airport', utility: 'canal' },

    style: {
      table: '#12384a',
      board: '#d9ece6',
      cell: '#fbfaf3',
      center: 'radial-gradient(circle at 50% 45%, #eaf6f2 0%, #cfe6df 70%)',
      ink: '#14222b',
      accent: '#0d7a6b',
    },

    decks: {
      chance: { name: 'Passport', icon: '🛂', color: '#b4442f' },
      chest: { name: 'Embassy', icon: '✉️', color: '#2f5fa8' },
    },

    groups: {
      g1: { name: 'North Africa', color: '#9a6a3d' },
      g2: { name: 'Sub-Saharan Africa', color: '#7fc8e8' },
      g3: { name: 'South & Southeast Asia', color: '#d6559b' },
      g4: { name: 'Latin America', color: '#f0912f' },
      g5: { name: 'Mediterranean', color: '#d93a33' },
      g6: { name: 'Asia-Pacific', color: '#efcc2a' },
      g7: { name: 'Western Europe', color: '#2f9e57' },
      g8: { name: 'Economic Giants', color: '#2a4fb0' },
    },

    // One entry per board position, 0–39.
    spaces: [
      { name: 'Start', icon: '🧭', note: 'Collect {$:200} each time you pass' },
      { name: 'Egypt', icon: '🇪🇬' },
      { name: 'Embassy', icon: '✉️' },
      { name: 'Morocco', icon: '🇲🇦' },
      { name: 'Customs Duty', icon: '🛃' },
      { name: 'Dubai Airport', icon: '✈️' },
      { name: 'Kenya', icon: '🇰🇪' },
      { name: 'Passport', icon: '🛂' },
      { name: 'Nigeria', icon: '🇳🇬' },
      { name: 'South Africa', icon: '🇿🇦' },
      { name: 'Border Detention', icon: '🚧', note: 'Just visiting' },
      { name: 'Indonesia', icon: '🇮🇩' },
      { name: 'Suez Canal', icon: '🚢' },
      { name: 'Thailand', icon: '🇹🇭' },
      { name: 'India', icon: '🇮🇳' },
      { name: 'Changi Airport', icon: '✈️' },
      { name: 'Argentina', icon: '🇦🇷' },
      { name: 'Embassy', icon: '✉️' },
      { name: 'Mexico', icon: '🇲🇽' },
      { name: 'Brazil', icon: '🇧🇷' },
      { name: 'Duty-Free Lounge', icon: '🛋️', note: 'Take a breather' },
      { name: 'Greece', icon: '🇬🇷' },
      { name: 'Passport', icon: '🛂' },
      { name: 'Spain', icon: '🇪🇸' },
      { name: 'Italy', icon: '🇮🇹' },
      { name: 'Heathrow Airport', icon: '✈️' },
      { name: 'Australia', icon: '🇦🇺' },
      { name: 'South Korea', icon: '🇰🇷' },
      { name: 'Panama Canal', icon: '⚓' },
      { name: 'China', icon: '🇨🇳' },
      { name: 'Deported!', icon: '👮', note: 'Go to Border Detention' },
      { name: 'France', icon: '🇫🇷' },
      { name: 'Germany', icon: '🇩🇪' },
      { name: 'Embassy', icon: '✉️' },
      { name: 'United Kingdom', icon: '🇬🇧' },
      { name: 'JFK Airport', icon: '✈️' },
      { name: 'Passport', icon: '🛂' },
      { name: 'Japan', icon: '🇯🇵' },
      { name: 'Luxury Import Tax', icon: '💎' },
      { name: 'United States', icon: '🇺🇸' },
    ],

    // Optional: an info card shown beside the deed. Keyed by board position.
    // `rows` are [label, value] pairs (any labels you like); `fact` is a short note.
    about: {
      1: {
        rows: [['Capital', 'Cairo'], ['Population', '≈ 114 million'], ['Language', 'Arabic'], ['Currency', 'Egyptian pound'], ['Landmark', 'Pyramids of Giza']],
        fact: 'Almost everyone in Egypt lives along the Nile valley and delta, a small fraction of the country\'s land.',
      },
      3: {
        rows: [['Capital', 'Rabat'], ['Population', '≈ 37 million'], ['Languages', 'Arabic, Tamazight (Berber)'], ['Currency', 'Moroccan dirham'], ['Landmark', 'The medina of Fes']],
        fact: 'Al-Qarawiyyin in Fes, founded in 859, is often called the oldest university still operating.',
      },
      6: {
        rows: [['Capital', 'Nairobi'], ['Population', '≈ 56 million'], ['Languages', 'Swahili, English'], ['Currency', 'Kenyan shilling'], ['Landmark', 'Maasai Mara']],
        fact: 'Nairobi National Park has lions and giraffes roaming within sight of the city\'s skyscrapers.',
      },
      8: {
        rows: [['Capital', 'Abuja'], ['Population', '≈ 230 million'], ['Languages', 'English, Hausa, Yoruba, Igbo and 500+ more'], ['Currency', 'Naira'], ['Landmark', 'Zuma Rock']],
        fact: 'Africa\'s most populous country. Its film industry, Nollywood, releases more films than almost any other.',
      },
      9: {
        rows: [['Capitals', 'Pretoria, Cape Town, Bloemfontein'], ['Population', '≈ 63 million'], ['Languages', '12 official languages'], ['Currency', 'Rand'], ['Landmark', 'Table Mountain']],
        fact: 'It has three capitals: one each for the government, parliament and the courts.',
      },
      11: {
        rows: [['Capital', 'Jakarta'], ['Population', '≈ 280 million'], ['Language', 'Indonesian'], ['Currency', 'Rupiah'], ['Landmark', 'Borobudur temple']],
        fact: 'The world\'s largest island country, with more than 17,000 islands.',
      },
      13: {
        rows: [['Capital', 'Bangkok'], ['Population', '≈ 72 million'], ['Language', 'Thai'], ['Currency', 'Baht'], ['Landmark', 'The Grand Palace']],
        fact: 'The only country in Southeast Asia that was never colonised by a European power.',
      },
      14: {
        rows: [['Capital', 'New Delhi'], ['Population', '≈ 1.44 billion'], ['Languages', 'Hindi, English and 22 scheduled languages'], ['Currency', 'Indian rupee'], ['Landmark', 'Taj Mahal']],
        fact: 'The most populous country on Earth since 2023.',
      },
      16: {
        rows: [['Capital', 'Buenos Aires'], ['Population', '≈ 46 million'], ['Language', 'Spanish'], ['Currency', 'Argentine peso'], ['Landmark', 'Iguazú Falls']],
        fact: 'Aconcagua (6,961 m) is the highest mountain outside Asia.',
      },
      18: {
        rows: [['Capital', 'Mexico City'], ['Population', '≈ 130 million'], ['Languages', 'Spanish and 68 Indigenous languages'], ['Currency', 'Mexican peso'], ['Landmark', 'Chichén Itzá']],
        fact: 'Maize, chocolate and chillies were all first cultivated here.',
      },
      19: {
        rows: [['Capital', 'Brasília'], ['Population', '≈ 212 million'], ['Language', 'Portuguese'], ['Currency', 'Real'], ['Landmark', 'Christ the Redeemer']],
        fact: 'Home to about 60% of the Amazon rainforest.',
      },
      21: {
        rows: [['Capital', 'Athens'], ['Population', '≈ 10 million'], ['Language', 'Greek'], ['Currency', 'Euro'], ['Landmark', 'The Acropolis']],
        fact: 'Birthplace of the Olympic Games. Greece has thousands of islands, about 200 of them inhabited.',
      },
      23: {
        rows: [['Capital', 'Madrid'], ['Population', '≈ 48 million'], ['Languages', 'Spanish, plus Catalan, Galician and Basque'], ['Currency', 'Euro'], ['Landmark', 'Sagrada Família']],
        fact: 'One of the most visited countries in the world, welcoming more tourists than it has residents.',
      },
      24: {
        rows: [['Capital', 'Rome'], ['Population', '≈ 59 million'], ['Language', 'Italian'], ['Currency', 'Euro'], ['Landmark', 'The Colosseum']],
        fact: 'Two other countries, Vatican City and San Marino, sit entirely inside Italy.',
      },
      26: {
        rows: [['Capital', 'Canberra'], ['Population', '≈ 27 million'], ['Language', 'English'], ['Currency', 'Australian dollar'], ['Landmark', 'Sydney Opera House']],
        fact: 'The Great Barrier Reef is the largest coral reef system on Earth.',
      },
      27: {
        rows: [['Capital', 'Seoul'], ['Population', '≈ 52 million'], ['Language', 'Korean'], ['Currency', 'Won'], ['Landmark', 'Gyeongbokgung Palace']],
        fact: 'Its alphabet, Hangul, was created in 1443 under King Sejong to be easy for everyone to learn.',
      },
      29: {
        rows: [['Capital', 'Beijing'], ['Population', '≈ 1.41 billion'], ['Language', 'Mandarin Chinese'], ['Currency', 'Renminbi (yuan)'], ['Landmark', 'The Great Wall']],
        fact: 'Though it is as wide as five time zones, the whole country runs on one: Beijing time.',
      },
      31: {
        rows: [['Capital', 'Paris'], ['Population', '≈ 68 million'], ['Language', 'French'], ['Currency', 'Euro'], ['Landmark', 'Eiffel Tower']],
        fact: 'The most visited country in the world. Counting its overseas territories, it spans 12 time zones.',
      },
      32: {
        rows: [['Capital', 'Berlin'], ['Population', '≈ 84 million'], ['Language', 'German'], ['Currency', 'Euro'], ['Landmark', 'Brandenburg Gate']],
        fact: 'Long stretches of its Autobahn motorways have no general speed limit.',
      },
      34: {
        rows: [['Capital', 'London'], ['Population', '≈ 69 million'], ['Language', 'English (also Welsh, Gaelic)'], ['Currency', 'Pound sterling'], ['Landmark', 'Big Ben']],
        fact: 'Four nations in one: England, Scotland, Wales and Northern Ireland.',
      },
      37: {
        rows: [['Capital', 'Tokyo'], ['Population', '≈ 124 million'], ['Language', 'Japanese'], ['Currency', 'Yen'], ['Landmark', 'Mount Fuji']],
        fact: 'Made up of over 14,000 islands. Its Shinkansen bullet trains have run since 1964.',
      },
      39: {
        rows: [['Capital', 'Washington, D.C.'], ['Population', '≈ 340 million'], ['Language', 'English'], ['Currency', 'US dollar'], ['Landmark', 'Statue of Liberty']],
        fact: 'Yellowstone, founded in 1872, was the world\'s first national park.',
      },
      5: {
        rows: [['City', 'Dubai, United Arab Emirates'], ['Opened', '1960']],
        fact: 'The busiest airport in the world for international passengers.',
      },
      15: {
        rows: [['City', 'Singapore'], ['Opened', '1981']],
        fact: 'Its Jewel complex holds the world\'s tallest indoor waterfall, about 40 m high.',
      },
      25: {
        rows: [['City', 'London, United Kingdom'], ['Opened', '1946']],
        fact: 'The busiest airport in Europe by passenger numbers.',
      },
      35: {
        rows: [['City', 'New York, United States'], ['Opened', '1948']],
        fact: 'First called Idlewild, it was renamed after President John F. Kennedy in 1963.',
      },
      12: {
        rows: [['Country', 'Egypt'], ['Opened', '1869'], ['Length', '193 km']],
        fact: 'Links the Mediterranean to the Red Sea, so ships between Europe and Asia avoid sailing round Africa.',
      },
      28: {
        rows: [['Country', 'Panama'], ['Opened', '1914'], ['Length', '82 km']],
        fact: 'Locks lift ships 26 m up to Gatún Lake and back down to the other ocean.',
      },
    },

    tokens: ['✈️', '🚢', '🚂', '🎒', '🗺️', '📷', '🧳', '🚁'],

    // Optional: replace the default card wording. Effects never change.
    cards: {
      c_go: 'Round-the-world ticket! Advance to {s:0} and collect {$:200}.',
      c_24: 'Pasta calls. Advance to {s:24}. If you pass {s:0}, collect {$:200}.',
      c_11: 'Island-hopping holiday. Advance to {s:11}. If you pass {s:0}, collect {$:200}.',
      c_util: 'Cargo job! Advance to the nearest canal. If unowned, you may buy it. If owned, roll the dice and pay the owner 10 times the roll.',
      c_rail1: 'Connecting flight. Advance to the nearest airport. If unowned, you may buy it. If owned, pay the owner twice the fee.',
      c_rail2: 'Tight layover. Advance to the nearest airport. If unowned, you may buy it. If owned, pay the owner twice the fee.',
      c_div: 'Your export business pays a dividend. Collect {$:50}.',
      c_free: 'Diplomatic immunity. Get out of {s:10} free. Keep this card until needed or traded.',
      c_back3: 'You fell asleep on the train. Go back 3 spaces.',
      c_jail: 'Visa overstay! Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.',
      c_repairs: 'Earthquake retrofits on your holdings: pay {$:25} per house and {$:100} per hotel.',
      c_fine: 'Undeclared souvenirs at customs. Pay a fine of {$:15}.',
      c_5: 'Catch a flight from {s:5}. If you pass {s:0}, collect {$:200}.',
      c_39: 'Business trip to {s:39}. Advance there.',
      c_chair: 'You chair the World Summit. Pay each player {$:50} for their hospitality.',
      c_loan: 'Your travel bonds mature. Collect {$:150}.',
      e_go: 'Your visa is renewed. Advance to {s:0} and collect {$:200}.',
      e_error: 'Currency-exchange error in your favour. Collect {$:200}.',
      e_doctor: 'Travel vaccinations. Pay {$:50}.',
      e_stock: 'You sell your travel photos to a magazine. Collect {$:50}.',
      e_free: 'Embassy pass. Get out of {s:10} free. Keep this card until needed or traded.',
      e_jail: 'Your passport expired! Go directly to {s:10}. Do not pass {s:0}. Do not collect {$:200}.',
      e_holiday: 'Your holiday savings fund matures. Collect {$:100}.',
      e_refund: 'Tourist VAT refund. Collect {$:20}.',
      e_bday: 'Happy birthday! Every player mails you a postcard and {$:10}.',
      e_life: 'Travel insurance pays out. Collect {$:100}.',
      e_hospital: 'Hospital bill abroad. Pay {$:100}.',
      e_school: 'Language-school fees. Pay {$:50}.',
      e_consult: 'You translate a contract for the embassy. Receive {$:25}.',
      e_street: 'Infrastructure levy: pay {$:40} per house and {$:115} per hotel.',
      e_contest: 'Second place in an international cooking contest. Collect {$:10}.',
      e_inherit: 'A relative overseas leaves you {$:100}.',
    },
  };

  (root.EE = root.EE || {}).themes = root.EE.themes || {};
  root.EE.themes[theme.id] = theme;
})(this);
