/* Friend chat filter (js/chat.js). Runs on every message twice: before it's sent, and again when it's shown,
   so a message that got past the first check (an old launcher, or someone writing to Firestore by hand) is still
   cleaned on screen. Returns {text, hit}: the cleaned text, and whether anything was changed.

   - Bad words are covered with stars. Catches c4p1t4ls, l33t letters (@ for a, 0 for o, $ for s...),
     stretched words (sooo) and spaced out ones (s p a c e d). The list is ROT13 so it isn't readable at a glance:
     words starting with "*" are caught inside longer words too, the rest only as whole words (plus s, es, ed, ing, er).
     Decode a word with rot13() below to check it, and encode a new one the same way.
   - Links are replaced with "[link removed]" when LINKS is false. A plain server address (play.example.net,
     wss://...) stays, since that's how friends share servers.
   - Email addresses and phone numbers are replaced with "[hidden]", so kids don't share them by accident. */
(function () {
  if (window.EAG_CHATFILTER) return;
  const LINKS = false;
  const rot13 = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
  const LIST = ("*shpx *shx *spx *cuhpx *fuvg *ovgpu *phag *avttre *avttn *avtn *snttbg *sntbg *juber *zbgures *cbea *qvyqb *wvmm *chffl *cravf " +
    "*intvan *encvfg *fyhg *ergneq *gjng *jnax *nffubyr *nefrubyr *obyybpx *onfgneq *pbpx *qvpx *ubeal *obbo *anmv *xvxr *genaal *znfgheo " +
    "*oybjwbo *unaqwbo *gvggvrf *betnfz nff nefr snt sntf qlxr phz phzzvat gvg gvgf frk frkl ahqr ahqrm encr encvat xlf fgsh jgs cvff " +
    "fcvp puvax pbba ubzb ubr cevpx zvys uragnv oqfz gubg").split(" ").map(w => w.replace(/[a-z]+/, rot13));
  /* ordinary words that contain a "*" word */
  const OK = new Set(["cocktail", "cocktails", "peacock", "peacocks", "cockatoo", "cockroach", "cockpit", "hitchcock", "hancock", "dickens", "dickinson",
    "scunthorpe", "shitake", "shiitake", "fukushima", "pussycat", "retardant", "assassin", "bassist", "cocky"]);
  /* "boob" becomes /b+oo+b+/: stretched letters still match, but a shorter word (bob) doesn't */
  const pat = w => w.replace(/(.)\1*/g, m => m + "+");
  const INSIDE = new RegExp(LIST.filter(w => w[0] === "*").map(w => pat(w.slice(1))).join("|"));
  const WHOLE = new RegExp("^(?:" + LIST.filter(w => w[0] !== "*").map(pat).join("|") + ")(?:s|es|ed|ing|er|ers)?$");
  const LEET = {"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "i", "+": "t", "€": "e"};
  /* same length as the input, so positions line up with the original text */
  const norm = s => Array.from(s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), c => LEET[c] || c).join("");
  const bad = word => !!word && !OK.has(word) && (WHOLE.test(word) || INSIDE.test(word));
  function words(text){
    const n = norm(text);
    if (n.length !== text.length) return {text, hit: false};   /* letters that change length when lowercased: skip the word check */
    const out = text.split(""), tokens = [], re = /[a-z0-9@$!|+€]+/g;
    let m, hit = false;
    while ((m = re.exec(n))){
      let e = m.index + m[0].length; while (e > m.index + 1 && /[!|]/.test(text[e - 1])) e--;   /* "hi!" ends in punctuation, not an i */
      const w = n.slice(m.index, e);
      tokens.push({s: m.index, e, w: /[a-z]/.test(w) ? w : ""});
    }
    const star = (s, e) => { for (let i = s; i < e; i++) if (/\S/.test(out[i])) out[i] = "*"; hit = true; };
    for (const t of tokens) if (t.w && bad(t.w.replace(/[^a-z]/g, ""))) star(t.s, t.e);
    /* s p e l l e d  o u t: 3 or more one-letter pieces in a row */
    for (let i = 0; i < tokens.length;){
      let j = i; while (j < tokens.length && tokens[j].e - tokens[j].s === 1 && (j === i || tokens[j].s - tokens[j - 1].e <= 3)) j++;
      if (j - i >= 3){
        const joined = tokens.slice(i, j).map(t => n.slice(t.s, t.e)).join("");
        if (bad(joined)) star(tokens[i].s, tokens[j - 1].e);
        i = j;
      } else i++;
    }
    /* phrases */
    const PHRASES = /\bk+i+l+ +(?:yo?u?r+ *se+l+f+|u+r+ *se+l+f+)\b/g;
    while ((m = PHRASES.exec(n))) star(m.index, m.index + m[0].length);
    return {text: out.join(""), hit};
  }
  function clean(text){
    let t = String(text || ""), hit = false;
    const sub = (re, rep) => { t = t.replace(re, () => { hit = true; return rep; }); };
    sub(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[hidden]");
    t = t.replace(/(?<![\w.])\+?\d[\d\s()-]{5,}\d(?![\w.])/g, m => { const d = m.replace(/\D/g, "").length;
      return d >= 10 || d >= 7 && /[\s()-]/.test(m) ? (hit = true, "[hidden]") : m; });
    if (!LINKS){
      sub(/\b(?:https?:\/\/|www\.)\S+/gi, "[link removed]");
      sub(/\b(?:discord(?:app)?\.(?:gg|com\/invite)|bit\.ly|tinyurl\.com|t\.me|goo\.gl|cutt\.ly)\S*/gi, "[link removed]");
      sub(/(?<![\w/:.@-])[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s]*/gi, "[link removed]");
    }
    const w = words(t);
    return {text: w.text, hit: hit || w.hit};
  }
  window.EAG_CHATFILTER = {clean, rot13, LINKS};
})();
