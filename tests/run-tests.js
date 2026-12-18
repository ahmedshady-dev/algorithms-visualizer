/* Tests the real algorithm code out of the two demo files, in node, with no
   browser. The generators and the searches are extracted from the shipped
   files so the test cannot drift from what the site runs. */

const fs = require('fs');

/* ---------- sorting ---------- */

const sortSrc = fs.readFileSync(__dirname + '/../sorting.js', 'utf8');
const sortStart = sortSrc.indexOf('function* bubbleSort');
const sortEnd = sortSrc.indexOf('var ALGORITHMS');
if (sortStart < 0 || sortEnd < 0) throw new Error('could not find the sort functions');
const sortCode = sortSrc.slice(sortStart, sortEnd);

const sortFactory = new Function(sortCode + `
  return { bubble: bubbleSort, insertion: insertionSort, selection: selectionSort,
           merge: mergeSort, quick: quickSort };
`);
const ALGORITHMS = sortFactory();

function runSort(name, input) {
  const a = input.slice();
  const gen = ALGORITHMS[name](a);
  let steps = 0, comparisons = 0, writes = 0;
  for (;;) {
    const next = gen.next();
    if (next.done) break;
    steps++;
    const s = next.value;
    if (s.t === 'compare') comparisons++;
    if (s.t === 'write') writes++;
    if (s.t === 'swap') writes += 2;
    if (steps > 500000) throw new Error(name + ': runaway loop');
  }
  return { array: a, comparisons, writes, steps };
}

let failures = 0;
for (const name of Object.keys(ALGORITHMS)) {
  for (let trial = 0; trial < 60; trial++) {
    const n = Math.floor(Math.random() * 40);
    const input = Array.from({ length: n }, () => Math.floor(Math.random() * 50));
    const expected = input.slice().sort((x, y) => x - y);
    const got = runSort(name, input);
    const ok = JSON.stringify(got.array) === JSON.stringify(expected);
    if (!ok) {
      failures++;
      console.log('FAIL', name, 'n=' + n, 'in', input.join(','), 'out', got.array.join(','));
      break;
    }
  }
  /* one big run so the counters are comparable */
  const big = Array.from({ length: 100 }, (_, i) => 100 - i);
  const stats = runSort(name, big);
  console.log(
    name.padEnd(10),
    'n=100 reversed -> comparisons', String(stats.comparisons).padStart(6),
    ' writes', String(stats.writes).padStart(6),
    ' sorted:', JSON.stringify(stats.array) === JSON.stringify(big.slice().sort((a, b) => a - b))
  );
}
console.log(failures ? 'SORTING FAILURES: ' + failures : 'sorting: all algorithms sorted correctly');

/* ---------- pathfinding ---------- */

const pathSrc = fs.readFileSync(__dirname + '/../pathfinding.js', 'utf8');
const pathStart = pathSrc.indexOf('function MinHeap()');
const pathEnd = pathSrc.indexOf('/* ---- painting');
if (pathStart < 0 || pathEnd < 0) throw new Error('could not find the search functions');
const pathCode = pathSrc.slice(pathStart, pathEnd);

const OPEN = 0, WALL = 1, ROUGH = 2, ROUGH_COST = 5;
const grid = { cols: 0, rows: 0, cells: null, start: 0, end: 0 };

const searches = new Function('grid', 'OPEN', 'WALL', 'ROUGH', 'ROUGH_COST', pathCode + `
  return { bfs: bfs, dijkstra: dijkstra, buildPath: buildPath, pathCost: pathCost };
`)(grid, OPEN, WALL, ROUGH, ROUGH_COST);

function makeGrid(cols, rows, wallFn, roughFn) {
  grid.cols = cols;
  grid.rows = rows;
  grid.cells = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (wallFn && wallFn(x, y)) grid.cells[i] = WALL;
      else if (roughFn && roughFn(x, y)) grid.cells[i] = ROUGH;
    }
  }
  grid.start = (rows >> 1) * cols + 1;
  grid.end = (rows >> 1) * cols + (cols - 2);
  return grid;
}

function validatePath(path, label) {
  if (!path.length) throw new Error(label + ': empty path');
  if (path[0] !== grid.start) throw new Error(label + ': path does not start at start');
  if (path[path.length - 1] !== grid.end) throw new Error(label + ': path does not end at end');
  for (let i = 0; i < path.length; i++) {
    const cell = path[i];
    if (grid.cells[cell] === WALL) throw new Error(label + ': path crosses a wall');
    if (i === 0) continue;
    const prev = path[i - 1];
    const dx = Math.abs((cell % grid.cols) - (prev % grid.cols));
    const dy = Math.abs(Math.floor(cell / grid.cols) - Math.floor(prev / grid.cols));
    if (dx + dy !== 1) throw new Error(label + ': path jumps between cells');
  }
}

/* 1. open grid: both must find the shortest possible path */
makeGrid(20, 12);
{
  const b = searches.bfs(grid.start, grid.end);
  const d = searches.dijkstra(grid.start, grid.end);
  validatePath(b.path, 'bfs open');
  validatePath(d.path, 'dijkstra open');
  const shortest = Math.abs((grid.start % 20) - (grid.end % 20)) +
                   Math.abs(Math.floor(grid.start / 20) - Math.floor(grid.end / 20)) + 1;
  console.log('open grid      bfs', b.path.length, 'cells, dijkstra', d.path.length,
              'cells, shortest possible', shortest);
  if (b.path.length !== shortest || d.path.length !== shortest) failures++;
}

/* 2. rough ground across the direct route: BFS should take the short, expensive
      way and Dijkstra the longer, cheap way. */
makeGrid(24, 14, null, (x, y) => x >= 8 && x <= 15 && Math.abs(y - 7) <= 1);
{
  const b = searches.bfs(grid.start, grid.end);
  const d = searches.dijkstra(grid.start, grid.end);
  validatePath(b.path, 'bfs rough');
  validatePath(d.path, 'dijkstra rough');
  const bc = searches.pathCost(b.path);
  const dc = searches.pathCost(d.path);
  console.log('rough ground   bfs', b.path.length, 'cells cost', bc,
              '| dijkstra', d.path.length, 'cells cost', dc);
  if (!(b.path.length <= d.path.length)) { failures++; console.log('FAIL: bfs should not be longer'); }
  if (!(dc <= bc)) { failures++; console.log('FAIL: dijkstra should not cost more'); }
  if (!(dc < bc)) { failures++; console.log('FAIL: the demo needs the two to disagree here'); }
}

/* 3. a wall the direct route cannot cross: both go round, same cost */
makeGrid(24, 14, (x, y) => x === 12 && y < 10);
{
  const b = searches.bfs(grid.start, grid.end);
  const d = searches.dijkstra(grid.start, grid.end);
  validatePath(b.path, 'bfs wall');
  validatePath(d.path, 'dijkstra wall');
  console.log('wall           bfs', b.path.length, 'cells cost', searches.pathCost(b.path),
              '| dijkstra', d.path.length, 'cells cost', searches.pathCost(d.path));
  if (b.path.length !== d.path.length) failures++;
}

/* 4. sealed off: no path, and neither search should hang */
makeGrid(16, 10, (x, y) => x === 8);
{
  const b = searches.bfs(grid.start, grid.end);
  const d = searches.dijkstra(grid.start, grid.end);
  console.log('sealed         bfs path length', b.path.length, ', visited', b.order.length,
              '| dijkstra path length', d.path.length, ', visited', d.order.length);
  if (b.path.length !== 0 || d.path.length !== 0) failures++;
  if (b.order.length === 0 || d.order.length === 0) failures++;
}

/* 5. the heap must pop in non-decreasing order */
{
  const h = new searches.bfs.constructor();  /* not used, keeps linters quiet */
  let order = [];
  const H = new Function(pathCode + '; return MinHeap;')();
  const heap = new H();
  for (let i = 0; i < 500; i++) heap.push(Math.floor(Math.random() * 1000), i);
  let last = -1;
  while (heap.size() > 0) {
    const [cost] = heap.pop();
    if (cost < last) { failures++; console.log('FAIL: heap out of order'); break; }
    last = cost;
    order.push(cost);
  }
  console.log('heap           popped', order.length, 'items in order:', order.length === 500);
}

console.log(failures ? 'FAILURES: ' + failures : 'pathfinding: all checks passed');
process.exit(failures ? 1 : 0);
