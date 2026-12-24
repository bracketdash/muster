// The computer players: they finish a game they can, agree with a full search, and each level beats the one below.
"use strict";
const { check, eq, section, done } = require("./check.js").suite();
const M = require("../muster.js");
const A = require("../ai.js");

let seed = 11;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const square = (n) => M.makeMap(n, n, M.shape("square", n, n));
const state = (map, pieces, players = 2) => {
  const s = { ...M.newGame(map, players), left: new Array(players).fill(0) };
  for (const [at, player, size] of pieces) s.board[at] = M.piece(player, size);
  return s;
};

section("choices", () => {
  const map = square(5);
  const s = state(map, [[0, 0, 2], [2, 1, 1], [24, 0, 1]]);
  for (const level of ["low", "medium", "high"]) eq(`${level} takes the last piece`, A.choose(map, s, level, random), { type: "move", at: 0, to: 2 });
  // P1's medium stands beside a large: it has to go, or grow.
  const t = state(map, [[12, 0, 2], [13, 1, 3], [0, 0, 1], [4, 1, 1]]);
  const m = A.choose(map, t, "high", random);
  check("high doesn't leave a medium to be taken for nothing", m.at === 12 || m.to === 13, m);
  let bad = 0;
  for (let g = 0; g < 12; g++) {
    let x = M.newGame(map, 2 + (g % 5));
    for (let k = 0; k < 40 && !x.over; k++) {
      const move = A.choose(map, x, ["low", "medium"][k % 2], random);
      if (!M.getMoves(map, x).some((y) => y.type === move.type && y.at === move.at && y.to === move.to)) bad++;
      x = M.play(map, x, move, random() < 0.5);
    }
  }
  eq("every choice is a legal move", bad, 0);
});

section("search", () => {
  // Every move and every reply, with no list cut short, written plainly.
  const map = square(4);
  const mean = (x, m, f) => {
    if (!M.needsDice(x, m)) return f(M.play(map, x, m, true));
    const a = f(M.play(map, x, m, true)), b = f(M.play(map, x, m, false));
    return a.map((v, i) => (v + b[i]) / 2);
  };
  const plain = (x, depth) => {
    if (x.over || !depth) return A.strengths(map, x);
    let best = null;
    for (const m of M.getMoves(map, x)) {
      const all = mean(x, m, (y) => plain(y, depth - 1));
      if (!best || A.worth(all, x.turn) > A.worth(best, x.turn) + 1e-12) best = all;
    }
    return best;
  };
  // Losing patience changes what it picks on purpose, so leave that out here.
  const { dare } = A.TUNE;
  A.TUNE.dare = 0;
  let wrong = 0;
  for (let g = 0; g < 25; g++) {
    const players = 2 + (g % 2);
    let x = M.newGame(map, players);
    for (let k = 0; k < 12 + g && !x.over; k++) { const l = M.getMoves(map, x); x = M.play(map, x, l[Math.floor(random() * l.length)], random() < 0.5); }
    if (x.over || M.placing(x)) continue;
    const best = Math.max(...M.getMoves(map, x).map((m) => A.worth(mean(x, m, (y) => plain(y, 1)), x.turn)));
    const got = A.choose(map, x, { widths: [999], slip: 0 }, random);
    if (Math.abs(A.worth(mean(x, got, (y) => plain(y, 1)), x.turn) - best) > 1e-9) wrong++;
  }
  A.TUNE.dare = dare;
  eq("agrees with a full search", wrong, 0);
});

section("levels", () => {
  const map = square(6);
  const match = (up, down, games) => {
    let won = 0;
    for (let g = 0; g < games; g++) {
      let s = M.newGame(map, 2);
      for (let k = 0; k < 400 && !s.over; k++) { const m = A.choose(map, s, (s.turn + g) % 2 ? down : up, random); s = M.play(map, s, m, random() < 0.5); }
      if (s.over && (s.winner + g) % 2 === 0) won++;
    }
    return won;
  };
  // Every game has to end by itself, however evenly matched the armies are.
  let unfinished = 0;
  for (let g = 0; g < 20; g++) {
    const n = 2 + (g % 3), board = square(5 + (g % 3));
    let s = M.newGame(board, n), k = 0;
    while (!s.over && k++ < 600) { const m = A.choose(board, s, g % 2 ? "medium" : "low", random); s = M.play(board, s, m, random() < 0.5); }
    if (!s.over) unfinished++;
  }
  eq("evenly matched armies finish their games", unfinished, 0);
  // Two full armies with nothing to gain: sooner or later someone attacks.
  const wall = M.makeMap(4, 1, [true, true, true, true]);
  let s = state(wall, [[0, 0, 3], [1, 0, 3], [2, 1, 3], [3, 1, 3]]), k = 0;
  while (!s.over && !s.lost.some(Boolean) && k++ < 400) s = M.play(wall, s, A.choose(wall, s, "high", random), random() < 0.5);
  check("a standoff doesn't last", s.lost.some(Boolean), k);
  const a = match("medium", "low", 40);
  check("Mid beats Low", a >= 34, a + " of 40");
  const b = match("high", "medium", 8);
  check("High beats Mid", b >= 5, b + " of 8");
});
done();
