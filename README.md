# Algorithms, drawn

A visualizer for the algorithms I was learning, written to make them visible
instead of memorised. Two parts:

- **Sorting** — bubble, insertion, selection, merge and quick sort, drawn as bars
  with a speed control and live comparison and write counters.
- **Pathfinding** — BFS and Dijkstra on a grid you draw on, with walls and with
  rough ground that costs more to cross, which is where the two searches
  disagree.

Live: **https://ahmed-algorithms.beacon.host**

![The sorting view after a merge sort](screenshot.png)

## Stack

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies, no
npm install. The only assets are three font files.

## Run it

Open `index.html` in a browser — that is all it takes, it works from `file://`.

If you would rather serve it (some browsers are strict about local files):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## How it works

**Sorting.** Each algorithm is a generator function, so it can be paused in the
middle of its work. Instead of drawing anything it yields one step at a time:

```js
{ t: 'compare', i, j }   // look at two positions
{ t: 'swap',    i, j }   // exchange two values
{ t: 'write',   i, v }   // put a value into a position
{ t: 'sorted',  i }      // this position is final
```

One animation loop pulls those steps at whatever speed the slider asks for,
applies them to the array and repaints the bars. The drawing is the algorithm
running, not a replay of a recorded run, and the counters are counted from the
same steps.

**Pathfinding.** Both searches run to completion first and record the order they
visited cells in; the animation replays that order.

- BFS uses a queue and expands every cell at distance one before any cell at
  distance two, so its path always has the fewest steps. It ignores cost.
- Dijkstra uses a binary min-heap keyed on total cost and always expands the
  cheapest cell so far, so its path is the cheapest, not necessarily the
  shortest.

A cell is open (cost 1), rough (cost 5) or a wall. Draw a patch of rough ground
across the direct route and the two take different paths, which is the point of
having both.

## Files

```
index.html          the page
styles.css          all the styling
app.js              tabs, and the canvas sizing shared by both demos
sorting.js          the five sorting algorithms and the animation loop
pathfinding.js      BFS, Dijkstra, the min-heap and the grid
tests/run-tests.js  optional checks for the algorithms (needs Node)
assets/fonts/       the two typefaces
```

## Tests

The algorithms are checked by a small Node script that pulls the real functions
out of the shipped files, so the test cannot drift from what the page runs:

```bash
node tests/run-tests.js
```

It sorts random arrays with all five algorithms and checks they come out sorted,
then checks that both searches return a valid path, that BFS never finds a longer
path than Dijkstra, that Dijkstra never costs more, and that a sealed grid
returns no path instead of hanging.

## Limits

- Everything runs on the main thread, so a very large array at a very high speed
  will drop frames; the defaults are chosen to stay smooth.
- The grid is four-connected only (no diagonal moves), which keeps BFS and
  Dijkstra comparable.
- No persistence: reloading the page resets everything.
