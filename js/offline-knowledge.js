/* =====================================================================
   STARK AI — OFFLINE KNOWLEDGE
   1. Every informative chat answer is saved on this device automatically
      (before, only "Live Search" answers were saved).
   2. Live Search always finds something: if Tavily / Gemini fail or have no key,
      Wikipedia (no key needed, in your language) is used — and saved.
   3. Built-in starter knowledge pack, so offline mode works from the very first run.
   4. More reliable online / offline detection, and a request to keep storage.
   Loaded after stark.js.
   ===================================================================== */

/* ---------- 1. learn from normal chat answers ---------- */
function kbLearnChat(q, r, before) {
  q = String(q || '').trim(); r = String(r || '').trim();
  if (q.length < 6 || r.length < 40) return;
  if (/^AI core error|^I’m offline|^You’re offline|^The connection failed|⚠|Open Settings and add your API key/.test(r)) return;
  if (JSON.stringify([tasks, schedule, quickNotes]) !== before) return;            // a panel changed: that was a command, not knowledge
  if (typeof isPanelMutation === 'function' && isPanelMutation(q)) return;
  if (/\b(?:my|mine)\b.*\b(?:tasks?|schedule|notes?|calendar)\b/i.test(q)) return;  // personal state changes constantly
  if (kbTokens(q).length < 2 && q.indexOf('?') < 0) return;                        // greetings / one-word chatter
  kbSave(q, r);
}
(function () {
  const _ask = askOpenAI;
  askOpenAI = async function (q) {
    const before = JSON.stringify([tasks, schedule, quickNotes]);
    const wasOnline = starkIsOnline();
    const r = await _ask.apply(this, arguments);
    try { if (wasOnline && starkIsOnline() && typeof r === 'string') kbLearnChat(q, r, before); } catch (_) {}
    return r;
  };
})();

/* ---------- 2. Live Search that never comes back empty ---------- */
async function wikiLive(q) {
  const api = h => 'https://' + h + '.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&srlimit=3&format=json&origin=*';
  let host = (String(starkSpeechLang()).split('-')[0] || 'en'), hits = [];
  try { const j = await starkFetchJson(api(host), 9000); hits = ((j.query && j.query.search) || []).slice(0, 3); }
  catch (e) { if (host === 'en') throw e; }
  if (!hits.length && host !== 'en') {                       // nothing in this language: try the English Wikipedia
    host = 'en';
    const j = await starkFetchJson(api('en'), 9000); hits = ((j.query && j.query.search) || []).slice(0, 3);
  }
  const parts = [];
  for (const h of hits) {
    try {
      const s = await starkFetchJson('https://' + host + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(String(h.title).replace(/ /g, '_')), 8000);
      if (s.extract && s.extract.length > 30) parts.push(s.extract.slice(0, 520) + (s.content_urls && s.content_urls.desktop ? '\n(' + s.content_urls.desktop.page + ')' : ''));
    } catch (_) {}
  }
  return parts.length ? 'From Wikipedia:\n\n' + parts.join('\n\n') : null;
}
(function () {
  const _t = askTavily;
  askTavily = async function (q) {
    try { return await _t.apply(this, arguments); }
    catch (err) {
      if (!starkIsOnline()) throw err;                       // offline: keep the original "nothing saved" message
      try { const r = await wikiLive(q); if (r) { kbSave(q, r); packLearn(q); return r; } } catch (_) {}
      throw err;
    }
  };
})();

/* ---------- 4. connection check that tries several hosts, and keeps storage ---------- */
netProbe = async function () {
  const was = window.__netProbeOK !== false && navigator.onLine !== false;
  let ok = navigator.onLine !== false;
  if (ok) {
    ok = false;
    for (const u of ['https://www.gstatic.com/generate_204', 'https://1.1.1.1/cdn-cgi/trace', 'https://en.wikipedia.org/api/rest_v1/']) {
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
        await fetch(u, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
        clearTimeout(to); ok = true; break;
      } catch (_) {}
    }
  }
  window.__netProbeOK = ok;
  starkRefreshNetUI();
  if (ok && !was && starkNetMode() === 'auto') { showToast('Back online — updating my data'); starkRefreshAllData(false); }
  if (!ok && was && starkNetMode() === 'auto') showToast('No internet — switched to offline mode automatically');
  return ok;
};
// Chrome / Edge grant this silently; Firefox would show a question, so it is only asked where it is silent.
try { if (navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist().then(g => { window.__storagePersisted = !!g; }); } catch (_) {}

/* ---------- 3. built-in starter knowledge (works offline from the first run) ---------- */
const STARTER_V = 5;
const STARTER_PACK = [
  ['India — quick facts', 'India’s capital is New Delhi. India has 28 states and 8 union territories. Its currency is the Indian rupee (₹). Independence Day is 15 August (1947); Republic Day is 26 January (the Constitution came into effect in 1950). National animal: Bengal tiger. National bird: Indian peafowl (peacock). National flower: lotus. National fruit: mango. National tree: banyan. National anthem: Jana Gana Mana. National song: Vande Mataram. The flag is a tricolour of saffron, white and green with the Ashoka Chakra. Official languages of the Union: Hindi and English; the Constitution lists 22 scheduled languages. India Standard Time is UTC+5:30.'],
  ['Indian states and their capitals', 'Andhra Pradesh – Amaravati (Hyderabad was the shared capital only until 2 June 2024 and is now the capital of Telangana alone); Arunachal Pradesh – Itanagar; Assam – Dispur; Bihar – Patna; Chhattisgarh – Raipur; Goa – Panaji; Gujarat – Gandhinagar; Haryana – Chandigarh (shared with Punjab); Himachal Pradesh – Shimla; Jharkhand – Ranchi; Karnataka – Bengaluru; Kerala – Thiruvananthapuram; Madhya Pradesh – Bhopal; Maharashtra – Mumbai; Manipur – Imphal; Meghalaya – Shillong; Mizoram – Aizawl; Nagaland – Kohima; Odisha – Bhubaneswar; Punjab – Chandigarh; Rajasthan – Jaipur; Sikkim – Gangtok; Tamil Nadu – Chennai; Telangana – Hyderabad; Tripura – Agartala; Uttar Pradesh – Lucknow; Uttarakhand – Dehradun; West Bengal – Kolkata.'],
  ['Union territories of India', 'India has 8 union territories: Andaman and Nicobar Islands – Port Blair; Chandigarh – Chandigarh; Dadra and Nagar Haveli and Daman and Diu – Daman; Delhi (National Capital Territory) – New Delhi; Jammu and Kashmir – Srinagar (summer) and Jammu (winter); Ladakh – Leh; Lakshadweep – Kavaratti; Puducherry – Puducherry.'],
  ['Tamil Nadu — quick facts', 'Tamil Nadu is a state in southern India. Its capital is Chennai and its language is Tamil, one of the world’s oldest living languages and a classical language of India. Major cities: Chennai, Coimbatore, Madurai, Tiruchirappalli, Salem. State animal: Nilgiri tahr. State bird: emerald dove. State flower: glory lily (Kaanthal). State tree: palmyra. The Thirukkural by Thiruvalluvar is a famous Tamil classic. Pongal is the harvest festival celebrated in January.'],
  ['Constitution and government of India', 'The Constitution of India was adopted on 26 November 1949 and came into effect on 26 January 1950. Dr B. R. Ambedkar chaired the Drafting Committee. Dr Rajendra Prasad was the first President and Jawaharlal Nehru the first Prime Minister. Parliament has two houses: the Lok Sabha (lower house) and the Rajya Sabha (upper house). The Supreme Court of India is the highest court. The President is the head of state; the Prime Minister leads the government.'],
  ['Mahatma Gandhi', 'Mohandas Karamchand Gandhi, called Mahatma Gandhi, was born on 2 October 1869 in Porbandar, Gujarat. He led India’s non-violent independence movement using satyagraha and was assassinated on 30 January 1948. His birthday, 2 October, is celebrated as Gandhi Jayanti.'],
  ['A. P. J. Abdul Kalam', 'Avul Pakir Jainulabdeen Abdul Kalam was born on 15 October 1931 in Rameswaram, Tamil Nadu. An aerospace scientist known as the “Missile Man of India”, he served as the 11th President of India from 2002 to 2007 and died on 27 July 2015.'],
  ['Famous scientists', 'Isaac Newton: gravity and the laws of motion. Albert Einstein: theory of relativity, E = mc². Charles Darwin: evolution by natural selection. Marie Curie: radioactivity, two Nobel Prizes. C. V. Raman: the Raman effect, Nobel Prize in Physics 1930. Srinivasa Ramanujan: mathematician born in 1887 in Erode, Tamil Nadu; National Mathematics Day is 22 December. Galileo Galilei: telescope astronomy. Nikola Tesla: alternating current.'],
  ['World capitals — Asia', 'Afghanistan – Kabul; Bangladesh – Dhaka; Bhutan – Thimphu; China – Beijing; India – New Delhi; Indonesia – Jakarta (a new capital, Nusantara, is being built); Iran – Tehran; Iraq – Baghdad; Japan – Tokyo; Malaysia – Kuala Lumpur; Maldives – Malé; Myanmar – Naypyidaw; Nepal – Kathmandu; Pakistan – Islamabad; Philippines – Manila; Saudi Arabia – Riyadh; Singapore – Singapore; South Korea – Seoul; North Korea – Pyongyang; Sri Lanka – Sri Jayawardenepura Kotte is the legislative capital; Colombo is the commercial capital and seat of government; Thailand – Bangkok; Türkiye (Turkey) – Ankara; United Arab Emirates (UAE) – Abu Dhabi; Vietnam – Hanoi.'],
  ['World capitals — Europe', 'United Kingdom (UK, Britain) – London; France – Paris; Germany – Berlin; Italy – Rome; Spain – Madrid; Portugal – Lisbon; Netherlands – Amsterdam; Belgium – Brussels; Switzerland – Bern; Austria – Vienna; Sweden – Stockholm; Norway – Oslo; Denmark – Copenhagen; Finland – Helsinki; Ireland – Dublin; Poland – Warsaw; Greece – Athens; Russia – Moscow; Ukraine – Kyiv; Czechia (Czech Republic) – Prague; Hungary – Budapest; Romania – Bucharest.'],
  ['World capitals — Africa', 'Egypt – Cairo; Nigeria – Abuja; South Africa – Pretoria (executive), Cape Town (legislative), Bloemfontein (judicial); Kenya – Nairobi; Ethiopia – Addis Ababa; Ghana – Accra; Morocco – Rabat; Algeria – Algiers; Tanzania – Dodoma; Uganda – Kampala; Zimbabwe – Harare.'],
  ['World capitals — Americas and Oceania', 'United States (USA, US, America) – Washington, D.C.; Canada – Ottawa; Mexico – Mexico City; Brazil – Brasília; Argentina – Buenos Aires; Chile – Santiago; Colombia – Bogotá; Peru – Lima; Cuba – Havana; Australia – Canberra; New Zealand – Wellington.'],
  ['Geography records and basics', 'Mount Everest (8,849 m) is the highest mountain above sea level. The Pacific is the largest ocean; there are five oceans (Pacific, Atlantic, Indian, Southern, Arctic) and seven continents (Asia, Africa, North America, South America, Antarctica, Europe, Australia/Oceania). Asia is the largest continent. Russia is the largest country by area and the Vatican City the smallest. The Sahara is the largest hot desert. The Nile and the Amazon are the longest rivers. Water covers about 71% of Earth’s surface.'],
  ['Speed of light and sound', 'Light travels at 299,792,458 metres per second (about 300,000 km/s) in a vacuum. Sound travels at about 343 metres per second in air at 20 °C, faster in water and solids.'],
  ['Earth and space numbers', 'Acceleration due to gravity on Earth is about 9.8 m/s². Earth’s diameter is about 12,742 km and its circumference about 40,075 km. Earth is about 4.5 billion years old, rotates once in about 24 hours (23 h 56 min relative to the stars) and orbits the Sun in about 365.25 days. The Moon is about 384,400 km away and the Sun about 149.6 million km away.'],
  ['The planets of the solar system', 'There are eight planets, in order from the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. Jupiter is the largest; Mercury is the smallest and closest to the Sun. Pluto was reclassified as a dwarf planet in 2006. The Sun is a star that holds about 99.8% of the solar system’s mass.'],
  ['Water facts', 'Water is H₂O. It boils at 100 °C (212 °F) and freezes at 0 °C (32 °F) at sea level, and is densest at about 4 °C. The human body is roughly 60% water.'],
  ['Photosynthesis', 'In photosynthesis, plants use sunlight, carbon dioxide and water to make glucose and release oxygen. It happens in chloroplasts, which contain the green pigment chlorophyll.'],
  ['Human body basics', 'An adult has 206 bones. The heart has four chambers. Normal body temperature is about 37 °C (98.6 °F), a resting adult heart rate is about 60–100 beats per minute and a typical healthy blood pressure is about 120/80 mmHg. The skin is the largest organ. An adult has about 5 litres of blood. This is general information, not medical advice.'],
  ['Periodic table basics', 'There are 118 known chemical elements. Hydrogen is the lightest element. Atomic numbers: hydrogen 1, carbon 6, nitrogen 7, oxygen 8, sodium 11, iron 26, gold 79. Symbols: gold Au, silver Ag, iron Fe, copper Cu, sodium Na, potassium K, lead Pb. Table salt is NaCl; water is H₂O; carbon dioxide is CO₂.'],
  ['DNA, cells and genes', 'The cell is the basic unit of life. DNA is a double helix made of four bases: A, T, G and C. Humans have 23 pairs of chromosomes (46 in total).'],
  ['Pi and geometry formulas', 'Pi (π) is about 3.14159. Circle: area = πr², circumference = 2πr. Rectangle area = length × width. Triangle area = ½ × base × height. Sphere volume = 4/3 πr³. Pythagoras: a² + b² = c² in a right-angled triangle.'],
  ['Algebra, percentages and interest', 'Quadratic formula: x = (−b ± √(b² − 4ac)) / 2a. Percentage = part ÷ whole × 100. Average = sum ÷ count. Simple interest = P × R × T / 100. Compound interest: A = P(1 + r/n)^(nt).'],
  ['Squares, cubes and primes', 'Squares: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225. Cubes: 1, 8, 27, 64, 125, 216, 343, 512, 729, 1000. Prime numbers up to 50: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47.'],
  ['Unit conversions', '1 km = 0.621 mile; 1 mile = 1.609 km; 1 inch = 2.54 cm; 1 foot = 30.48 cm; 1 kg = 2.205 lb; 1 lb = 0.4536 kg; 1 litre = 0.264 US gallon; 1 tonne = 1000 kg; 1 hectare = 10,000 m²; 1 acre = 4,047 m². Temperature: Celsius to Fahrenheit: °F = °C × 9/5 + 32; Fahrenheit to Celsius: °C = (°F − 32) × 5/9.'],
  ['Time and calendar', 'There are 60 seconds in a minute, 60 minutes in an hour, 24 hours in a day, 7 days in a week and 12 months in a year. A leap year (366 days) occurs every 4 years, except century years not divisible by 400. April, June, September and November have 30 days; February has 28 (29 in a leap year); the other months have 31.'],
  ['Computer basics', 'A computer has a CPU (processor), RAM (temporary memory), storage (SSD or hard disk) and often a GPU (graphics). 1 byte = 8 bits; 1 KB = 1,024 bytes; 1 MB = 1,024 KB; 1 GB = 1,024 MB; 1 TB = 1,024 GB. Computers use binary: only 0 and 1.'],
  ['Internet and web basics', 'The internet is a global network of computers. A URL is a web address; DNS turns names like example.com into IP addresses; HTTP and HTTPS (secure) are the protocols of the web; a browser (Chrome, Edge, Firefox, Safari) opens web pages; Wi-Fi is wireless networking.'],
  ['Keyboard shortcuts', 'Ctrl+C copy, Ctrl+X cut, Ctrl+V paste, Ctrl+Z undo, Ctrl+Y redo, Ctrl+A select all, Ctrl+S save, Ctrl+F find, Ctrl+P print, Alt+Tab switch window, Windows+D show desktop. On a Mac use Cmd instead of Ctrl.'],
  ['Programming languages overview', 'Python is a general-purpose language popular for data and AI. JavaScript runs in web browsers. Java and C# are used for large applications. C and C++ are fast low-level languages. SQL queries databases. HTML gives a web page its structure and CSS its style.'],
  ['Emergency numbers in India', 'The all-in-one emergency number in India is 112. Police 100, fire 101, ambulance 108 (in many states) or 102, women’s helpline 1091 (also 181), child helpline 1098, cyber-crime helpline 1930. Call local emergency services for any serious injury or illness.'],
  ['First aid basics', 'Minor burn: cool it under cool running water for 10–20 minutes; do not use ice, butter or toothpaste. Bleeding: press firmly on the wound with a clean cloth and raise the limb. Nosebleed: sit up, lean forward and pinch the soft part of the nose for 10 minutes. Seek urgent medical help for serious injuries. This is general information, not medical advice.'],
  ['Important dates in history', 'World War II lasted from 1939 to 1945. India became independent on 15 August 1947. The first person in space was Yuri Gagarin on 12 April 1961. Apollo 11 landed on the Moon on 20 July 1969 (Neil Armstrong and Buzz Aldrin). India’s Chandrayaan-3 landed near the Moon’s south pole on 23 August 2023.'],
  ['India in space', 'ISRO (Indian Space Research Organisation) is headquartered in Bengaluru. Aryabhata (1975) was India’s first satellite. Rakesh Sharma became the first Indian in space in 1984. The Mars Orbiter Mission (Mangalyaan) entered Mars orbit on 24 September 2014 on India’s first attempt. Chandrayaan-3 made India the first country to land near the Moon’s south pole (23 August 2023). Aditya-L1, India’s first solar mission, launched on 2 September 2023. Shubhanshu Shukla became the first Indian to visit the International Space Station in 2025.'],
  ['Greetings and thanks in languages', 'Hello: Tamil வணக்கம் (Vanakkam), Hindi नमस्ते (Namaste), Spanish Hola, French Bonjour, German Hallo, Japanese こんにちは, Arabic مرحبا. Thank you: Tamil நன்றி (Nandri), Hindi धन्यवाद (Dhanyavad), Spanish Gracias, French Merci, German Danke, Japanese ありがとう.'],
  ['Major currencies', 'Indian rupee (INR, ₹), US dollar (USD, $), euro (EUR, €), British pound (GBP, £), Japanese yen (JPY, ¥), Chinese yuan (CNY), UAE dirham (AED), Singapore dollar (SGD). Exchange rates change daily; check a live source for the current rate.'],
  ['Quick answers', "Who was the first President of India – Dr Rajendra Prasad (1950 to 1962); Who was the first Prime Minister of India – Jawaharlal Nehru (1947 to 1964); Who is called the Father of the Nation in India – Mahatma Gandhi; Who is called the Missile Man of India – Dr A. P. J. Abdul Kalam; Who wrote the Indian national anthem Jana Gana Mana – Rabindranath Tagore; Who chaired the Drafting Committee of the Indian Constitution – Dr B. R. Ambedkar; Who was the first woman Prime Minister of India – Indira Gandhi; Who was the first woman President of India – Pratibha Patil; Who landed on the Moon first – Neil Armstrong, followed by Buzz Aldrin (Apollo 11, 20 July 1969); Who was the first person in space – Yuri Gagarin (12 April 1961); Who was the first Indian in space – Rakesh Sharma (1984); Who discovered gravity – Isaac Newton (law of universal gravitation); Who proposed the theory of relativity – Albert Einstein; Who discovered penicillin – Alexander Fleming (1928); Who invented the telephone – Alexander Graham Bell; Who invented the practical electric light bulb – Thomas Edison (1879); Who wrote Romeo and Juliet – William Shakespeare; Who wrote the Ramayana – Valmiki; Who wrote the Mahabharata – traditionally Vyasa; Who wrote the Thirukkural – Thiruvalluvar; Who painted the Mona Lisa – Leonardo da Vinci; When did India become independent – 15 August 1947; When did India become a republic – 26 January 1950; When did World War 2 (World War II) begin and end – 1939 to 1945; When did World War 1 (World War I) begin and end – 1914 to 1918; When was the Taj Mahal completed – around 1653, built by Shah Jahan in Agra; How many states are there in India – 28 states and 8 union territories; How many continents are there – seven (Asia, Africa, North America, South America, Antarctica, Europe, Australia/Oceania); How many oceans are there – five (Pacific, Atlantic, Indian, Southern, Arctic); How many planets are there – eight (Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune); How many days are there in a year – 365, and 366 in a leap year; How many seconds are in a minute – 60; seconds in an hour – 3,600; seconds in a day – 86,400; How many minutes are in an hour – 60; minutes in a day – 1,440; hours in a day – 24; How many bones are in the adult human body – 206; How many players are in a cricket team – 11 on the field; How many players are in a football team – 11 on the field; Which is the largest planet – Jupiter; Which is the smallest planet and the closest to the Sun – Mercury; Which is the hottest planet – Venus; Which planet is called the Red Planet – Mars; Which is the largest country by area – Russia; Which is the most populous country – India (since 2023, according to the United Nations); Which is the longest river – the Nile is traditionally listed as the longest, though some measurements put the Amazon first; Which is the longest river in India – the Ganga (Ganges); Which is the highest peak in India – Kangchenjunga (8,586 m); Which is the highest mountain in the world – Mount Everest (8,849 m); Which is the national sport of India – India has no officially notified national sport, though hockey is popularly called that; What is the currency of Japan – the yen; of the USA the US dollar; of the UK the pound sterling; of the euro area the euro; Sum of the angles of a triangle – 180 degrees; a right angle is 90 degrees, a straight angle 180 degrees and a full turn 360 degrees; Number of sides – triangle 3, quadrilateral 4, pentagon 5, hexagon 6, heptagon 7, octagon 8, nonagon 9, decagon 10; Roman numerals – I 1, V 5, X 10, L 50, C 100, D 500, M 1000"],
  ['Full forms', "Full form of RAM – random access memory, the computer’s temporary working memory; Full form of ROM – read-only memory; Full form of CPU – central processing unit; Full form of GPU – graphics processing unit; Full form of USB – universal serial bus; Full form of URL – uniform resource locator; Full form of DNS – domain name system; Full form of HTTP – hypertext transfer protocol; HTTPS adds security; Full form of HTML – hypertext markup language; Full form of CSS – cascading style sheets; Full form of SQL – structured query language; Full form of PDF – portable document format; Full form of AI – artificial intelligence; Full form of ISRO – Indian Space Research Organisation; Full form of IST – Indian Standard Time (UTC+5:30); Full form of GPS – global positioning system; Full form of ATM – automated teller machine; Full form of PIN – personal identification number; Full form of UPI – Unified Payments Interface; Full form of PAN – Permanent Account Number; Full form of GST – Goods and Services Tax; Full form of NASA – National Aeronautics and Space Administration; Full form of UNESCO – United Nations Educational, Scientific and Cultural Organization; Full form of WHO – World Health Organization"],
  ['Days of the week and months', 'Days: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday. Months: January, February, March, April, May, June, July, August, September, October, November, December. Tamil months: Chithirai, Vaikasi, Aani, Aadi, Aavani, Purattasi, Aippasi, Karthigai, Margazhi, Thai, Maasi, Panguni.']
];
const STARTER_KW = {"India — quick facts": "how many states union territories currency independence day republic day national animal bird flower fruit tree anthem song flag language time zone IST capital of india", "Indian states and their capitals": "capital of state which state capital list of states chief city", "Union territories of India": "how many union territories capital of union territory", "Tamil Nadu — quick facts": "tamilnadu festival language cities", "Constitution and government of India": "who was first president first prime minister constitution adopted drafted parliament lok sabha rajya sabha supreme court head of state", "Mahatma Gandhi": "when was gandhi born birthday father of the nation assassinated gandhi jayanti", "A. P. J. Abdul Kalam": "kalam missile man president born died rameswaram", "Famous scientists": "who discovered discovery invented inventor gravity relativity evolution radioactivity national mathematics day", "World capitals — Asia": "capital of country capital city", "World capitals — Europe": "capital of country capital city", "World capitals — Africa": "capital of country capital city", "World capitals — Americas and Oceania": "capital of country capital city", "Geography records and basics": "highest mountain tallest largest ocean continents longest river desert smallest largest country water percent earth surface", "Speed of light and sound": "how fast speed velocity", "Earth and space numbers": "distance moon sun gravity age diameter circumference rotation orbit", "The planets of the solar system": "how many planets order largest smallest planet pluto sun", "Water facts": "boiling point freezing point melting h2o", "Photosynthesis": "how plants make food chlorophyll chloroplast", "Human body basics": "how many bones heart chambers normal temperature blood pressure heart rate largest organ blood", "Periodic table basics": "chemical elements symbol atomic number gold silver iron table salt formula", "DNA, cells and genes": "chromosomes genes cell dna bases", "Pi and geometry formulas": "area of circle circumference formula pythagoras theorem triangle rectangle sphere volume value of pi hypotenuse", "Algebra, percentages and interest": "quadratic formula percentage average simple interest compound interest formula", "Squares, cubes and primes": "perfect squares cubes prime numbers list", "Unit conversions": "convert conversion km miles kilometre mile inch cm centimetre foot feet kg pounds lb litre gallon tonne hectare acre celsius fahrenheit temperature", "Time and calendar": "seconds in a minute hours in a day days in a week leap year months days february", "Computer basics": "cpu ram storage gpu byte bit kilobyte kb megabyte mb gigabyte gb terabyte binary how many bytes", "Internet and web basics": "url dns http https browser wifi what is internet", "Keyboard shortcuts": "shortcut copy paste undo save select all ctrl", "Programming languages overview": "python javascript java sql html css programming language", "Emergency numbers in India": "emergency number helpline police fire ambulance women child cyber crime", "First aid basics": "burn bleeding nosebleed first aid injury", "Important dates in history": "independence 1947 world war ii gagarin first person in space apollo moon landing history date when did india become independent", "India in space": "isro satellite aryabhata rakesh sharma mangalyaan mars orbiter aditya chandrayaan shubhanshu shukla first indian in space", "Greetings and thanks in languages": "hello thank you how to say translate vanakkam namaste", "Major currencies": "currency money rupee dollar euro pound yen", "Quick answers":"quick answers",
"Full forms":"full form abbreviation stands for meaning of",
"Days of the week and months": "days of the week months of the year tamil months"};
function starterPackInstall() {
  try {
    const p = packLoad(); let changed = false;
    STARTER_PACK.forEach(e => {
      const cur = p.items[e[0]];
      if (!cur || cur.v !== STARTER_V) { p.items[e[0]] = { title: e[0], extract: e[1], url: 'built-in knowledge', t: Date.now(), kind: 'seed', v: STARTER_V, kw: STARTER_KW[e[0]] || '' }; changed = true; }
    });
    if (changed) { p.updated = p.updated || Date.now(); packSave(p); try { starkRefreshNetUI(); } catch (_) {} }
  } catch (_) {}
}
starterPackInstall();

/* =====================================================================
   4. CALCULATOR + UNIT CONVERTER — exact, works offline, never guesses.
   Arithmetic is answered here BEFORE any AI or saved-knowledge lookup, so a sum can never come back as a random fact.
   (A real parser is used — no eval.)  Whole numbers use BigInt, so 123456789 × 987654321 is exact.
   ===================================================================== */
const CALC_WORDS = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
const CALC_SCALE = { hundred:100, thousand:1e3, lakh:1e5, lakhs:1e5, million:1e6, crore:1e7, crores:1e7, billion:1e9 };
function calcNumberWords(t) {   // "twenty five times seven" -> "25 times 7"
  const toks = t.split(/\s+/), out = [];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].replace(/-/g, ' ');
    const parts = w.split(' ');
    if (parts.every(p => p in CALC_WORDS || p in CALC_SCALE)) {
      let cur = 0, total = 0, any = false, j = i;
      for (; j < toks.length; j++) {
        const ps = toks[j].split('-');
        if (toks[j] === 'and' && any && j + 1 < toks.length && (toks[j + 1].split('-')[0] in CALC_WORDS)) continue;
        if (!ps.every(p => p in CALC_WORDS || p in CALC_SCALE)) break;
        ps.forEach(p => {
          any = true;
          if (p in CALC_WORDS) cur += CALC_WORDS[p];
          else if (p === 'hundred') cur = (cur || 1) * 100;
          else { total += (cur || 1) * CALC_SCALE[p]; cur = 0; }
        });
      }
      if (any) { out.push(String(total + cur)); i = j - 1; continue; }
    }
    out.push(toks[i]);
  }
  return out.join(' ');
}
function calcNormalise(q) {
  let t = String(q || '').toLowerCase().normalize('NFKC').trim();
  t = t.replace(/\?+$/g, '').replace(/([^\d)])!+$/g, '$1').replace(/\s*=\s*$/, '').replace(/[.,]\s*$/, '').trim();
  for (let i = 0; i < 3; i++) t = t.replace(/^(?:hey stark[, ]*|stark[, ]*|please\s+|can you\s+|could you\s+|tell me\s+|calculate\s+|compute\s+|solve\s+|evaluate\s+|work out\s+|find\s+|what(?:'s|’s| is| are)\s+|how much is\s+|how much\s+|the value of\s+|the answer to\s+|the result of\s+|the sum of\s+|math[: ]+)/, '').trim();
  t = calcNumberWords(t);
  t = t.replace(/(\d)\s*,\s*(?=\d{2,3}(?:\D|$))/g, '$1');                 // 1,00,000 and 1,000 -> digits only
  t = t.replace(/(\d+(?:\.\d+)?)\s*(lakhs?|crores?|thousand|million|billion)\b/g, (m, n, w) => '(' + n + '*' + CALC_SCALE[w] + ')');
  t = t.replace(/\bhundred\b/g, '*100');
  t = t.replace(/(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)\s+of\s+/g, '($1/100)*');
  t = t.replace(/square root of\s+/g, 'sqrt ').replace(/cube root of\s+/g, 'cbrt ').replace(/\broot of\s+/g, 'sqrt ');
  t = t.replace(/(?:the\s+)?square of\s+(\(?[\d.]+\)?)/g, '($1)^2').replace(/(?:the\s+)?cube of\s+(\(?[\d.]+\)?)/g, '($1)^3');
  t = t.replace(/([\d.]+|\([^()]*\))\s+(?:squared)\b/g, '($1)^2').replace(/([\d.]+|\([^()]*\))\s+(?:cubed)\b/g, '($1)^3');
  t = t.replace(/\b(?:raised to(?: the power(?: of)?)?|to the power(?: of)?|power)\b/g, '^');
  t = t.replace(/\bmultiplied by\b|\btimes\b|\bmultiply\b/g, '*').replace(/\bdivided by\b|\bdivide by\b|\bover\b/g, '/');
  t = t.replace(/\bplus\b|\badd(?:ed to)?\b|\band\b(?=\s*\d)/g, '+').replace(/\bminus\b|\bsubtract(?:ed by)?\b|\bless\b/g, '-');
  t = t.replace(/\bmodulo\b|\bmod\b|\bremainder\b/g, ' mod ');
  t = t.replace(/[×✕·]/g, '*').replace(/[÷]/g, '/').replace(/[−–—]/g, '-').replace(/\*\*/g, '^');
  t = t.replace(/([\d)])\s*x\s*(?=[\d(])/g, '$1*');
  t = t.replace(/\bsqrt\s*(?=\d|\()/g, 'sqrt ');
  return t.replace(/\s+/g, ' ').trim();
}
const CALC_FUNCS = { sqrt: 1, cbrt: 1, abs: 1, sin: 1, cos: 1, tan: 1, log: 1, log10: 1, ln: 1, exp: 1 };
function calcTokens(t) {
  const out = []; let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === ' ') { i++; continue; }
    let m;
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(t.slice(i)))) { out.push({ k: 'n', v: m[0] }); i += m[0].length; continue; }
    if ((m = /^[a-z][a-z0-9]*/.exec(t.slice(i)))) {
      const w = m[0];
      if (w === 'pi' || w === 'e') out.push({ k: 'c', v: w });
      else if (w === 'mod') out.push({ k: 'o', v: 'mod' });
      else if (CALC_FUNCS[w]) out.push({ k: 'f', v: w });
      else return null;                                    // any other word => this is not a sum
      i += w.length; continue;
    }
    if ('+-*/^()!%'.includes(c)) { out.push({ k: 'o', v: c }); i++; continue; }
    return null;
  }
  return out;
}
// exact (BigInt) or floating arithmetic with the same parser
function calcEval(tokens, big) {
  let p = 0;
  const NOBIG = () => { const e = new Error('NOBIG'); e.nobig = true; return e; };
  const peek = () => tokens[p], isO = v => tokens[p] && tokens[p].k === 'o' && tokens[p].v === v;
  const num = s => { if (big) { if (!/^\d+$/.test(s)) throw NOBIG(); return BigInt(s); } return parseFloat(s); };
  const add = (a, b) => a + b, sub = (a, b) => a - b, mul = (a, b) => a * b;
  const div = (a, b) => { if (big) { if (b === 0n) throw new Error('DIV0'); if (a % b !== 0n) throw NOBIG(); return a / b; } if (b === 0) throw new Error('DIV0'); return a / b; };
  const mod = (a, b) => { if (big) { if (b === 0n) throw new Error('DIV0'); return a % b; } if (b === 0) throw new Error('DIV0'); return a % b; };
  const pow = (a, b) => { if (big) { if (b < 0n || b > 5000n) throw NOBIG(); return a ** b; } return Math.pow(a, b); };
  const neg = a => -a;
  const fact = a => { if (big) { if (a < 0n || a > 1000n) throw NOBIG(); let r = 1n; for (let i = 2n; i <= a; i++) r *= i; return r; } if (a < 0 || a !== Math.floor(a) || a > 170) throw new Error('RANGE'); let r = 1; for (let i = 2; i <= a; i++) r *= i; return r; };
  const toNum = a => (big ? Number(a) : a);
  const func = (f, a) => {
    if (big) { if (f === 'abs') return a < 0n ? -a : a; throw NOBIG(); }
    const rad = x => x * Math.PI / 180;
    switch (f) {
      case 'sqrt': if (a < 0) throw new Error('NEGSQRT'); return Math.sqrt(a);
      case 'cbrt': return Math.cbrt(a);
      case 'abs': return Math.abs(a);
      case 'sin': return Math.sin(rad(a));
      case 'cos': return Math.cos(rad(a));
      case 'tan': { if (Math.abs(a % 180) === 90) throw new Error('RANGE'); return Math.tan(rad(a)); }
      case 'log': case 'log10': if (a <= 0) throw new Error('RANGE'); return Math.log10(a);
      case 'ln': if (a <= 0) throw new Error('RANGE'); return Math.log(a);
      case 'exp': return Math.exp(a);
    }
    throw new Error('BAD');
  };
  function expr() {
    let v = term();
    while (isO('+') || isO('-')) { const o = tokens[p++].v; const r = term(); v = o === '+' ? add(v, r) : sub(v, r); }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (isO('*') || isO('/') || isO('mod')) { const o = tokens[p++].v; const r = unary(); v = o === '*' ? mul(v, r) : o === '/' ? div(v, r) : mod(v, r); }
      else if (peek() && (peek().k === 'f' || peek().k === 'c' || peek().k === 'n' || isO('('))) { v = mul(v, unary()); }   // 2(3+4), 2 pi
      else break;
    }
    return v;
  }
  function unary() {
    if (isO('-')) { p++; return neg(unary()); }
    if (isO('+')) { p++; return unary(); }
    return power();
  }
  function power() {
    let b = post();
    if (isO('^')) { p++; const e = unary(); b = pow(b, e); }
    return b;
  }
  function post() {
    let v = primary();
    for (;;) {
      if (isO('!')) { p++; v = fact(v); }
      else if (isO('%')) { p++; if (big) { throw NOBIG(); } v = v / 100; }
      else break;
    }
    return v;
  }
  function primary() {
    const t = tokens[p];
    if (!t) throw new Error('BAD');
    if (t.k === 'n') { p++; return num(t.v); }
    if (t.k === 'c') { p++; if (big) throw NOBIG(); return t.v === 'pi' ? Math.PI : Math.E; }
    if (t.k === 'f') { p++; const a = isO('(') ? primary() : unary(); return func(t.v, a); }
    if (isO('(')) { p++; const v = expr(); if (!isO(')')) throw new Error('BAD'); p++; return v; }
    throw new Error('BAD');
  }
  const v = expr();
  if (p !== tokens.length) throw new Error('BAD');
  return toNum === null ? v : v;
}
function calcFormat(v) {
  if (typeof v === 'bigint') return v.toString();
  if (!isFinite(v)) return null;
  let r = Number(v.toPrecision(12));
  if (Object.is(r, -0)) r = 0;
  if (Math.abs(r) >= 1e21 || (Math.abs(r) < 1e-9 && r !== 0)) return r.toExponential(6).replace(/\.?0+e/, 'e');
  return String(r);
}
function calcSolve(q) {
  const raw = String(q || '');
  if (raw.length > 200) return null;
  const t = calcNormalise(raw);
  if (!t || !/\d|\bpi\b/.test(t)) return null;
  const toks = calcTokens(t);
  if (!toks || !toks.length) return null;
  const hasOp = toks.some(x => x.k === 'f' || (x.k === 'o' && x.v !== '(' && x.v !== ')') || x.k === 'c');
  if (!hasOp) return null;                                       // a lone number is not a sum
  let res;
  try { res = calcEval(toks, true); }
  catch (e) {
    if (e && e.message === 'DIV0') return 'Division by zero is undefined.';
    if (!(e && e.nobig)) return null;
    try { res = calcEval(toks, false); }
    catch (e2) {
      if (e2 && e2.message === 'DIV0') return 'Division by zero is undefined.';
      if (e2 && e2.message === 'NEGSQRT') return 'The square root of a negative number is not a real number.';
      if (e2 && e2.message === 'RANGE') return 'That value is outside what I can calculate.';
      return null;
    }
  }
  const out = calcFormat(res);
  if (out === null) return 'That result is too large or undefined.';
  const shown = raw.trim().replace(/^(?:hey stark[, ]*|stark[, ]*|please\s+|can you\s+|could you\s+|tell me\s+|calculate\s+|compute\s+|solve\s+|evaluate\s+|what(?:'s|’s| is| are)\s+|how much is\s+)+/i, '').replace(/[?!=.\s]+$/g, '');
  const trig = /\b(?:sin|cos|tan)\b/.test(t) ? '  (angles in degrees)' : '';
  return shown + ' = ' + out + trig;
}

/* ---- unit conversion (length, mass, volume, area, speed, time, data, temperature) ---- */
const CONV = {
  length: { m: 1, metre: 1, meter: 1, metres: 1, meters: 1, km: 1000, kilometre: 1000, kilometer: 1000, kilometres: 1000, kilometers: 1000, kms: 1000, cm: .01, centimetre: .01, centimeter: .01, centimetres: .01, centimeters: .01, mm: .001, millimetre: .001, millimeter: .001, millimetres: .001, millimeters: .001,
    mile: 1609.344, miles: 1609.344, mi: 1609.344, yard: .9144, yards: .9144, yd: .9144, foot: .3048, feet: .3048, ft: .3048, inch: .0254, inches: .0254 },
  mass: { kg: 1, kilogram: 1, kilograms: 1, kilo: 1, kilos: 1, g: .001, gram: .001, grams: .001, mg: 1e-6, milligram: 1e-6, milligrams: 1e-6, tonne: 1000, tonnes: 1000, ton: 1000, lb: .45359237, lbs: .45359237, pound: .45359237, pounds: .45359237, oz: .028349523125, ounce: .028349523125, ounces: .028349523125, quintal: 100 },
  volume: { l: 1, litre: 1, liter: 1, litres: 1, liters: 1, ml: .001, millilitre: .001, milliliter: .001, millilitres: .001, milliliters: .001, gallon: 3.785411784, gallons: 3.785411784, gal: 3.785411784, cup: .2365882365, cups: .2365882365 },
  area: { 'sq m': 1, 'square metre': 1, 'square meter': 1, 'square metres': 1, 'square meters': 1, 'sq km': 1e6, 'square kilometre': 1e6, 'square kilometer': 1e6, 'square kilometres': 1e6, 'square kilometers': 1e6, hectare: 1e4, hectares: 1e4, acre: 4046.8564224, acres: 4046.8564224, 'sq ft': .09290304, 'square foot': .09290304, 'square feet': .09290304 },
  speed: { 'km/h': 1, kmh: 1, kph: 1, kmph: 1, mph: 1.609344, 'm/s': 3.6, 'mps': 3.6, knot: 1.852, knots: 1.852 },
  time: { second: 1, seconds: 1, sec: 1, s: 1, minute: 60, minutes: 60, min: 60, mins: 60, hour: 3600, hours: 3600, hr: 3600, hrs: 3600, day: 86400, days: 86400, week: 604800, weeks: 604800 },
  data: { byte: 1, bytes: 1, kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776, kilobyte: 1024, kilobytes: 1024, megabyte: 1048576, megabytes: 1048576, gigabyte: 1073741824, gigabytes: 1073741824, terabyte: 1099511627776, terabytes: 1099511627776 }
};
const TEMP = { c: 'c', celsius: 'c', centigrade: 'c', '°c': 'c', degc: 'c', f: 'f', fahrenheit: 'f', '°f': 'f', degf: 'f', k: 'k', kelvin: 'k' };
function convUnit(u) {
  u = String(u || '').trim().replace(/^(?:degrees?|deg)\s+/, '').replace(/\.$/, '');
  if (TEMP[u]) return { cat: 'temp', id: TEMP[u], name: TEMP[u] === 'c' ? '°C' : TEMP[u] === 'f' ? '°F' : 'K' };
  for (const cat of Object.keys(CONV)) if (u in CONV[cat]) return { cat, id: u, f: CONV[cat][u] };
  return null;
}
function convFmt(v) { let r = Number(v.toPrecision(7)); if (Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-6 && r !== 0)) return r.toExponential(4); return String(r); }
function convSolve(q) {
  let t = String(q || '').toLowerCase().normalize('NFKC').trim().replace(/[?!.]+$/, '');
  t = t.replace(/^(?:hey stark[, ]*|stark[, ]*|please\s+|can you\s+|tell me\s+|what(?:'s|’s| is| are)\s+|convert\s+)+/, '').trim();
  t = calcNumberWords(t).replace(/(\d)\s*,\s*(?=\d{3}(?:\D|$))/g, '$1');
  let m, val, from, to;
  if ((m = /^how many\s+(.+?)\s+(?:are\s+|is\s+)?(?:in|there in)\s+(-?[\d.]+)\s*(.+)$/.exec(t))) { to = m[1]; val = parseFloat(m[2]); from = m[3]; }
  else if ((m = /^(-?[\d.]+)\s*(°?\s*[a-z/ °]+?)\s+(?:to|in|into|as|equals?|=)\s+(°?\s*[a-z/ °]+)$/.exec(t))) { val = parseFloat(m[1]); from = m[2]; to = m[3]; }
  else return null;
  if (!isFinite(val)) return null;
  const a = convUnit(from.replace(/\s+/g, ' ').replace(/^°\s*/, '°')), b = convUnit(to.replace(/\s+/g, ' ').replace(/^°\s*/, '°'));
  if (!a || !b || a.cat !== b.cat) return null;
  let out, fromName = from.trim(), toName = to.trim();
  if (a.cat === 'temp') {
    const c = a.id === 'c' ? val : a.id === 'f' ? (val - 32) * 5 / 9 : val - 273.15;
    out = b.id === 'c' ? c : b.id === 'f' ? c * 9 / 5 + 32 : c + 273.15;
    fromName = a.name; toName = b.name;
    return val + ' ' + fromName + ' = ' + convFmt(out) + ' ' + toName;
  }
  out = val * a.f / b.f;
  return val + ' ' + fromName + ' = ' + convFmt(out) + ' ' + toName;
}
function starkMathAnswer(q) {
  try { return convSolve(q) || calcSolve(q); } catch (_) { return null; }
}
// Put the calculator in front of every answer path (normal chat, Live Search, offline).
(function () {
  const wrap = name => {
    const orig = (typeof window[name] === 'function') ? window[name] : null;
    if (!orig) return;
    window[name] = async function (q) {
      const m = starkMathAnswer(q);
      if (m) return m;
      try {   // greetings offline: a friendly answer instead of a random stored fact
        if (typeof starkIsOnline === 'function' && !starkIsOnline() && /^(?:hi|hello|hey|hey stark|hello stark|hi stark|good (?:morning|afternoon|evening|night)|thanks|thank you|thank you stark|ok|okay)[!. ]*$/i.test(String(q || '').trim()))
          return 'Hello! I’m offline right now, but I can still do maths and unit conversions exactly, answer from my built-in knowledge, and run your tasks, schedule and notes.';
      } catch (_) {}
      return orig.apply(this, arguments);
    };
  };
  try { wrap('askOpenAI'); wrap('askTavily'); } catch (_) {}
})();
