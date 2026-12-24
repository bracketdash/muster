# Muster

1. Go here: https://bracketdash.github.io/muster/
2. Set up the board. Choose a shape and a size, from 3 to 10 squares each way, and tap squares to take them out or put them back. The board starts at a good size for the number of players. Then choose two to six players, each of them a person on this screen or the AI at Low, Mid or High.
3. Take turns placing small pieces on empty squares: 4 each for two players, 3 for three or four, 2 for five or six. Who goes first is drawn at random.
4. On your turn, do one thing:
   - **Raise** a small piece on an empty square beside one of yours. With nothing picked, dots show where.
   - **Grow** a small into a medium, or a medium into a large.
   - **Split** a large into two mediums, or a medium into two smalls. The second goes on an empty square beside the first.
   - **Move** a small up to 3 squares, a medium up to 2, or a large 1.
5. Move onto someone's piece to attack it. A bigger piece always beats a smaller one. Between equals each side rolls a die: the higher roll wins, ties are rolled again, and the loser's piece is removed. An even fight asks for a second tap.
6. Be the last army on the board. You have 6 small pieces, 4 medium and 2 large, and that's also the most you can have out at once. A piece you lose goes back in the box, so you can raise it again, but an army that has lost 6 pieces **breaks**: the rest of it leaves the board, and it's out.
7. Undo takes back your last move, but never a roll of the dice. Hint shows what the AI would do at High. You can hand any army to the AI, or take it back, at any time.
8. Keys: arrows move around the board, Enter picks, G grows, S splits, Z undoes, H gives a hint, Esc lets a piece go.

The game is saved as you go.

## How it works

Some things the rules leave open, and what this page does:

- Squares are beside each other up, down, left and right, not at the corners.
- A move can turn on the way, but can't pass through any piece.
- A smaller piece can't attack a bigger one, since it could only lose.
- A player with nothing to do is skipped. If nobody can do anything, it's a draw.

**Why armies break.** Without that rule, games between even players hardly ever ended: taking a piece costs a turn and raising a new one costs a turn, so nobody got anywhere. In tests with the AI playing itself, games were still going after 1,000 turns. Now every battle brings the end nearer, and hiding from battle only gives the others time to grow. Other ways were tried too: a limit on rounds, winning by holding ground, winning by getting your big pieces out, and losing pieces for good. They made the end feel sudden, favored whoever went first, turned the game into a race with hardly a battle, or left the last few pieces circling each other.

In those tests, with this rule, every game finished: about 60 turns in all for two armies, 90 for three and 190 for six. No seat had much of an advantage.

- `muster.js` has the rules, the ready-made boards and the check that a board will do. Each move gives back a new state.
- `ai.js` is the AI. It weighs up pieces, room to raise and who's in reach of whom, and looks ahead: Low only at its own move, Mid at the answer too, and High four moves in all, following the best few. It counts an even fight as half won and half lost, so it can't see a roll coming. If there hasn't been a battle for a while it gets impatient, so two careful AIs don't wait for each other forever. Mid nearly always beats Low, and High beats Mid about nine times in ten.
- `app.js` is the page.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the player rows and the two-tap New game button. Its utils plugin saves the game and moves around the board with the arrow keys. The button for how fast moves are shown is shared with the other apps in [Hatchlings](https://bracketdash.github.io/hatchlings/). All of it loads from the web, so the folder is just the page, `styles.css` and the three files above. Open `index.html` straight from disk, or see it live.

Tests: `npm test` (there's nothing to install). `tests/muster.test.js` checks every action, the limits, battles, whose turn it is, and armies breaking, and compares the list of moves with a slow, plain version of the rules in thousands of positions. `tests/ai.test.js` checks that the AI's search agrees with a full one, that games between even players finish, and that each level beats the one below. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
