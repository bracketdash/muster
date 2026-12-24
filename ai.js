/* Muster: the computer players. Each looks at every move it has, then at how the others would best
   answer, and keeps the move that leaves it best off. A battle between equals counts as half won and
   half lost: it can't see the dice coming.

   Every player is taken to want the most for itself, which works for two players or six. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const mod = factory(node ? require("./muster.js") : root.Muster);
  if (node) module.exports = mod;
  else root.MusterAI = mod;
})(typeof self !== "undefined" ? self : this, function (M) {
  "use strict";
  const { ownerOf, sizeOf } = M;

  /* `widths` is how many moves are followed at each step of looking ahead, best looking first; the
     step after the last just takes the move that looks best. `slip` is how far a judgment can be off. */
  const LEVELS = {
    low: { widths: [], slip: 0.35 },
    medium: { widths: [12], slip: 0.06 },
    high: { widths: [16, 6, 4], slip: 0 },
  };

  const WORTH = [0, 1, 2.15, 3.5]; // about how many turns it takes to make one, and a little for being strong
  const WIN = 1000;

  /* What a player is judged on besides its pieces. */
  const TUNE = { open: 0.35, hunt: 0.07, risk: 0.3, alone: 1.2, rival: 0.5, loss: 2.5, dare: 0.06 };

  /** How strong each player is, 0 for anyone who's out: its pieces, the empty squares it could raise on,
      and bigger pieces closing in on smaller ones. */
  function strengths(map, s, tune = TUNE) {
    const { board } = s;
    const n = s.left.length;
    const out = new Array(n).fill(0);
    if (s.over) return out.map((_, p) => (s.winner === null ? 1 : p === s.winner ? WIN : 0));
    const mine = Array.from({ length: n }, () => []);
    for (let i = 0; i < board.length; i++) if (board[i]) mine[ownerOf(board[i])].push(i);
    for (let p = 0; p < n; p++) {
      const list = mine[p];
      if (!list.length) continue;
      let v = 0;
      let room = 0;
      const seen = new Set();
      for (const i of list) {
        const size = sizeOf(board[i]);
        v += WORTH[size];
        for (const j of map.adj[i]) if (!board[j] && !seen.has(j)) { seen.add(j); room++; }
        // Bigger pieces hunt the nearest smaller one, and anything is worth less near a bigger one.
        const far = map.dist[i];
        let prey = 99;
        let danger = false;
        for (let q = 0; q < n; q++) {
          if (q === p) continue;
          for (const j of mine[q]) {
            const z = sizeOf(board[j]);
            if (z < size) { if (far[j] < prey) prey = far[j]; } else if (z > size && far[j] <= M.REACH[z]) danger = true;
          }
        }
        if (prey < 99) v -= tune.hunt * Math.min(prey, 8);
        if (danger) v -= tune.risk * WORTH[size];
      }
      // A player with nowhere left to raise can't replace what it loses.
      v += tune.open * Math.min(room, 5) - tune.alone / list.length;
      // Pieces come back, but losses don't: too many and the army breaks.
      v += tune.loss * (M.BREAK - s.lost[p]);
      out[p] = Math.max(0.2, v + 1);
    }
    return out;
  }
  /** What a position is worth to `p`: its strength against the others', as a ratio, so a player that's
      ahead is glad to trade and to finish off the weak. The strongest rival counts for the most. */
  function worth(all, p) {
    if (!all[p]) return -20;
    let sum = 0;
    let top = 0;
    let rivals = 0;
    for (let q = 0; q < all.length; q++) {
      if (q === p || !all[q]) continue;
      rivals++;
      sum += all[q];
      if (all[q] > top) top = all[q];
    }
    if (!rivals) return 20;
    return Math.log(all[p]) - 0.5 * Math.log(top) - 0.5 * Math.log(sum / rivals) - TUNE.rival * (rivals - 1);
  }

  const after = (map, s, m, value) => {
    if (!M.needsDice(s, m)) return value(M.play(map, s, m));
    const a = value(M.play(map, s, m, true));
    const b = value(M.play(map, s, m, false));
    return a.map((x, i) => (x + b[i]) / 2);
  };

  /** Every move with the strengths it leads to at once, best for the player to move first. */
  function ranked(map, s) {
    return M.getMoves(map, s)
      .map((move) => {
        const all = after(map, s, move, (x) => strengths(map, x));
        return { move, all, score: worth(all, s.turn) };
      })
      .sort((a, b) => b.score - a.score);
  }

  /** The strengths a position leads to if everyone plays their best from here. */
  function look(map, s, widths, step) {
    if (s.over) return strengths(map, s);
    const list = ranked(map, s);
    if (step >= widths.length) return list[0].all;
    let best = null;
    let score = -Infinity;
    for (const { move } of list.slice(0, widths[step])) {
      const all = after(map, s, move, (x) => look(map, x, widths, step + 1));
      const v = worth(all, s.turn);
      if (v > score) { score = v; best = all; }
    }
    return best;
  }

  /** The level's own way of placing: near enough the others to matter, with room around, and not all in one spot. */
  function choosePlace(map, s, level, random) {
    const me = s.turn;
    let best = null;
    let score = -Infinity;
    for (const move of M.getMoves(map, s)) {
      let v = random() * (level === "low" ? 3 : level === "medium" ? 0.8 : 0.3);
      const at = move.to;
      for (const j of map.adj[at]) v += s.board[j] ? 0 : 0.35;
      s.board.forEach((w, i) => {
        if (!w) return;
        const d = map.dist[at][i];
        if (ownerOf(w) === me) v -= d < 2 ? 0.6 : d > 4 ? 0.1 * (d - 4) : 0;
        else v -= d < 4 ? 0.5 * (4 - d) : 0; // within a small piece's reach
      });
      if (v > score) { score = v; best = move; }
    }
    return best;
  }

  /** The move this level makes, or a level of your own: { widths, slip }. */
  function choose(map, s, level = "high", random = Math.random) {
    if (M.placing(s)) return choosePlace(map, s, level, random);
    const { widths, slip } = LEVELS[level] || level;
    // Two armies at full strength could each wait for the other forever. The longer it's been since a
    // battle, the more it fancies one, or a step toward one.
    const dare = TUNE.dare * Math.max(0, s.quiet / s.left.length - 3);
    const gap = (m, from) => {
      let near = 99;
      s.board.forEach((v, i) => { if (v && ownerOf(v) !== s.turn && sizeOf(v) <= sizeOf(s.board[m.at])) near = Math.min(near, map.dist[from][i]); });
      return near;
    };
    const fancy = (m) => (!dare || m.type !== "move" ? 0 : s.board[m.to] ? dare : 0.3 * dare * Math.max(0, gap(m, m.at) - gap(m, m.to)));
    const list = ranked(map, s);
    if (dare) list.sort((a, b) => b.score + fancy(b.move) - a.score - fancy(a.move));
    const off = () => (slip ? (random() + random() - 1) * slip : random() * 1e-6);
    let best = null;
    let score = -Infinity;
    for (const { move, score: now } of widths.length ? list.slice(0, widths[0]) : list) {
      // Taking the last piece on the board ends the game: no need to look further.
      const v = (widths.length ? worth(after(map, s, move, (x) => look(map, x, widths, 1)), s.turn) : now) + off() + fancy(move) + (now > 10 ? WIN : 0);
      if (v > score) { score = v; best = move; }
    }
    return best;
  }

  return { LEVELS, WORTH, TUNE, strengths, worth, ranked, look, choose };
});
