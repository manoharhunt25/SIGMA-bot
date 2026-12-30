// References the group drops: Naruto, Fairy Tail and Tollywood. When a message (or the chat around it) names one,
// its one-line explanation goes into the prompt, so the bot gets the reference and can answer in the same universe.
// No AI call: plain word matching. Add entries freely: [pattern words separated by |, what it means].

const NARUTO = [
  ["naruto|uzumaki|dattebayo|talk no jutsu", "Naruto Uzumaki: loud orange ninja, dreams of being Hokage, never gives up, eats ramen at Ichiraku, wins fights by talking ('talk no jutsu')."],
  ["hokage", "Hokage: the leader of the Hidden Leaf village (Konoha); Naruto's lifelong dream."],
  ["sasuke|uchiha", "Sasuke Uchiha: Naruto's brooding rival and best friend; left the village for revenge, and Naruto spent years chasing him back ('Sasuke retrieval')."],
  ["itachi", "Itachi Uchiha: Sasuke's brother; wiped out his clan on orders to save the village, took the blame. Fans: 'Itachi did nothing wrong'. Forehead poke: 'Forgive me, maybe next time'."],
  ["kakashi", "Kakashi: Team 7's sensei, always hours late with silly excuses ('got lost on the road of life'), reads his little orange book, copies moves with his Sharingan."],
  ["sharingan|mangekyo|rinnegan|byakugan", "Sharingan / Mangekyo / Rinnegan / Byakugan: the special eyes of Naruto; 'activating Sharingan' = seeing through someone or copying them."],
  ["rasengan|chidori|kage bunshin|shadow clone", "Rasengan (Naruto's spinning ball), Chidori (Sasuke's lightning), Shadow Clones (Naruto making hundreds of copies of himself)."],
  ["jiraiya|pervy sage|ero sennin", "Jiraiya: Naruto's mentor, the goofy 'Pervy Sage' author; his death is the saddest moment in the series."],
  ["rock lee|might guy|guy sensei|eight gates", "Rock Lee and Guy Sensei: green jumpsuits, 'power of youth', no talent but insane hard work, opening the Eight Gates."],
  ["gaara", "Gaara: sand ninja who was lonely and scary as a kid, later became Kazekage; the 'love' tattoo on his forehead."],
  ["nagato|shinra tensei|almighty push|feel pain|know pain", "Pain (Nagato): 'Feel pain, know pain'; flattened the whole village with Shinra Tensei (Almighty Push)."],
  ["madara", "Madara Uchiha: legendary villain; 'Wake up to reality, nothing ever goes as planned in this world'."],
  ["obito|tobi", "Obito: the goofy masked 'Tobi is a good boy' who turned out to be the big villain after losing Rin."],
  ["kurama|nine tails|nine-tails|kyuubi", "Kurama, the Nine-Tails: the giant fox sealed inside Naruto; grumpy, later his best partner."],
  ["orochimaru", "Orochimaru: creepy snake ninja always trying to steal a younger body."],
  ["akatsuki", "Akatsuki: the villains in black cloaks with red clouds, each hunting the tailed beasts."],
  ["hinata", "Hinata Hyuga: shy girl who loved Naruto quietly for years and finally married him."],
  ["shikamaru|what a drag", "Shikamaru: lazy genius strategist, 'What a drag', smartest guy who'd rather watch clouds."],
  ["tsunade", "Tsunade: the fifth Hokage, super strong, legendary for gambling and always losing ('the Legendary Sucker')."],
  ["minato|yellow flash", "Minato: the Fourth Hokage, Naruto's dad, the fastest ninja ever (Yellow Flash)."],
  ["neji", "Neji Hyuga: obsessed with 'fate' until Naruto beat that idea out of him."],
  ["boruto", "Boruto: the sequel with Naruto's son; old fans love to complain about it."],
  ["chunin exam", "Chunin exams: the brutal ninja promotion exam arc; used for any terrible exam."],
  ["konoha|hidden leaf|will of fire", "Konoha, the Hidden Leaf village, and its 'Will of Fire': protecting your people like family."],
];

const FAIRY_TAIL = [
  ["fairy tail", "Fairy Tail: a rowdy wizard guild that wins every fight with the power of friendship ('nakama'); the guild brawls constantly but protects its own."],
  ["natsu|salamander|all fired up", "Natsu Dragneel: Fire Dragon Slayer, 'I'm all fired up!', eats fire, gets motion sick on any vehicle, punches first and thinks never."],
  ["aye sir|happy the cat", "Happy: Natsu's blue flying cat, 'Aye sir!', loves fish, trolls Lucy."],
  ["lucy kick|lucy heartfilia|celestial keys?", "Lucy Heartfilia: celestial wizard with golden keys, always broke and stressed about rent, famous 'Lucy Kick'."],
  ["gray fullbuster|gray-sama|gray sama", "Gray Fullbuster: ice wizard who keeps losing his clothes without noticing; eternal rival of Natsu."],
  ["erza|titania|requip|strawberry cake", "Erza Scarlet (Titania): the strongest, scariest woman in the guild, switches armour (requip), soft only for strawberry cake."],
  ["juvia", "Juvia: water wizard obsessed with 'Gray-sama', sees every girl as a love rival."],
  ["gajeel|shoo be doo|shoo-be-doo", "Gajeel: Iron Dragon Slayer, eats iron, proud of his terrible 'shoo-be-doo-bop' song."],
  ["wendy marvell", "Wendy: the young Sky Dragon Slayer healer, with her cat Carla."],
  ["makarov|fairy law", "Makarov: the tiny old guild master who turns giant; Fairy Law wipes out everyone he sees as an enemy."],
  ["laxus", "Laxus: Makarov's grandson, lightning Dragon Slayer, went from arrogant villain to guild protector."],
  ["mirajane|mira jane|satan soul", "Mirajane: the sweet smiling barmaid who is secretly a terrifying demon (Satan Soul)."],
  ["elfman", "Elfman: 'That's what a REAL MAN is!' about everything."],
  ["zeref", "Zeref: the cursed black wizard who kills whatever he cares about."],
  ["acnologia", "Acnologia: the absurdly overpowered black dragon that nobody can beat."],
  ["igneel|dragon slayer", "Dragon Slayers: wizards raised by dragons (Natsu by Igneel); eat their own element."],
  ["grand magic games", "Grand Magic Games: the big guild tournament arc where Fairy Tail comes back from last place."],
  ["nakama|power of friendship", "Nakama / power of friendship: the anime rule that remembering your friends gives you a last-second power-up."],
];

const TOLLYWOOD = [
  ["thaggedhe|thaggede|pushpa", "Pushpa (Allu Arjun): 'Thaggedhe Le' = I won't bow down; beard swipe, shoulder-tilt walk."],
  ["kattappa|katappa|baahubali|bahubali|mahishmathi", "Baahubali (Rajamouli, Prabhas): 'Why did Kattappa kill Baahubali?' = the suspense everyone waited two years for."],
  ["naatu naatu|rrr", "RRR (Rajamouli, NTR and Ram Charan): 'Naatu Naatu' dance that won the Oscar."],
  ["mind block|pandu gaadu|pandu gadu|pokiri", "Pokiri (Mahesh Babu): 'Evadu kodithe dimma tirigi mind block avuddo, aade Pandu gaadu'; 'okkasari commit ayithe...'."],
  ["balayya|nbk|jai balayya|thoda kottu", "Balayya (Balakrishna): over-the-top mass heroism, physics-defying stunts (flying jeeps, stopping trains with a stare), fans chanting 'Jai Balayya'."],
  ["boyapati", "Boyapati Srinu: director of loud, logic-free mass action with flying Sumos and blood-red fights."],
  ["brahmi|brahmanandam|jaffa", "Brahmanandam: the meme god of Telugu internet; a reaction face for every emotion; 'Jaffa' = his affectionate word for a fool."],
  ["megastar|chiranjeevi|boss party", "Megastar Chiranjeevi: 'Boss', legendary dance steps, fans call every comeback 'Boss is back'."],
  ["power star|pawan kalyan|pspk|gabbar singh", "Power Star Pawan Kalyan: cult fan following, unpredictable style; Gabbar Singh: 'Naaku konchem tikkundi, daaniki o lekkundi'."],
  ["mahesh babu|superstar mahesh|ssmb", "Superstar Mahesh Babu: calm, cool face in every situation; Pokiri, Dookudu, Athadu."],
  ["ntr|jr ntr|young tiger", "Young Tiger NTR (Tarak): powerhouse dancer and dialogue delivery; Temper, Simhadri, Devara."],
  ["prabhas|rebel star", "Rebel Star Prabhas: calls everyone 'darling', shy off-screen, slow-motion mass on screen."],
  ["ravi teja|mass maharaja", "Mass Maharaja Ravi Teja: non-stop energy and attitude; Kick, Vikramarkudu ('don't trouble the trouble')."],
  ["allu arjun|stylish star|icon star", "Allu Arjun (Bunny, Stylish/Icon Star): dance and style; Pushpa, Ala Vaikunthapurramuloo."],
  ["ram charan|mega power star|magadheera", "Ram Charan: Magadheera's horse entry and '100 men' fight, RRR's Ram."],
  ["natural star", "Natural Star Nani: relatable everyday hero; Jersey, Bhale Bhale Magadivoy."],
  ["vijay deverakonda|rowdy star|arjun reddy", "Vijay Deverakonda ('Rowdy'): Arjun Reddy's angry heartbroken doctor; Pelli Choopulu."],
  ["rajamouli|jakkanna", "SS Rajamouli (Jakkanna): perfectionist who takes years per film and never misses."],
  ["trivikram|guruji", "Trivikram ('Guruji'): punch dialogues and clever wordplay; Athadu, Khaleja, Ala Vaikunthapurramuloo."],
  ["puri jagannadh", "Puri Jagannadh: heroes with attitude and philosophy one-liners; Pokiri, Idiot, Temper."],
  ["thaman", "Thaman: music director whose BGMs fans joke are loud enough to break theatre speakers."],
  ["devi sri prasad", "DSP (Devi Sri Prasad): music director of mass hits like Pushpa's songs."],
  ["elevation|interval bang|mass scene", "Elevation scene / interval bang: the slow-motion hero moment before intermission that makes the theatre explode."],
  ["jathi ratnalu", "Jathi Ratnalu: three clueless friends in a court case; peak 'three idiots with zero plan' comedy."],
  ["dj tillu|tillu|atluntadi", "DJ Tillu: 'Atluntadi manathoni' swag; Radhika played him completely."],
  ["fan war|fans war", "Fan wars: Telugu hero fans fight online forever; tease every fandom equally, never take a side."],
];

// One plain (non-unicode) pattern per entry, built once: the free plan allows little processor time per message.
const ALL = [...NARUTO, ...FAIRY_TAIL, ...TOLLYWOOD].map(([words, note]) => ({
  re: new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])`, "i"),
  note,
}));
export const REFERENCE_COUNT = ALL.length;

// The references named in the message (first text), then in the chat around it (the rest): two passes, not one per line.
export function findRefs(texts, max = 4) {
  const [now, ...around] = texts.map((t) => String(t || ""));
  const out = [];
  for (const t of [now, around.join("\n")]) {
    if (!t) continue;
    for (const r of ALL) if (out.length < max && !out.includes(r.note) && r.re.test(t)) out.push(r.note);
  }
  return out;
}

export function refsText(texts) {
  const refs = findRefs(texts);
  return refs.length
    ? `REFERENCES IN THIS CHAT (so you get them; play along in the same universe if it fits):\n${refs.map((r) => `- ${r}`).join("\n")}`
    : "";
}
