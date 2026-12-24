/* Muster: the page. The rules are in muster.js and the computer players in ai.js. */
(function () {
  "use strict";
  const M = Muster;
  const AI = MusterAI;
  const $ = (id) => document.getElementById(id);
  const KEY = "muster";
  const KEEP = 60; // positions kept for Undo and the list of what happened
  const NAMES = ["Blue", "Red", "Yellow", "Green", "Purple", "Gray"];
  const LEVEL = { low: "Low", medium: "Mid", high: "High" };
  const rate = () => window.AnimationSpeed?.rate() ?? 1;
  const { ownerOf, sizeOf } = M;

  /* ---------- what's going on ----------
     app.game is { cols, rows, land, steps }. Each step is { s, note, move, dice }: a position, and the move that
     led to it, in words too. The first is the start of the game (or the oldest one kept). */
  const fresh = () => ({ screen: "setup", players: 2, seats: ["manual", "medium", "medium", "medium", "medium", "medium"], shape: "square", cols: 6, rows: 6, land: M.shape("square", 6, 6), sized: false, game: null });
  const app = Object.assign(fresh(), Playset.store.read(KEY, {}));
  let map = null;
  let picked = -1; // the piece chosen
  let mode = "move"; // what tapping a square does with it: move or split
  let armed = -1; // a battle that needs the dice asks for a second tap
  let advice = null; // the move a Hint found
  let timer = null; // the computer's next move
  const save = () => Playset.store.write(KEY, app);

  const step = () => app.game.steps[app.game.steps.length - 1];
  const now = () => step().s;
  const isAi = (p) => app.seats[p] !== "manual";
  const myTurn = () => !now().over && !isAi(now().turn);
  const SIDE = [0, 0, 6, 6, 7, 8, 8]; // a good size of board for each number of players
  const cap = (n) => n + (n === 1 ? " square" : " squares");

  /* ---------- drawing pieces ---------- */

  // Around the middle of a 40 by 40 square, one shape for each army.
  const BODY = [
    '<circle r="17" />',
    '<rect x="-15.5" y="-15.5" width="31" height="31" rx="4" />',
    '<path d="M0-18.5L18.5 0 0 18.5-18.5 0z" />',
    '<path d="M-9.5-16.5h19L19 0 9.5 16.5h-19L-19 0z" />',
    '<path d="M-16-14Q0-20 16-14V1Q16 13 0 18.5-16 13-16 1z" />',
    '<path d="M-7-18H7V-7H18V7H7V18H-7V7H-18V-7H-7z" />',
  ];
  const SCALE = [0, 0.54, 0.77, 1];
  const PIPS = [[], [[0, 0]], [[-4.6, 0], [4.6, 0]], [[-5, 3.6], [5, 3.6], [0, -5]]];
  const pieceSvg = (v) => `<svg class="pc army-${ownerOf(v)}" viewBox="-20 -20 40 40" aria-hidden="true"><g class="body" transform="scale(${SCALE[sizeOf(v)]})">${BODY[ownerOf(v)]}</g><g class="pips">${PIPS[sizeOf(v)].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${sizeOf(v) === 1 ? 2.6 : 3}" />`).join("")}</g></svg>`;

  /* ---------- setting up ---------- */

  const shapeCtl = Playset.choice($("shapes"), {
    label: "Shape of the board", value: app.shape,
    options: [{ id: "square", name: "Full" }, { id: "cross", name: "Cross" }, { id: "ring", name: "Ring" }, { id: "wild", name: "Wild" }],
    onPick: (id) => { app.shape = id; cut(); },
  });
  const playersCtl = Playset.choice($("players"), {
    label: "How many players", value: app.players, options: [2, 3, 4, 5, 6].map((n) => ({ id: n, name: String(n) })),
    onPick: (n) => {
      app.players = n;
      makeSeats();
      if (!app.sized && app.cols !== SIDE[n]) { app.cols = app.rows = SIDE[n]; cut(); } // until they've made a board of their own
      else { save(); renderSetup(); }
    },
  });
  /** Cut the board to the shape chosen. */
  function cut() {
    app.land = M.shape(app.shape, app.cols, app.rows);
    save();
    renderSetup();
  }

  function draw(el, cols, count) {
    el.style.setProperty("--cols", cols);
    el.parentNode.style.setProperty("--cols", cols);
    if (el.children.length !== count) el.innerHTML = Array.from({ length: count }, (_, i) => `<button type="button" class="sq" data-i="${i}"></button>`).join("");
    return [...el.children];
  }
  const where = (i, cols) => `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;

  function renderSetup() {
    const { cols, rows, land, players } = app;
    draw($("plan"), cols, cols * rows).forEach((b, i) => {
      b.classList.toggle("is-void", !land[i]);
      b.setAttribute("aria-pressed", land[i]);
      b.setAttribute("aria-label", where(i, cols));
    });
    planKeys.keep();
    $("cols").textContent = cols;
    $("rows").textContent = rows;
    for (const b of document.querySelectorAll("[data-size]")) {
      const n = app[b.dataset.size] + +b.dataset.by;
      b.disabled = n < M.MIN_SIDE || n > M.MAX_SIDE;
    }
    $("another").hidden = app.shape !== "wild";
    const wrong = M.problem(cols, rows, land, players);
    $("plan-hint").innerHTML = wrong ? `<b class="bad">${wrong}</b>` : `${cap(land.filter(Boolean).length)}. Tap one to take it out or put it back.`;
    $("start").disabled = !!wrong;
    $("resume").hidden = !app.game;
    placeSeats();
  }
  const planKeys = Playset.grid.keys($("plan"), { cells: () => $("plan").children, cols: () => app.cols });
  $("plan").addEventListener("click", (e) => {
    const b = e.target.closest(".sq");
    if (!b) return;
    app.land[+b.dataset.i] = !app.land[+b.dataset.i];
    app.sized = true;
    save();
    renderSetup();
  });
  for (const b of document.querySelectorAll("[data-size]"))
    b.addEventListener("click", () => {
      app[b.dataset.size] += +b.dataset.by;
      app.sized = true;
      cut();
    });
  $("another").addEventListener("click", cut);

  /* Who plays: one row for each army. It moves to whichever screen is showing. */
  const seatBox = $("seats");
  function makeSeats() {
    const el = document.createElement("div"); // a new one each time, so old listeners go with the old one
    seatBox.replaceChildren(el);
    Playset.seats(el, { sides: NAMES.slice(0, app.players).map((name) => ({ name })), value: app.seats, onPick: (p, id) => { app.seats[p] = id; seated(); } });
  }
  const placeSeats = () => document.querySelector(`.who[data-screen="${app.screen}"]`).append(seatBox);
  function seated() {
    save();
    if (app.screen === "setup") return;
    stop();
    drop();
    render();
    next();
  }

  $("start").addEventListener("click", () => {
    const { cols, rows, land, players } = app;
    begin({ cols, rows, land: land.slice(), players });
  });
  function begin({ cols, rows, land, players }) {
    stop();
    map = M.makeMap(cols, rows, land);
    const s = M.newGame(map, players, Math.floor(Math.random() * players));
    app.game = { cols, rows, land, steps: [{ s, note: `${NAMES[s.turn]} goes first.`, move: null, dice: false }] };
    show("game");
  }
  $("resume").addEventListener("click", () => show("game"));

  /* ---------- the game ---------- */

  const boardKeys = Playset.grid.keys($("board"), { cells: () => $("board").children, cols: () => app.game.cols });
  function drop() {
    picked = armed = -1;
    mode = "move";
    advice = null;
  }

  /** What each square would do if it's tapped now: { [square]: move }. */
  function targets() {
    const s = now();
    const out = {};
    if (!myTurn()) return out;
    const moves = M.getMoves(map, s);
    if (M.placing(s)) for (const m of moves) out[m.to] = m;
    else if (picked < 0) { for (const m of moves) if (m.type === "raise") out[m.to] = m; } else for (const m of moves) if (m.at === picked && m.type === mode) out[m.to] = m;
    return out;
  }

  function render() {
    const s = now();
    const { cols, land } = app.game;
    const can = targets();
    const mine = myTurn();
    const last = step().move;
    draw($("board"), cols, land.length).forEach((b, i) => {
      const v = s.board[i];
      const m = can[i];
      const foe = m && v;
      const dice = m && M.needsDice(s, m);
      const own = mine && v && ownerOf(v) === s.turn && !M.placing(s);
      const lit = advice && (advice.at === i || advice.to === i);
      b.className = `sq${land[i] ? "" : " is-void"}${m && (m.type === "raise" || m.type === "place") ? ` is-raise army-${s.turn}` : m && !foe ? " is-go" : ""}${foe ? " is-foe" : ""}${armed === i ? " is-armed" : ""}${own ? " is-mine" : ""}${picked === i ? " is-picked" : ""}${lit ? " is-advice" : ""}${last && (last.at === i || last.to === i) ? " is-last" : ""}`;
      b.disabled = !land[i];
      // The piece and its label apart: a piece that's still sliding in has to stay the same element.
      if (b.dataset.v !== String(v)) { b.innerHTML = v ? pieceSvg(v) : ""; b.dataset.v = v; }
      const odds = b.querySelector(".odds");
      const label = foe ? `<span class="odds">${dice ? "Roll" : "Wins"}</span>` : "";
      if ((odds?.outerHTML ?? "") !== label) { odds?.remove(); b.insertAdjacentHTML("beforeend", label); }
      if (own) b.setAttribute("aria-pressed", picked === i);
      else b.removeAttribute("aria-pressed");
      const say = !m ? "" : m.type === "place" ? "Place here." : m.type === "raise" ? "Raise a small here." : m.type === "split" ? "Split to here." : foe ? (dice ? "Attack: a roll of the dice." : "Attack: sure to win.") : "Move here.";
      b.setAttribute("aria-label", `${where(i, cols)}: ${v ? `${NAMES[ownerOf(v)]} ${M.SIZES[sizeOf(v)]}` : "empty"}. ${say}`.trim());
    });
    boardKeys.keep();

    const who = NAMES[s.turn];
    const ai = !s.over && isAi(s.turn);
    const round = `Round ${s.round}: `;
    $("status").textContent = s.over ? (s.winner === null ? "Nobody can move: a draw" : `${NAMES[s.winner]} wins!`)
      : M.placing(s) ? (ai ? `${who} is placing…` : `${who}: place a small piece (${s.left[s.turn]} left)`) : round + (ai ? `${who} is thinking…` : `${who}’s turn`);

    const grow = growMove();
    const split = splits();
    $("grow").disabled = !grow;
    $("grow").textContent = grow ? `Grow to ${M.SIZES[sizeOf(s.board[picked]) + 1]}` : "Grow";
    $("split").disabled = !split.length;
    $("split").setAttribute("aria-pressed", mode === "split");
    $("grow").parentNode.hidden = s.over || M.placing(s);
    $("undo").disabled = undoTo() < 0;
    $("advice").disabled = !mine;
    $("again").hidden = !s.over;
    renderHint();
    renderArmies();
    $("log").innerHTML = app.game.steps.slice().reverse().map((x) => `<li>${x.note}</li>`).join("");
  }

  const growMove = () => (myTurn() && picked >= 0 ? M.getMoves(map, now()).find((m) => m.type === "grow" && m.at === picked) : null);
  const splits = () => (myTurn() && picked >= 0 ? M.getMoves(map, now()).filter((m) => m.type === "split" && m.at === picked) : []);

  function renderHint(text) {
    const s = now();
    const el = $("hint");
    if (text) return void (el.innerHTML = text);
    const news = step().note;
    if (advice) return void (el.innerHTML = `<b>High would ${tellPlan(advice)}.</b>`);
    if (s.over || !myTurn()) return void (el.innerHTML = news);
    if (M.placing(s)) return void (el.innerHTML = `${news} Tap any empty square.`);
    if (picked < 0) {
      const raise = M.getMoves(map, s).some((m) => m.type === "raise");
      return void (el.innerHTML = `${news} Tap one of your pieces to use it${raise ? ", or a dot to raise a small there" : ""}.`);
    }
    if (armed >= 0) return void (el.innerHTML = `<b>An even fight.</b> You each roll a die, and the loser’s piece is gone. Tap again to attack.`);
    if (mode === "split") return void (el.innerHTML = `Tap where the second ${M.SIZES[sizeOf(s.board[picked]) - 1]} goes.`);
    const size = sizeOf(s.board[picked]);
    const go = Object.values(targets());
    const have = M.countAll(s)[s.turn];
    const out = [`Your ${M.SIZES[size]}.`, go.length ? `Tap a marked square to move there, up to ${cap(M.REACH[size])} away${go.some((m) => s.board[m.to]) ? ", or a ringed piece to attack it" : ""}.` : "It’s blocked in, so it can’t move."];
    if (size < M.LARGE && !growMove()) out.push(`It can’t grow: all ${M.LIMIT[size + 1]} of your ${M.SIZES[size + 1]}s are on the board.`);
    if (size > M.SMALL && have[size - 1] + 2 > M.LIMIT[size - 1]) out.push(`It can’t split: you’d have more than ${M.LIMIT[size - 1]} ${M.SIZES[size - 1]}s.`);
    el.innerHTML = out.join(" ");
  }
  /** A move in words, for "High would …". */
  function tellPlan(m) {
    const s = now();
    const it = m.at === undefined ? "" : M.SIZES[sizeOf(s.board[m.at])];
    if (m.type === "place") return "place a small there";
    if (m.type === "raise") return "raise a small there";
    if (m.type === "grow") return `grow that ${it}`;
    if (m.type === "split") return `split that ${it}`;
    const foe = s.board[m.to];
    return foe ? `attack ${NAMES[ownerOf(foe)]}’s ${M.SIZES[sizeOf(foe)]} with that ${it}` : `move that ${it} there`;
  }

  function renderArmies() {
    const s = now();
    const counts = M.countAll(s);
    const armies = M.armies(s);
    $("armies").innerHTML = `<caption class="ps-sr-only">Pieces on the board</caption><thead><tr><th scope="col">On the board</th><th scope="col">Small</th><th scope="col">Med.</th><th scope="col">Large</th><th scope="col">Lost</th></tr></thead><tbody>${counts.map((c, p) => {
      const out = !M.placing(s) && !armies[p];
      return `<tr class="${out ? "is-out" : ""}${!s.over && s.turn === p ? " is-turn" : ""}"><th scope="row"><span>${pieceSvg(M.piece(p, M.LARGE))}${NAMES[p]}${out ? '<span class="ps-sr-only"> is out</span>' : ""}</span></th>${[1, 2, 3].map((z) => `<td>${c[z]}<small>/${M.LIMIT[z]}</small></td>`).join("")}<td class="lost${!out && s.lost[p] === M.BREAK - 1 ? " is-last-chance" : ""}">${s.lost[p]}<small>/${M.BREAK}</small></td></tr>`;
    }).join("")}</tbody>`;
  }

  /* ---------- playing ---------- */

  const die = (p, n) => `<span class="die army-${p}">${n}</span>`;
  /** What a move did, in a sentence or two. */
  function tell(s, m, rolls, after) {
    const me = NAMES[s.turn];
    const it = m.at === undefined ? "" : M.SIZES[sizeOf(s.board[m.at])];
    const out = [];
    const foe = m.type === "move" && s.board[m.to];
    if (m.type === "place") out.push(`${me} places a small.`);
    else if (m.type === "raise") out.push(`${me} raises a small.`);
    else if (m.type === "grow") out.push(`${me} grows a ${it} into a ${M.SIZES[sizeOf(s.board[m.at]) + 1]}.`);
    else if (m.type === "split") out.push(`${me} splits a ${it} into two ${M.SIZES[sizeOf(s.board[m.at]) - 1]}s.`);
    else if (!foe) out.push(`${me} moves a ${it}.`);
    else {
      const them = ownerOf(foe);
      const its = M.SIZES[sizeOf(foe)];
      if (!rolls) out.push(`${me}’s ${it} takes ${NAMES[them]}’s ${its}.`);
      else {
        const pair = ([a, b]) => `${die(s.turn, a)}<span class="ps-sr-only"> to </span>${die(them, b)}`;
        const [a, b] = rolls[rolls.length - 1];
        out.push(`${me} attacks ${NAMES[them]}, ${it} against ${its}: ${rolls.map(pair).join(" again, ")}. ${a > b ? `${me} wins, and takes the square.` : `${NAMES[them]} holds, and ${me} loses the ${it}.`}`);
      }
      const p = after.lost[them] > s.lost[them] ? them : s.turn;
      const left = M.BREAK - after.lost[p];
      if (!left) out.push(`<b>That’s ${M.BREAK} pieces lost: ${NAMES[p]} breaks, and is out.</b>`);
      else if (!M.armies(after)[p]) out.push(`<b>${NAMES[p]} is out.</b>`);
      else if (left === 1) out.push(`<b>One more loss and ${NAMES[p]} breaks.</b>`);
    }
    for (const p of after.passed) out.push(`${NAMES[p]} has nothing to do, so that turn is skipped.`);
    return out.join(" ");
  }

  function act(m) {
    stop();
    const s = now();
    const rolls = M.needsDice(s, m) ? M.rollOff() : null;
    const won = !rolls || rolls[rolls.length - 1][0] > rolls[rolls.length - 1][1];
    const after = M.play(map, s, m, won);
    app.game.steps.push({ s: after, note: tell(s, m, rolls, after), move: m, dice: !!rolls });
    if (app.game.steps.length > KEEP) app.game.steps.shift();
    drop();
    save();
    render();
    next(animate(s, m, won));
  }

  /** Show what a move did, over a board that's already up to date. Returns how long it takes. */
  function animate(s, m, won) {
    if (Playset.calm()) return 0;
    const r = rate();
    const cells = $("board").children;
    // Squares are drawn in order, so without this a piece going up or left would pass under the ones it crosses.
    const lift = (i, duration) => {
      cells[i].animate([{ zIndex: 4 }, { zIndex: 4 }], { duration });
      return cells[i].querySelector(".pc");
    };
    if (m.type === "place" || m.type === "raise") {
      const duration = 260 / r;
      lift(m.to, duration).animate([{ transform: "scale(0.3)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: 0.7 }, { transform: "none" }], { duration, easing: "ease-out" });
      return duration;
    }
    const size = sizeOf(s.board[m.at]);
    const was = (now) => `scale(${SCALE[size] / SCALE[now]})`; // as big as it was, drawn at the size it is now
    if (m.type === "grow") {
      const duration = 300 / r;
      lift(m.at, duration).animate([{ transform: was(size + 1) }, { transform: "scale(1.15)", offset: 0.6 }, { transform: "none" }], { duration, easing: "ease-out" });
      return duration;
    }

    const way = m.type === "split" ? [m.at, m.to] : M.route(map, s, m.at, m.to);
    const duration = (170 * (way.length - 1) + 90) / r;
    const slide = way.map((i) => ({ transform: `translate(${cells[i].offsetLeft - cells[m.to].offsetLeft}px, ${cells[i].offsetTop - cells[m.to].offsetTop}px)` }));
    if (m.type === "split") {
      lift(m.to, duration).animate(slide, { duration, easing: "ease-out" });
      cells[m.at].querySelector(".pc").animate([{ transform: was(size - 1) }, { transform: "none" }], { duration, easing: "ease-out" });
      return duration;
    }

    let end = duration;
    /** A piece that's leaving waits for the attacker to arrive, then goes. */
    const leave = (pc, delay) => {
      const time = 240 / r;
      end = Math.max(end, delay + time);
      pc.animate([{ transform: "none", opacity: 1 }, { transform: "scale(0.4)", opacity: 0 }], { duration: time, delay, fill: "forwards", easing: "ease-in" }).onfinish = () => pc.remove();
    };
    const go = { duration, easing: "ease-in-out" };
    if (won) {
      lift(m.to, duration).animate(slide, go);
      if (s.board[m.to]) {
        const taken = ghost(s.board[m.to], m.to);
        cells[m.to].prepend(taken); // under the piece that takes it
        Object.assign(taken.style, { left: "2%", top: "2%" });
        leave(taken, duration * 0.8);
      }
    } else {
      const lost = ghost(s.board[m.at], m.to);
      lost.animate(slide, go);
      leave(lost, duration);
    }
    // When an army breaks, the rest of it goes once the battle is over.
    const after = now().board;
    const settled = end;
    s.board.forEach((v, i) => { if (v && !after[i] && i !== m.at && i !== m.to) leave(ghost(v, i), settled); });
    return end;
  }
  /** A piece that's no longer on the board, drawn over a square for as long as it's needed. */
  function ghost(v, at) {
    const cell = $("board").children[at];
    const box = document.createElement("div");
    box.innerHTML = pieceSvg(v);
    const pc = box.firstChild;
    const w = cell.offsetWidth * 0.96;
    pc.classList.add("ghost");
    Object.assign(pc.style, { width: w + "px", height: w + "px", left: cell.offsetLeft + (cell.offsetWidth - w) / 2 + "px", top: cell.offsetTop + (cell.offsetHeight - w) / 2 + "px" });
    $("fx").append(pc);
    return pc;
  }

  /** Stop whatever is still going on: the computer's next move, and a move being shown. */
  function stop() {
    clearTimeout(timer);
    const tray = $("board").parentNode;
    tray.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    tray.querySelectorAll(".ghost").forEach((el) => el.remove());
  }
  /** The computer's turn, if it is, once the last move has been seen. */
  function next(wait = 0) {
    clearTimeout(timer);
    const s = now();
    if (app.screen !== "game" || s.over || !isAi(s.turn)) return;
    timer = setTimeout(() => act(AI.choose(map, now(), app.seats[now().turn])), wait + (step().dice ? 1100 : 420) / rate());
  }

  function tap(i) {
    const s = now();
    if (!myTurn()) return;
    advice = null;
    const m = targets()[i];
    const v = s.board[i];
    if (m) {
      if (M.needsDice(s, m) && armed !== i) {
        armed = i;
        return render();
      }
      return act(m);
    }
    armed = -1;
    if (M.placing(s)) return render();
    if (v && ownerOf(v) === s.turn) {
      picked = picked === i ? -1 : i;
      mode = "move";
      return render();
    }
    const was = picked;
    if (!v) { picked = -1; mode = "move"; }
    render();
    if (v && was >= 0 && M.reach(map, s, was).some((x) => x.to === i)) renderHint(`${NAMES[ownerOf(v)]}’s ${M.SIZES[sizeOf(v)]} is bigger than your ${M.SIZES[sizeOf(s.board[was])]}, so you can’t attack it.`);
  }
  $("board").addEventListener("click", (e) => {
    const b = e.target.closest(".sq");
    if (b) tap(+b.dataset.i);
  });
  $("grow").addEventListener("click", () => {
    const m = growMove();
    if (!m) return;
    act(m);
    settleFocus();
  });
  $("split").addEventListener("click", () => {
    if (!splits().length) return;
    mode = mode === "split" ? "move" : "split";
    armed = -1;
    advice = null;
    render();
  });

  /** Where Undo goes back to: your last choice, but never past a roll of the dice. */
  function undoTo() {
    const { steps } = app.game;
    for (let i = steps.length - 1; i > 0; i--) {
      if (steps[i].dice) return -1;
      if (!isAi(steps[i - 1].s.turn)) return i - 1;
    }
    return -1;
  }
  $("undo").addEventListener("click", () => {
    stop();
    const i = undoTo();
    if (i < 0) return next();
    app.game.steps.length = i + 1;
    drop();
    save();
    render();
    settleFocus();
  });
  $("advice").addEventListener("click", () => {
    if (!myTurn()) return;
    stop();
    drop();
    advice = AI.choose(map, now(), "high");
    render();
  });
  $("again").addEventListener("click", () => {
    const { cols, rows, land } = app.game;
    begin({ cols, rows, land, players: now().left.length });
  });
  Playset.confirm($("leave"), { again: "Leave this game?", when: () => app.screen === "game" && !now().over, onConfirm: () => show("setup") });

  /** If the button that had the keyboard is gone or off, put it on the line that says whose turn it is. */
  function settleFocus() {
    const at = document.activeElement;
    if (!at || at === document.body || at.disabled || !at.offsetParent) $(app.screen === "setup" ? "setup-title" : "status").focus({ preventScroll: true });
  }

  document.addEventListener("keydown", (e) => {
    if (app.screen !== "game" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    const key = e.key.toLowerCase();
    const press = { g: "grow", s: "split", z: "undo", h: "advice" }[key];
    if (press && !$(press).disabled && $(press).offsetParent) $(press).click();
    else if (key === "escape" && (picked >= 0 || advice)) { drop(); render(); }
  });

  /* ---------- the screens ---------- */

  let started = false; // the first screen leaves the keyboard alone
  function show(screen) {
    stop();
    drop();
    app.screen = screen;
    for (const id of ["setup", "game"]) $(id).hidden = id !== screen;
    if (screen === "game") {
      const { cols, rows, land } = app.game;
      map = M.makeMap(cols, rows, land);
      app.players = now().left.length;
      playersCtl.set(app.players);
      makeSeats();
      placeSeats();
      render();
    } else renderSetup();
    save();
    scrollTo(0, 0);
    if (started) settleFocus();
    started = true;
    if (screen === "game") next();
  }

  if (app.game && !app.game.steps?.[0]?.s?.lost) app.game = null; // from before armies could break
  makeSeats();
  try {
    show(app.screen === "game" && app.game ? "game" : "setup");
  } catch (e) {
    // A save that no longer fits: start afresh.
    Object.assign(app, fresh());
    for (const [ctl, value] of [[shapeCtl, app.shape], [playersCtl, app.players]]) ctl.set(value);
    makeSeats();
    show("setup");
  }
  window.MusterApp = { app, act, tap, show, now, begin, map: () => map };
})();
