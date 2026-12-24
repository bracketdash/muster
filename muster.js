/* Muster: the rules. Armies of small, medium and large pieces on a board of any shape, and the last
   player with pieces on it wins. Works in the page and in Node, and never touches the page.

   A map is { cols, rows, land, adj, dist }: `land` is true for each square that's part of the board,
   and squares touch up, down, left and right.
   A state is { board, turn, first, left, count, round, rounds, passed, over, winner }:
     board   one number for each square: 0 for empty, or player * 4 + size (1 small, 2 medium, 3 large)
     first   who starts this round: at first, whoever placed first
     left    how many pieces each player still has to place; the first turns are for placing them
     count   turns played, so the page can tell one position from another
     round   1 for everyone's first turn after placing, and up by one each time around
     rounds  the round after which an army that's far enough ahead wins, or 0 to play until one player is left
     passed  players who were skipped just before this turn, because they had nothing they could do
   A move is { type, at, to }: place, raise, grow, split or move. A move onto someone's piece is a battle;
   between pieces of the same size, `won` says how the dice fell. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Muster = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SMALL = 1;
  const MEDIUM = 2;
  const LARGE = 3;
  const SIZES = ["", "small", "medium", "large"];
  const LIMIT = [0, 6, 4, 2]; // pieces of each size a player has, so the most on the board at once
  const REACH = [0, 3, 2, 1]; // how far each size moves
  const START = [0, 0, 4, 3, 3, 2, 2]; // small pieces to begin with, by number of players
  /** How far ahead ends a game set to a number of rounds. For two, 1 is only what going last is worth. */
  const leadFor = (players) => (players === 2 ? 2 : 1);
  const MIN_SIDE = 3;
  const MAX_SIDE = 10;
  const MAX_PLAYERS = 6;

  const ownerOf = (v) => v >> 2;
  const sizeOf = (v) => v & 3;
  const piece = (player, size) => player * 4 + size;

  /* ---------- boards ---------- */

  function makeMap(cols, rows, land) {
    const adj = land.map((is, i) => {
      if (!is) return [];
      const r = Math.floor(i / cols);
      const c = i % cols;
      return [r > 0 && i - cols, c > 0 && i - 1, c < cols - 1 && i + 1, r < rows - 1 && i + cols].filter((j) => j !== false && land[j]);
    });
    // How many steps apart any two squares are, on an empty board.
    const dist = land.map((is, from) => {
      const out = land.map(() => 99);
      if (!is) return out;
      out[from] = 0;
      const queue = [from];
      for (const i of queue) for (const j of adj[i]) if (out[j] === 99) { out[j] = out[i] + 1; queue.push(j); }
      return out;
    });
    return { cols, rows, land: land.slice(), adj, dist };
  }

  /** Is the land all in one piece? */
  function joined(cols, rows, land) {
    const first = land.indexOf(true);
    if (first < 0) return false;
    const { dist } = makeMap(cols, rows, land);
    return land.every((is, i) => !is || dist[first][i] < 99);
  }

  /** What's wrong with a board for this many players, in a sentence, or "" if it's fine. */
  function problem(cols, rows, land, players) {
    const size = land.filter(Boolean).length;
    const need = Math.max(9, players * START[players] * 2);
    if (size < need) return `${players} players need at least ${need} squares. This board has ${size}.`;
    if (!joined(cols, rows, land)) return "Every square has to be connected to the rest, side to side.";
    return "";
  }

  /** Ready-made boards. `random` is only used by the one called "wild". */
  const SHAPES = {
    square: () => () => true,
    cross: (cols, rows) => {
      const x = Math.floor(cols / 4);
      const y = Math.floor(rows / 4);
      return (r, c) => (r >= y && r < rows - y) || (c >= x && c < cols - x);
    },
    ring: (cols, rows) => {
      const x = Math.max(1, Math.ceil(cols / 2) - 1 - (cols > 7 ? 1 : 0));
      const y = Math.max(1, Math.ceil(rows / 2) - 1 - (rows > 7 ? 1 : 0));
      return (r, c) => r < y || r >= rows - y || c < x || c >= cols - x;
    },
  };
  function shape(id, cols, rows, random = Math.random) {
    if (id !== "wild") {
      const is = SHAPES[id](cols, rows);
      return Array.from({ length: cols * rows }, (_, i) => is(Math.floor(i / cols), i % cols));
    }
    // About a quarter of the squares go, one at a time, never cutting the board in two.
    const land = new Array(cols * rows).fill(true);
    let out = Math.round(land.length / 4);
    for (let tries = 0; out > 0 && tries < 400; tries++) {
      const i = Math.floor(random() * land.length);
      if (!land[i]) continue;
      land[i] = false;
      if (joined(cols, rows, land)) out--;
      else land[i] = true;
    }
    return land;
  }

  /* ---------- a game ---------- */

  const newGame = (map, players, rounds = 0, first = 0) => ({
    board: map.land.map(() => 0), turn: first, first, left: Array.from({ length: players }, () => START[players]), count: 0, round: 1, rounds, passed: [], over: false, winner: null,
  });
  const placing = (s) => s.left.some((n) => n > 0);

  /** counts[player][size]: the pieces on the board. */
  function countAll(s) {
    const out = s.left.map(() => [0, 0, 0, 0]);
    for (const v of s.board) if (v) out[ownerOf(v)][sizeOf(v)]++;
    return out;
  }

  /** How strong each army is, for a game that ends on a round: 1 for a small, 2 for a medium, 3 for a large. */
  const scores = (s) => countAll(s).map((c) => c[SMALL] + 2 * c[MEDIUM] + 3 * c[LARGE]);

  /** Every square a piece could stop on: empty ones as { to }, and battles as { to, foe }.
      It can turn on the way, but every square it passes through has to be empty. */
  function reach(map, s, at) {
    const v = s.board[at];
    const me = ownerOf(v);
    const size = sizeOf(v);
    const seen = new Set([at]);
    const out = [];
    let edge = [at];
    for (let step = 0; step < REACH[size]; step++) {
      const next = [];
      for (const i of edge)
        for (const j of map.adj[i]) {
          if (seen.has(j)) continue;
          seen.add(j);
          const w = s.board[j];
          if (!w) {
            next.push(j);
            out.push({ to: j });
          } else if (ownerOf(w) !== me) out.push({ to: j, foe: w });
        }
      edge = next;
    }
    return out;
  }
  /** The squares a move goes through, the first and last included. */
  function route(map, s, at, to) {
    const from = new Map([[at, -1]]);
    const queue = [at];
    for (const i of queue) {
      if (i === to) break;
      if (i !== at && s.board[i]) continue;
      for (const j of map.adj[i]) if (!from.has(j) && (j === to || !s.board[j])) { from.set(j, i); queue.push(j); }
    }
    const out = [];
    for (let i = to; i !== -1 && i !== undefined; i = from.get(i)) out.unshift(i);
    return out;
  }

  /** Everything `player` could do now. */
  function movesOf(map, s, player) {
    const out = [];
    const { board } = s;
    if (placing(s)) {
      board.forEach((v, i) => { if (map.land[i] && !v) out.push({ type: "place", to: i }); });
      return out;
    }
    const have = countAll(s)[player];
    const raised = new Set();
    for (let at = 0; at < board.length; at++) {
      const v = board[at];
      if (!v || ownerOf(v) !== player) continue;
      const size = sizeOf(v);
      if (size < LARGE && have[size + 1] < LIMIT[size + 1]) out.push({ type: "grow", at });
      const splits = size > SMALL && have[size - 1] + 2 <= LIMIT[size - 1];
      for (const to of map.adj[at]) {
        if (board[to]) continue;
        if (splits) out.push({ type: "split", at, to });
        if (have[SMALL] < LIMIT[SMALL] && !raised.has(to)) {
          raised.add(to);
          out.push({ type: "raise", to });
        }
      }
      // A smaller piece can't attack a bigger one: it could only lose.
      for (const { to, foe } of reach(map, s, at)) if (!foe || size >= sizeOf(foe)) out.push({ type: "move", at, to });
    }
    return out;
  }
  const getMoves = (map, s) => (s.over ? [] : movesOf(map, s, s.turn));

  /** Does this move come down to the dice? */
  const needsDice = (s, m) => m.type === "move" && s.board[m.to] !== 0 && sizeOf(s.board[m.to]) === sizeOf(s.board[m.at]);

  /** The state after a move. For a battle between equals, `won` is whether the attacker won the roll. */
  function play(map, s, m, won = true) {
    const board = s.board.slice();
    const me = s.turn;
    let left = s.left;
    if (m.type === "place") {
      left = left.slice();
      left[me]--;
      board[m.to] = piece(me, SMALL);
    } else if (m.type === "raise") board[m.to] = piece(me, SMALL);
    else if (m.type === "grow") board[m.at]++;
    else if (m.type === "split") board[m.at] = board[m.to] = board[m.at] - 1;
    else {
      if (!needsDice(s, m) || won) board[m.to] = board[m.at];
      board[m.at] = 0;
    }
    const next = { board, turn: me, first: s.first, left, count: s.count + 1, round: s.round, rounds: s.rounds, passed: [], over: false, winner: null };
    const n = left.length;
    if (placing(next)) {
      do next.turn = (next.turn + 1) % n; while (!left[next.turn]);
      return next;
    }
    const alive = left.map(() => false);
    for (const v of board) if (v) alive[ownerOf(v)] = true;
    if (alive.filter(Boolean).length === 1) return { ...next, over: true, winner: alive.indexOf(true) };
    // On to the next player with something to do. If nobody has, the armies are locked: a draw.
    const armies = alive.filter(Boolean).length;
    for (let k = 1, p = me, newRound = false; k <= 2 * n; k++) {
      p = (p + 1) % n;
      if (p === next.first && m.type !== "place" && !newRound) {
        newRound = true;
        if (++next.round > s.rounds && s.rounds) {
          const score = scores(next);
          const [best, second] = score.slice().sort((a, b) => b - a);
          if (best - second >= leadFor(n)) return { ...next, round: s.round, passed: [], over: true, winner: score.indexOf(best) };
        }
        // Acting last in the last round is worth a lot, so with a round limit the start moves along
        // by one each round. Not with two armies left, where it would mean two turns in a row.
        if (s.rounds && armies > 2) {
          do next.first = (next.first + 1) % n; while (!alive[next.first]);
          p = next.first;
        }
      }
      if (!alive[p] || next.passed.includes(p)) continue;
      if (canAct(map, next, p)) return { ...next, turn: p };
      next.passed.push(p);
    }
    return { ...next, over: true };
  }

  /** Has this player any move at all? The same answer as movesOf(…).length > 0, only quicker. */
  function canAct(map, s, player) {
    const have = [0, 0, 0, 0];
    for (const v of s.board) if (v && ownerOf(v) === player) have[sizeOf(v)]++;
    if (have[SMALL] && have[MEDIUM] < LIMIT[MEDIUM]) return true;
    if (have[MEDIUM] && have[LARGE] < LIMIT[LARGE]) return true;
    for (let at = 0; at < s.board.length; at++) {
      const v = s.board[at];
      if (v && ownerOf(v) === player)
        for (const j of map.adj[at]) if (!s.board[j] || (ownerOf(s.board[j]) !== player && sizeOf(s.board[j]) <= sizeOf(v))) return true;
    }
    return false;
  }

  /** A die each, again and again until they differ: [[3, 3], [5, 2]]. The attacker's is first. */
  function rollOff(random = Math.random) {
    const out = [];
    do out.push([1 + Math.floor(random() * 6), 1 + Math.floor(random() * 6)]); while (out[out.length - 1][0] === out[out.length - 1][1]);
    return out;
  }

  return { SMALL, MEDIUM, LARGE, SIZES, LIMIT, REACH, START, leadFor, MIN_SIDE, MAX_SIDE, MAX_PLAYERS, SHAPES, ownerOf, sizeOf, piece, makeMap, joined, problem, shape, newGame, placing, countAll, scores, reach, route, movesOf, getMoves, canAct, needsDice, play, rollOff };
});
