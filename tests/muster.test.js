// The rules: what each action does, how far pieces go, battles, limits, and who's next.
"use strict";
const { check, eq, section, done } = require("./check.js").suite();
const M = require("../muster.js");

let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

/** A board from a picture: # for no land, . for empty, a b c for player 0's small, medium, large, A B C for player 1's, x for player 2's small. */
function from(...lines) {
  const cols = lines[0].length;
  const all = lines.join("").split("");
  const map = M.makeMap(cols, lines.length, all.map((c) => c !== "#"));
  const board = all.map((c) => ("abc".includes(c) ? "abc".indexOf(c) + 1 : "ABC".includes(c) ? "ABC".indexOf(c) + 5 : c === "x" ? 9 : 0));
  const left = all.includes("x") ? [0, 0, 0] : [0, 0];
  return [map, { board, turn: 0, first: 0, left, lost: left.slice(), quiet: 0, count: 0, round: 1, passed: [], over: false, winner: null }];
}
const list = (map, s, type, at) => M.getMoves(map, s).filter((m) => m.type === type && (at === undefined || m.at === at)).map((m) => m.to ?? m.at).sort((a, b) => a - b);

section("setup", () => {
  eq("small pieces to start with, for 2 to 6 players", [2, 3, 4, 5, 6].map((n) => M.START[n]), [4, 3, 3, 2, 2]);
  eq("pieces for each player", M.LIMIT.slice(1), [6, 4, 2]);
  const map = M.makeMap(4, 4, M.shape("square", 4, 4));
  let s = M.newGame(map, 3);
  const order = [];
  while (M.placing(s)) { order.push(s.turn); s = M.play(map, s, M.getMoves(map, s)[0]); }
  eq("they take turns placing", order, [0, 1, 2, 0, 1, 2, 0, 1, 2]);
  eq("then the first player acts", [s.turn, M.countAll(s).map((c) => c[1])], [0, [3, 3, 3]]);
  s = M.newGame(map, 3, 2);
  const late = [];
  while (late.length < 12) { late.push(s.turn); s = M.play(map, s, M.getMoves(map, s)[0]); }
  eq("anyone can start", late, [2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1]);
  eq("and a round ends when it's back to them", s.round, 2);
  eq("only on empty squares", M.getMoves(map, M.play(map, M.newGame(map, 2), { type: "place", to: 5 })).some((m) => m.to === 5), false);
});

section("actions", () => {
  let [map, s] = from("a..", "...", "..A");
  eq("raise next to your own, not at a corner", list(map, s, "raise"), [1, 3]);
  eq("…a small piece", M.play(map, s, { type: "raise", to: 1 }).board[1], 1);
  eq("grow one size", M.play(map, s, { type: "grow", at: 0 }).board[0], 2);
  eq("a small can't split", list(map, s, "split"), []);
  [map, s] = from("b..", "...", "..A");
  eq("split a medium into two smalls", M.play(map, s, { type: "split", at: 0, to: 1 }).board.slice(0, 2), [1, 1]);
  [map, s] = from("c..", "...", "..A");
  eq("split a large into two mediums", M.play(map, s, { type: "split", at: 0, to: 3 }).board[3], 2);
  eq("a large can't grow", list(map, s, "grow"), []);
  eq("the other player is next", M.play(map, s, { type: "split", at: 0, to: 3 }).turn, 1);
});

section("limits", () => {
  let [map, s] = from("aaaaaa.", "......A");
  eq("no seventh small", list(map, s, "raise"), []);
  [map, s] = from("abbbb..", "......A");
  eq("no fifth medium", list(map, s, "grow").includes(0), false);
  [map, s] = from("aaaaab.", "......A");
  eq("a medium can't split past six smalls", list(map, s, "split"), []);
  [map, s] = from("aaaab..", "......A");
  check("but it can up to six", list(map, s, "split").length > 0);
  [map, s] = from("bbbc...", "......A");
  eq("a large can't split past four mediums", list(map, s, "split", 3), []);
  [map, s] = from("bcc....", "......A");
  eq("no third large", list(map, s, "grow"), []);
});

section("moving", () => {
  const line = (p) => from(p + "....", "#####", "A####");
  eq("small 3, medium 2, large 1", ["a", "b", "c"].map((p) => list(...line(p), "move").length), [3, 2, 1]);
  let [map, s] = from("a.#", "#.#", "#.A");
  eq("a move can turn", list(map, s, "move"), [1, 4, 7]);
  [map, s] = from("aa..", "####", "...A");
  eq("not through your own", list(map, s, "move", 0), []);
  [map, s] = from("aA..", "####", "....");
  eq("nor through a foe, but into it", list(map, s, "move", 0), [1]);
  [map, s] = from("a..A");
  eq("a battle at the end of a longer move", list(map, s, "move"), [1, 2, 3]);
  eq("the way there", M.route(map, s, 0, 3), [0, 1, 2, 3]);
});

section("battles", () => {
  let [map, s] = from("b.A.A");
  let t = M.play(map, s, { type: "move", at: 0, to: 2 });
  eq("bigger beats smaller, without dice", [M.needsDice(s, { type: "move", at: 0, to: 2 }), t.board], [false, [0, 0, 2, 0, 5]]);
  [map, s] = from("aB.");
  eq("smaller can't attack bigger", list(map, s, "move"), []);
  [map, s] = from("aA.aA");
  const m = { type: "move", at: 0, to: 1 };
  check("the same size rolls", M.needsDice(s, m));
  eq("won: it takes the square", M.play(map, s, m, true).board, [0, 1, 0, 1, 5]);
  eq("lost: only the attacker goes", M.play(map, s, m, false).board, [0, 5, 0, 1, 5]);
  let wins = 0, bad = 0;
  for (let k = 0; k < 20000; k++) {
    const r = M.rollOff(random);
    if (r.slice(0, -1).some(([a, b]) => a !== b) || r[r.length - 1][0] === r[r.length - 1][1] || r.flat().some((d) => d < 1 || d > 6)) bad++;
    if (r[r.length - 1][0] > r[r.length - 1][1]) wins++;
  }
  eq("ties, and only ties, are rolled again", bad, 0);
  check("the roll is even", Math.abs(wins / 20000 - 0.5) < 0.015, wins / 20000);
});

section("the end", () => {
  let [map, s] = from("b.A");
  let t = M.play(map, s, { type: "move", at: 0, to: 2 });
  eq("the last player with pieces wins", [t.over, t.winner, M.getMoves(map, t)], [true, 0, []]);
  [map, s] = from("aA");
  eq("even by losing an attack", M.play(map, s, { type: "move", at: 0, to: 1 }, false).winner, 1);
  [map, s] = from("b.A.x");
  t = M.play(map, s, { type: "move", at: 0, to: 2 });
  eq("someone who's out is skipped", [t.over, t.turn], [false, 2]);
  // An army that has lost 6 pieces breaks.
  [map, s] = from("b.A", "..A", "a.C");
  s.lost = [0, 4];
  const take = { type: "move", at: 0, to: 2 };
  t = M.play(map, s, take);
  eq("a fifth loss is only counted", [t.lost, t.over, M.countAll(t)[1]], [[0, 5], false, [0, 1, 0, 1]]);
  s.lost = [0, 5];
  t = M.play(map, s, take);
  eq("the sixth breaks it, and the rest goes", [t.lost, t.over, t.winner, t.board.filter(Boolean)], [[0, 6], true, 0, [2, 1]]);
  eq("the position before is left alone", [s.lost, s.board[8]], [[0, 5], 7]);
  [map, s] = from("aA.", "c.x");
  s.lost = [5, 5, 0];
  t = M.play(map, s, { type: "move", at: 0, to: 1 }, false);
  eq("losing your own attack can break you", [t.lost, t.board, t.over, t.turn], [[6, 5, 0], [0, 5, 0, 0, 0, 9], false, 1]);
  t = M.play(map, s, { type: "move", at: 0, to: 1 }, true);
  eq("winning it breaks them", [t.lost, t.board, t.turn], [[5, 6, 0], [0, 1, 0, 3, 0, 9], 2]);
  [map, s] = from("a.A");
  t = M.play(map, s, { type: "move", at: 0, to: 1 });
  eq("quiet turns are counted", [t.quiet, M.play(map, t, { type: "move", at: 2, to: 1 }).quiet], [1, 0]);
  t = M.play(map, M.play(map, s, { type: "grow", at: 0 }), { type: "grow", at: 2 });
  eq("the round goes up when it's back to the start", [t.round, t.turn], [2, 0]);
  // P2's large can't grow, and has nothing beside it.
  [map, s] = from("a.#x", "###.", "C#..");
  t = M.play(map, s, { type: "grow", at: 0 });
  eq("someone who can't act is passed over", [t.turn, t.passed], [2, [1]]);
  const lone = M.makeMap(2, 1, [true, true]);
  const locked = M.play(lone, { board: [2, 7], turn: 0, left: [0, 0], lost: [0, 0], quiet: 0, count: 0, passed: [], over: false, winner: null }, { type: "grow", at: 0 });
  eq("two larges face to face can still fight", [locked.over, locked.turn], [false, 1]);
});

section("against a plain version of the rules", () => {
  // Written the slow way: every walk of up to N steps, one square at a time.
  const walk = (map, s, at, steps, me, out, here) => {
    if (!steps) return;
    for (const j of map.land.keys()) {
      if (!map.land[j]) continue;
      const dr = Math.abs(Math.floor(j / map.cols) - Math.floor(here / map.cols)), dc = Math.abs((j % map.cols) - (here % map.cols));
      if (dr + dc !== 1 || j === at) continue;
      const w = s.board[j];
      if (!w) { out.add(j); walk(map, s, at, steps - 1, me, out, j); }
      else if (w >> 2 !== me && (s.board[at] & 3) >= (w & 3)) out.add(j);
    }
  };
  const plain = (map, s) => {
    const me = s.turn, out = new Set(), n = [0, 0, 0, 0];
    s.board.forEach((v) => { if (v && v >> 2 === me) n[v & 3]++; });
    s.board.forEach((v, at) => {
      if (!v || v >> 2 !== me) return;
      const z = v & 3, near = new Set();
      walk(map, { board: s.board }, at, 1, me, near, at);
      const empty = [...near].filter((j) => !s.board[j]);
      if (z === 1 && n[2] < 4) out.add("grow " + at);
      if (z === 2 && n[3] < 2) out.add("grow " + at);
      if (n[1] < 6) empty.forEach((j) => out.add("raise " + j));
      if (z === 2 && n[1] <= 4) empty.forEach((j) => out.add(`split ${at} ${j}`));
      if (z === 3 && n[2] <= 2) empty.forEach((j) => out.add(`split ${at} ${j}`));
      const far = new Set();
      walk(map, s, at, 4 - z, me, far, at);
      far.forEach((j) => out.add(`move ${at} ${j}`));
    });
    return [...out].sort();
  };
  const name = (m) => [m.type, m.at, m.to].filter((x) => x !== undefined).join(" ");
  let losses = 0, wrong = 0, over = 0, doubled = 0, seen = 0, stuck = 0;
  for (let g = 0; g < 150; g++) {
    const players = 2 + (g % 5), side = 5 + (g % 3);
    const map = M.makeMap(side, side, M.shape(["square", "cross", "ring", "wild"][g % 4], side, side, random));
    let s = M.newGame(map, players);
    for (let k = 0; k < 160 && !s.over; k++) {
      const moves = M.getMoves(map, s);
      if (!M.placing(s)) {
        seen++;
        const mine = moves.map(name).sort();
        if (JSON.stringify(mine) !== JSON.stringify(plain(map, s))) wrong++;
        if (new Set(mine).size !== mine.length) doubled++;
        for (let p = 0; p < players; p++) if (M.canAct(map, s, p) !== M.movesOf(map, s, p).length > 0) stuck++;
        if (M.countAll(s).some((c) => c.some((x, z) => x > M.LIMIT[z]))) over++;
      }
      const m = moves[Math.floor(random() * moves.length)];
      const next = M.play(map, s, m, random() < 0.5);
      // Pieces are only ever lost in battle: one at a time, and all that's left when an army breaks.
      const a = M.countAll(s), b = M.countAll(next), sum = (c) => c[1] + c[2] + c[3];
      const fight = m.type === "move" && s.board[m.to];
      for (let p = 0; p < players; p++) {
        const more = next.lost[p] - s.lost[p];
        const broke = more && next.lost[p] === 6;
        if (more && !fight) losses++;
        if (broke ? sum(b[p]) : fight && sum(a[p]) - sum(b[p]) !== more) losses++;
        if (!sum(b[p]) && !M.placing(next) && next.turn === p && !next.over) losses++;
      }
      if (fight && next.lost.reduce((x, y) => x + y) !== s.lost.reduce((x, y) => x + y) + 1) losses++;
      s = next;
    }
  }
  check("plenty of positions", seen > 10000, seen);
  eq("the same moves in every one", wrong, 0);
  eq("none listed twice", doubled, 0);
  eq("every battle costs one army one piece, and nothing else does", losses, 0);
  eq("nobody goes over the limits", over, 0);
  eq("who can act agrees with the list of moves", stuck, 0);
});

section("boards", () => {
  for (const id of ["square", "cross", "ring", "wild"])
    for (let n = 3; n <= 10; n++) check(`${id}, ${n} wide, is all in one piece`, M.joined(n, n, M.shape(id, n, n, random)) && M.joined(n, 10, M.shape(id, n, 10, random)));
  check("a wild one has gaps", M.shape("wild", 6, 6, random).filter(Boolean).length === 27);
  check("a ring has a hole", !M.shape("ring", 5, 5)[12]);
  check("two islands aren't allowed", M.problem(7, 3, Array.from({ length: 21 }, (_, i) => i % 7 !== 3), 2) !== "");
  check("nor one too small", M.problem(4, 4, M.shape("square", 4, 4), 4) !== "");
  eq("5 by 5 is fine for six", M.problem(5, 5, M.shape("square", 5, 5), 6), "");
});
done();
