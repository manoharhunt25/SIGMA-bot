// Stops the bot recycling its own jokes: finds words it has leaned on lately, and spots a new reply
// that is too close to an old one (the caller then asks the AI once more).
const COMMON = new Set(`ante anta anni antha andi andaru aithe ayithe ayindi ayyindi kani kaani kada kadu kaadu kuda kooda chala
chesi chese chesa chestha chesthe chestunna chestunnav cheyyi cheppu cheppi chusi chusthe chudu daani dani danni danki deeni edo ekkada
emaina enduku enti evaru evadu ikkada akkada inka inko ippudu appudu ippati ivala konchem koncham ledu leda ledhu ledante lekunda lanti
laaga laga malli mana manam mari matram mundu naku naaku neeku niku ninnu nannu nenu nuvvu nuvvemo okka okate oka pakka poyi roju sare
undi undhi unna unnav unnadu unta unte untadu vaadu vadu vachi valla veedu yela nahi kyun kaise hain hota karo kuch tera mera toh bhai
that this with have your youre just like what when then than they them from will about been more some only even still here there dont cant
bro brother mawa mama anna annaya`.split(/\s+/));

export function words(text) {
  return [...new Set((String(text).toLowerCase().match(/[a-z]{4,}/g) || []).map((w) => (w.length > 4 ? w.replace(/([^us])s$/, "$1") : w)))].filter((w) => !COMMON.has(w));
}

// Words in 2+ of the bot's last replies, most used first. `allowed`: text whose words are fine to
// reuse (the message being answered, the person's own name).
export function wornOut(botTexts, allowed = "", max = 15, min = 2) {
  const ok = new Set(words(allowed));
  const count = new Map();
  for (const t of botTexts) for (const w of words(t)) if (!ok.has(w)) count.set(w, (count.get(w) || 0) + 1);
  return [...count].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).slice(0, max).map(([w]) => w);
}

export function isRepeat(reply, botTexts, worn) {
  const mine = words(reply);
  if (mine.filter((w) => worn.includes(w)).length >= 2) return true;
  return mine.length >= 4 && botTexts.some((t) => {
    const old = new Set(words(t));
    return mine.filter((w) => old.has(w)).length / mine.length >= 0.5;
  });
}
