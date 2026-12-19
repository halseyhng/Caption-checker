/* Caption scoring engine. No libraries, no network, no AI.
   ops: list of steps. op is "=" (match), S (wrong word), D (missing), I (extra).
   r = master word, h = caption word, sev = 2 major, 1 minor, 0 not counted. */
const CapEngine = (() => {
  const FILLERS = new Set("um umm uh uhh uhm er err erm ah hmm mm mhm".split(" "));
  // Words the scoring guide treats as filler, but only when they are EXTRA in the captions.
  const SOFT = new Set("like so and okay ok right just now well actually basically yeah yes".split(" "));
  const SOFT_PAIRS = new Set(["you know", "i mean", "kind of", "sort of"]);
  const FUNC = new Set(
    (
      "a an the this that these those i you he she it we they me him her us them my your his its our their " +
      "is are was were be been being am do does did have has had will would shall should can could may might must " +
      "of in on at to for from by with as into onto about over under up down out off through and or but so if then than because while when where which who whom whose what how " +
      "there here just also very really quite again some any all both each such only own same too now well okay ok right yeah yes like gonna"
    ).split(" "),
  );
  const NEG = new Set("not no never none nothing neither nor without cannot".split(" "));
  const CONTR = {
    "won't": "will not",
    "can't": "can not",
    cannot: "can not",
    "shan't": "shall not",
    gonna: "going to",
    wanna: "want to",
    gotta: "got to",
    "let's": "let us",
    ok: "okay",
    "'cause": "because",
    cos: "because",
  };
  const IS_WORDS = new Set("he she it that there here what where who how when this".split(" "));
  const NUM = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  };
  const SPELL = {
    enrolment: "enrollment",
    endeavour: "endeavor",
    endeavours: "endeavors",
    practise: "practice",
    practised: "practiced",
    practising: "practicing",
    haematoxylin: "hematoxylin",
    fuelled: "fueled",
    sizeable: "sizable",
    grey: "gray",
    programme: "program",
    judgement: "judgment",
    learnt: "learned",
    whilst: "while",
    towards: "toward",
    modelling: "modeling",
    modelled: "modeled",
    labelled: "labeled",
    labelling: "labeling",
    travelling: "traveling",
    defence: "defense",
    tonne: "ton",
    cheque: "check",
    catalogue: "catalog",
    analogue: "analog",
    dialogue: "dialog",
    ageing: "aging",
    fulfil: "fulfill",
    enrol: "enroll",
    sceptical: "skeptical",
    mum: "mom",
    metre: "meter",
    metres: "meters",
    litre: "liter",
    litres: "liters",
    centre: "center",
    centres: "centers",
    fibre: "fiber",
    fibres: "fibers",
    theatre: "theater",
    colour: "color",
    colours: "colors",
    coloured: "colored",
    behaviour: "behavior",
    behaviours: "behaviors",
    favour: "favor",
    favourable: "favorable",
    favourite: "favorite",
    labour: "labor",
    honour: "honor",
    neighbour: "neighbor",
    neighbours: "neighbors",
    humour: "humor",
    tumour: "tumor",
    tumours: "tumors",
    vapour: "vapor",
    oestrogen: "estrogen",
    haemoglobin: "hemoglobin",
    anaemia: "anemia",
    paediatric: "pediatric",
    sulphur: "sulfur",
    sulphate: "sulfate",
    aluminium: "aluminum",
    analyse: "analyze",
    analysed: "analyzed",
    analysing: "analyzing",
    catalyse: "catalyze",
    catalysed: "catalyzed",
  };
  const spell = (w) =>
    SPELL[w] ||
    (/^[a-z]{3,}(is)(e|ed|es|ing|ation|ations)$/.test(w) &&
    !/^(rais|prais|prom|advis|revis|superv|surpris|exerc|compris|disguis|otherw|likew|expert|prec|conc|rais|nois|pois|crui|bru|televis|improv|franch|adver|enterpr|paradis|clockw|prais)/.test(
      w,
    )
      ? w.replace(/is(e|ed|es|ing|ation|ations)$/, "iz$1")
      : w);

  function toSec(t) {
    const m = t.match(/(?:(\d+):)?(\d+):(\d+)[.,](\d+)/);
    return m ? +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, "0").slice(0, 3) / 1000 : 0;
  }
  function parse(text) {
    text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const L = text.split("\n"),
      cues = [];
    let cue = null;
    const T = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/;
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(T);
      if (m) {
        cue = { start: toSec(m[1]), end: toSec(m[2]), text: "" };
        cues.push(cue);
        continue;
      }
      if (/^\s*\d+\s*$/.test(L[i]) && L[i + 1] && T.test(L[i + 1])) continue;
      if (cue) cue.text += (cue.text ? " " : "") + L[i].trim();
    }
    return cues;
  }
  function clean(s) {
    return s
      .replace(/^\s*(?:[A-Z][a-z]+ ){1,3}[A-Z][a-z]+:/, " ")
      .replace(/\[Auto-generated transcript\.[^\]]*\]/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\b(?:FEMALE|MALE|SPEAKER|UNKNOWN|STUDENT|LECTURER|PROFESSOR|INSTRUCTOR)(?:[_ ]?\d+)?\s*:/g, " ")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .replace(/[\u2010-\u2015-]/g, " ")
      .replace(/\.{2,}|\u2026/g, " ")
      .replace(/&/g, " and ")
      .replace(/%/g, " percent ");
  }
  function norm(raw) {
    // one written word -> comparable word(s)
    let w = raw
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "");
    w = w.replace(/(\d),(?=\d{3})/g, "$1").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
    if (CONTR[w]) return CONTR[w].split(" ");
    w = w.replace(/^'+|'+$/g, "");
    if (!w) return [];
    if (CONTR[w]) return CONTR[w].split(" ");
    let m;
    if ((m = w.match(/^(.+)n't$/))) return [m[1], "not"];
    if ((m = w.match(/^(i|you|we|they|he|she|it|that|there|who|what|where|how|this|these|those)'(re|ve|ll|d|m)$/)))
      return [m[1], { re: "are", ve: "have", ll: "will", d: "would", m: "am" }[m[2]]];
    if ((m = w.match(/^(.+)'s$/)) && IS_WORDS.has(m[1])) return [m[1], "is"];
    w = w.replace(/'/g, "");
    if (w in NUM) return [String(NUM[w])];
    const parts = w.split(/[^a-z0-9.]+/).filter(Boolean);
    return parts.map((p) => spell(p.replace(/^\.+|\.+$/g, "").replace(/(?<=[a-z])\.(?=[a-z])/g, ""))).filter(Boolean);
  }
  const words = (t) => clean(t).split(/\s+/).filter(Boolean);
  function tokens(text) {
    const out = [];
    parse(text).forEach((c, ci) => {
      const ws = words(c.text);
      ws.forEach((raw, i) => {
        for (const n of norm(raw))
          out.push({ n, raw, c: ci, w: i, w2: i, t: c.start + ((c.end - c.start) * i) / ws.length });
      });
    });
    return out;
  }
  // drop down = dropdown: join a split word when the other file has it joined
  function joinCompounds(a, b) {
    const vocab = new Set(b.map((x) => x.n)),
      pairs = new Set(b.slice(1).map((x, i) => b[i].n + " " + x.n)),
      out = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i],
        y = a[i + 1];
      if (y && (x.n + y.n).length > 3 && vocab.has(x.n + y.n) && !pairs.has(x.n + " " + y.n)) {
        out.push({
          n: x.n + y.n,
          raw: x.w === y.w && x.c === y.c ? x.raw : x.raw + " " + y.raw,
          t: x.t,
          c: x.c,
          w: x.w,
          c2: y.c,
          w2: y.w,
        });
        i++;
      } else out.push(x);
    }
    return out;
  }
  // Exact minimum edit distance alignment over the whole file (not line by line)
  function align(r, h) {
    const n = r.length,
      m = h.length,
      W = m + 1,
      dir = new Uint8Array((n + 1) * W);
    let prev = new Int32Array(W),
      cur = new Int32Array(W);
    // costs x10 so that, between equal alignments, matches on similar words win
    for (let j = 1; j < W; j++) {
      prev[j] = j * 10;
      dir[j] = 2;
    }
    const sim = (a, b) => (a[0] === b[0] ? 0 : 1);
    for (let i = 1; i <= n; i++) {
      cur[0] = i * 10;
      dir[i * W] = 1;
      const a = r[i - 1].n;
      for (let j = 1; j < W; j++) {
        const b = h[j - 1].n;
        const s = prev[j - 1] + (a === b ? 0 : 10),
          d = prev[j] + 10,
          ins = cur[j - 1] + 10;
        let v = s,
          k = 0;
        if (d < v) {
          v = d;
          k = 1;
        }
        if (ins < v) {
          v = ins;
          k = 2;
        }
        if (a !== b && k === 0 && (d === v || ins === v) && sim(a, b)) k = d === v ? 1 : 2;
        cur[j] = v;
        dir[i * W + j] = k;
      }
      [prev, cur] = [cur, prev];
    }
    const ops = [];
    let i = n,
      j = m;
    while (i || j) {
      const k = dir[i * W + j];
      if (i && j && k === 0) {
        ops.push({ op: r[i - 1].n === h[j - 1].n ? "=" : "S", r: r[--i], h: h[--j] });
      } else if (i && (k === 1 || !j)) ops.push({ op: "D", r: r[--i] });
      else ops.push({ op: "I", h: h[--j] });
    }
    return ops.reverse();
  }
  const stem = (w) => {
    let x = w.replace(/ies$/, "y");
    if (x.length > 4) x = x.replace(/(ing|ed|es|ly)$/, "");
    x = x.replace(/s$/, "");
    return x.length > 3 ? x.replace(/e$/, "") : x;
  };
  function classify(ops) {
    const N = (k) => ops[k];
    ops.forEach((o, k) => {
      if (o.op === "=") return;
      if (o.op === "I") {
        const w = o.h.n,
          p = N(k - 1),
          q = N(k + 1),
          pw = p && p.h && p.h.n,
          qw = q && q.h && q.h.n;
        if (
          FILLERS.has(w) ||
          SOFT.has(w) ||
          (SOFT_PAIRS.has(w + " " + qw) && q.op === "I") ||
          (SOFT_PAIRS.has(pw + " " + w) && p.op === "I")
        ) {
          o.cls = "filler";
          o.sev = 1;
          return;
        }
        // repeated speech: the same word appears within the next or previous 4 caption words
        let rep = false;
        for (let d = 1, c = 0; c < 4 && k + d < ops.length; d++) {
          const x = ops[k + d];
          if (x.h) {
            c++;
            if (x.h.n === w) rep = true;
          }
        }
        for (let d = 1, c = 0; c < 4 && k - d >= 0; d++) {
          const x = ops[k - d];
          if (x.h) {
            c++;
            if (x.h.n === w) rep = true;
          }
        }
        if (rep) {
          o.cls = "repeat";
          o.sev = 1;
          return;
        }
        // Extra words are minor, unless they add "not" or a number
        o.cls = "word";
        o.sev = NEG.has(w) || /\d/.test(w) ? 2 : 1;
        return;
      }
      o.cls = "word";
      if (o.op === "D") {
        const w = o.r.n;
        o.sev = NEG.has(w) || /\d/.test(w) ? 2 : FUNC.has(w) ? 1 : 2;
        const p = N(k - 1),
          q = N(k + 1);
        if (
          FILLERS.has(w) ||
          SOFT.has(w) ||
          (q && q.op === "D" && SOFT_PAIRS.has(w + " " + q.r.n)) ||
          (p && p.op === "D" && SOFT_PAIRS.has(p.r.n + " " + w))
        )
          o.sev = 1;
        return;
      }
      const a = o.r.n,
        b = o.h.n;
      if (NEG.has(a) || NEG.has(b) || /\d/.test(a + b)) o.sev = 2;
      else if (FUNC.has(a) && FUNC.has(b)) o.sev = 1;
      else if (stem(a) === stem(b) && a.length > 2 && a + "e" !== b && b + "e" !== a) o.sev = 1;
      else o.sev = 2;
    });
  }
  function score(refText, hypText) {
    let r = tokens(refText),
      h = tokens(hypText);
    const r2 = joinCompounds(r, h),
      h2 = joinCompounds(h, r);
    const ops = align(r2, h2);
    classify(ops);
    return summarise(ops, r.length);
  }
  function summarise(ops, N) {
    const c = { S: 0, D: 0, I: 0, filler: 0, repeat: 0, major: 0, minor: 0 };
    let wt = 0,
      word = 0,
      wordMajor = 0;
    for (const o of ops) {
      if (o.op === "=") continue;
      if (o.sev === 0) continue;
      c[o.op]++;
      wt += o.sev;
      o.sev === 2 ? c.major++ : c.minor++;
      if (o.cls === "word") {
        word++;
        if (o.sev === 2) wordMajor++;
      } else c[o.cls]++;
    }
    const e = c.S + c.D + c.I;
    return {
      ops,
      N,
      ...c,
      errors: e,
      wer: (100 * e) / N,
      wwer: (100 * wt) / N,
      wordWer: (100 * word) / N,
      wordErrors: word,
      majorRate: (100 * wordMajor) / N,
      wordMajor,
    };
  }

  /* Places where every service agrees with the others but not with the master: likely master mistakes */
  function masterDoubts(results) {
    // [{ops}] for one video, 2+ services
    if (results.length < 2) return [];
    const maps = results.map((r) => {
      const m = new Map();
      let i = 0;
      for (const o of r.ops) {
        if (o.r) {
          if (o.op !== "=") m.set(i, o);
          i++;
        } else if (o.cls === "word") {
          m.set("i" + i + o.h.n, o);
        }
      }
      return m;
    });
    const out = [];
    for (const [k, o] of maps[0]) {
      if (maps.every((m) => m.has(k) && m.get(k).op === o.op && (o.op === "D" || m.get(k).h.n === o.h.n))) out.push(o);
    }
    return out;
  }
  return { masterDoubts, parse, tokens, joinCompounds, align, classify, score, summarise, FILLERS };
})();
if (typeof module !== "undefined") module.exports = CapEngine;
