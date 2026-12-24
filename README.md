# Muster

1. Go here: https://bracketdash.github.io/muster/
2. Set up the board. Choose a shape and a size, from 3 to 10 squares each way, and tap squares to take them out or put them back. Then choose two to six players, each of them a person on this screen or the AI at Low, Mid or High.
3. Take turns placing small pieces on empty squares: 4 each for two players, 3 for three or four, 2 for five or six. Who goes first is drawn at random.
4. On your turn, do one thing:
   - **Raise** a small piece on an empty square beside one of yours. With nothing picked, dots show where.
   - **Grow** a small into a medium, or a medium into a large.
   - **Split** a large into two mediums, or a medium into two smalls. The second goes on an empty square beside the first.
   - **Move** a small up to 3 squares, a medium up to 2, or a large 1.
5. Move onto someone's piece to attack it. A bigger piece always beats a smaller one. Between equals each side rolls a die: the higher roll wins, ties are rolled again, and the loser's piece is removed. An even fight asks for a second tap.
6. Be the last with pieces on the board. You have 6 small pieces, 4 medium and 2 large, and that's also the most you can have out at once.
7. Undo takes back your last move, but never a roll of the dice. Hint shows what the AI would do at High. You can hand any army to the AI, or take it back, at any time.
8. Keys: arrows move around the board, Enter picks, G grows, S splits, Z undoes, H gives a hint, Esc lets a piece go.

The game is saved as you go.

## How it works

Some things the rules leave open, and what this page does:

- Squares are beside each other up, down, left and right, not at the corners.
- A move can turn on the way, but can't pass through any piece.
- A smaller piece can't attack a bigger one, since it could only lose.
- A player with nothing to do is skipped. If nobody can do anything, it's a draw.

**Games can be long.** A piece you lose costs its taker a turn and you a turn to raise again, so an army that's behind can hold on. In tests with the AI playing itself at Mid, games to the last army were still going after 1,000 turns. The way to win is to hem an army in until it has no empty square to raise on. If you'd rather be sure of an ending, choose 15 or 30 rounds: after that the strongest army wins, counting 1 for a small, 2 for a medium and 3 for a large. If it's too close, you play on until one is ahead, by at least 2 in a game for two, because going last is worth about 1. With three or more armies left, the first turn moves along by one each round instead.

- `muster.js` has the rules, the ready-made boards and the check that a board will do. Each move gives back a new state.
- `ai.js` is the AI. It weighs up pieces, room to raise and who's in reach of whom, and looks ahead: Low only at its own move, Mid at the answer too, and High four moves in all, following the best few. It counts an even fight as half won and half lost, so it can't see a roll coming. In games of 15 or 20 rounds, Mid nearly always beats Low, and High beats Mid about nine times in ten.
- `app.js` is the page.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the player rows and the two-tap New game button. Its utils plugin saves the game and moves around the board with the arrow keys. The button for how fast moves are shown is shared with the other apps in [Hatchlings](https://bracketdash.github.io/hatchlings/). All of it loads from the web, so the folder is just the page, `styles.css` and the three files above. Open `index.html` straight from disk, or see it live.

Tests: `npm test` (there's nothing to install). `tests/muster.test.js` checks every action, the limits, battles, whose turn it is and how a game ends, and compares the list of moves with a slow, plain version of the rules in thousands of positions. `tests/ai.test.js` checks that the AI's search agrees with a full one, and that each level beats the one below. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
