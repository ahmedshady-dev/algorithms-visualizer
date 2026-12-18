/* =========================================================================
   Pathfinding on a grid
   -------------------------------------------------------------------------
   Two searches, both written out in full:

     BFS       a queue. Every cell at distance one is expanded before any cell
               at distance two, so the path it finds always has the fewest
               steps. It has no idea what a step costs.

     Dijkstra  a binary min-heap keyed on total cost. It always expands the
               cheapest cell reached so far, so the path it finds is the
               cheapest one, which is not always the shortest one.

   Cells are open (cost 1), rough (cost 5) or a wall. Each search runs to
   completion and records the order it visited cells in; the animation replays
   that order, so what you see is the real visit order, not an estimate.
   ========================================================================= */

(function () {
    'use strict';

    var canvas = document.getElementById('path-canvas');
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    var size = { w: 0, h: 0 };

    var visitedOut = document.getElementById('path-visited');
    var lengthOut = document.getElementById('path-length');
    var costOut = document.getElementById('path-cost');

    var OPEN = 0;
    var WALL = 1;
    var ROUGH = 2;
    var ROUGH_COST = 5;

    var grid = {
        cols: 0,
        rows: 0,
        cells: null,
        start: 0,
        end: 0
    };

    var draw = {
        tool: WALL,
        drag: null
    };

    var animation = {
        order: [],
        rank: null,
        path: [],
        shown: 0,
        pathShown: 0,
        frame: null,
        last: 0,
        carry: 0,
        finished: true
    };


    /* ---- heap ------------------------------------------------------------
       A binary min-heap of (cost, cell) pairs. Dijkstra needs to pull the
       cheapest unfinished cell quickly; scanning the grid for it every step
       is the naive version and would be O(n²). */

    function MinHeap() {
        this.costs = [];
        this.cells = [];
    }

    MinHeap.prototype.size = function () {
        return this.costs.length;
    };

    MinHeap.prototype.push = function (cost, cell) {
        this.costs.push(cost);
        this.cells.push(cell);
        var i = this.costs.length - 1;
        while (i > 0) {
            var parent = (i - 1) >> 1;
            if (this.costs[parent] <= this.costs[i]) break;
            this.swap(parent, i);
            i = parent;
        }
    };

    MinHeap.prototype.pop = function () {
        var topCost = this.costs[0];
        var topCell = this.cells[0];
        var lastCost = this.costs.pop();
        var lastCell = this.cells.pop();
        if (this.costs.length) {
            this.costs[0] = lastCost;
            this.cells[0] = lastCell;
            var i = 0;
            var n = this.costs.length;
            for (;;) {
                var left = i * 2 + 1;
                var right = left + 1;
                var smallest = i;
                if (left < n && this.costs[left] < this.costs[smallest]) smallest = left;
                if (right < n && this.costs[right] < this.costs[smallest]) smallest = right;
                if (smallest === i) break;
                this.swap(i, smallest);
                i = smallest;
            }
        }
        return [topCost, topCell];
    };

    MinHeap.prototype.swap = function (a, b) {
        var c = this.costs[a];
        this.costs[a] = this.costs[b];
        this.costs[b] = c;
        var k = this.cells[a];
        this.cells[a] = this.cells[b];
        this.cells[b] = k;
    };


    /* ---- grid helpers ---------------------------------------------------- */

    function stepCost(cell) {
        return grid.cells[cell] === ROUGH ? ROUGH_COST : 1;
    }

    function neighbours(cell) {
        var x = cell % grid.cols;
        var y = (cell - x) / grid.cols;
        var out = [];
        if (y > 0) out.push(cell - grid.cols);
        if (y < grid.rows - 1) out.push(cell + grid.cols);
        if (x > 0) out.push(cell - 1);
        if (x < grid.cols - 1) out.push(cell + 1);
        return out;
    }

    function buildPath(previous, start, end) {
        if (end !== start && previous[end] === -1) return [];
        var path = [end];
        var cell = end;
        var guard = 0;
        while (cell !== start && guard++ < 100000) {
            cell = previous[cell];
            if (cell < 0) return [];
            path.push(cell);
        }
        path.reverse();
        return path;
    }

    function pathCost(path) {
        var total = 0;
        for (var i = 1; i < path.length; i++) total += stepCost(path[i]);
        return total;
    }


    /* ---- the two searches ------------------------------------------------ */

    function bfs(start, end) {
        var total = grid.cells.length;
        var seen = new Uint8Array(total);
        var previous = new Int32Array(total).fill(-1);
        var queue = new Int32Array(total);
        var head = 0;
        var tail = 0;
        var order = [];

        queue[tail++] = start;
        seen[start] = 1;

        while (head < tail) {
            var cell = queue[head++];
            order.push(cell);
            if (cell === end) break;
            var around = neighbours(cell);
            for (var i = 0; i < around.length; i++) {
                var next = around[i];
                if (seen[next] || grid.cells[next] === WALL) continue;
                seen[next] = 1;
                previous[next] = cell;
                queue[tail++] = next;
            }
        }

        return { order: order, path: buildPath(previous, start, end) };
    }

    function dijkstra(start, end) {
        var total = grid.cells.length;
        var distance = new Float64Array(total).fill(Infinity);
        var previous = new Int32Array(total).fill(-1);
        var settled = new Uint8Array(total);
        var order = [];
        var heap = new MinHeap();

        distance[start] = 0;
        heap.push(0, start);

        while (heap.size() > 0) {
            var top = heap.pop();
            var cost = top[0];
            var cell = top[1];
            if (settled[cell]) continue;      /* a stale, more expensive entry */
            settled[cell] = 1;
            order.push(cell);
            if (cell === end) break;

            var around = neighbours(cell);
            for (var i = 0; i < around.length; i++) {
                var next = around[i];
                if (settled[next] || grid.cells[next] === WALL) continue;
                var candidate = cost + stepCost(next);
                if (candidate < distance[next]) {
                    distance[next] = candidate;
                    previous[next] = cell;
                    heap.push(candidate, next);
                }
            }
        }

        return { order: order, path: buildPath(previous, start, end) };
    }


    /* ---- painting -------------------------------------------------------- */

    function paint() {
        if (!size.w || !grid.cols) return;
        var w = size.w;
        var h = size.h;
        var cellW = w / grid.cols;
        var cellH = h / grid.rows;

        ctx.clearRect(0, 0, w, h);

        /* the grid itself */
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var c = 1; c < grid.cols; c++) {
            var gx = Math.round(c * cellW) + 0.5;
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
        }
        for (var r = 1; r < grid.rows; r++) {
            var gy = Math.round(r * cellH) + 0.5;
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
        }
        ctx.stroke();

        for (var cell = 0; cell < grid.cells.length; cell++) {
            var x = (cell % grid.cols) * cellW;
            var y = Math.floor(cell / grid.cols) * cellH;
            var type = grid.cells[cell];

            if (type === WALL) {
                ctx.fillStyle = '#262b36';
                ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
                continue;
            }
            if (type === ROUGH) {
                ctx.fillStyle = 'rgba(143, 178, 255, 0.16)';
                ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
                ctx.fillStyle = 'rgba(143, 178, 255, 0.35)';
                ctx.beginPath();
                ctx.arc(x + cellW / 2, y + cellH / 2, Math.min(cellW, cellH) * 0.10, 0, Math.PI * 2);
                ctx.fill();
            }

            if (animation.rank && animation.rank[cell] >= 0 && animation.rank[cell] < animation.shown) {
                ctx.fillStyle = 'rgba(61, 125, 255, 0.22)';
                ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
            }
        }

        /* the found path */
        if (animation.path.length && animation.pathShown > 0) {
            var points = [];
            for (var p = 0; p < animation.pathShown && p < animation.path.length; p++) {
                var pc = animation.path[p];
                points.push([
                    (pc % grid.cols) * cellW + cellW / 2,
                    Math.floor(pc / grid.cols) * cellH + cellH / 2
                ]);
            }
            ctx.strokeStyle = '#8fb2ff';
            ctx.lineWidth = Math.max(2, Math.min(cellW, cellH) * 0.16);
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.beginPath();
            points.forEach(function (point, index) {
                if (index === 0) ctx.moveTo(point[0], point[1]);
                else ctx.lineTo(point[0], point[1]);
            });
            ctx.stroke();
        }

        /* start and end */
        var radius = Math.min(cellW, cellH) * 0.30;
        var sx = (grid.start % grid.cols) * cellW + cellW / 2;
        var sy = Math.floor(grid.start / grid.cols) * cellH + cellH / 2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();

        var ex = (grid.end % grid.cols) * cellW + cellW / 2;
        var ey = Math.floor(grid.end / grid.cols) * cellH + cellH / 2;
        ctx.strokeStyle = '#3d7dff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ex, ey, radius, 0, Math.PI * 2);
        ctx.stroke();
    }


    /* ---- animation ------------------------------------------------------- */

    function replay(order, path) {
        if (animation.frame) window.cancelAnimationFrame(animation.frame);
        animation.order = order;
        animation.path = path;
        animation.shown = 0;
        animation.pathShown = 0;
        animation.last = 0;
        animation.carry = 0;
        animation.finished = false;
        animation.rank = new Int32Array(grid.cells.length).fill(-1);
        for (var i = 0; i < order.length; i++) animation.rank[order[i]] = i;
        animation.frame = window.requestAnimationFrame(tick);
    }

    function tick(now) {
        if (!animation.last) animation.last = now;
        var elapsed = Math.min(now - animation.last, 120);
        animation.last = now;

        var visitRate = Math.max(60, animation.order.length / 1.4);
        animation.carry += (elapsed / 1000) * visitRate;
        var steps = Math.floor(animation.carry);
        animation.carry -= steps;

        if (animation.shown < animation.order.length) {
            animation.shown = Math.min(animation.order.length, animation.shown + Math.max(1, steps));
            visitedOut.textContent = animation.shown.toLocaleString('en-US');
            paint();
            animation.frame = window.requestAnimationFrame(tick);
            return;
        }

        if (animation.pathShown < animation.path.length) {
            animation.pathShown++;
            lengthOut.textContent = Math.max(0, animation.pathShown - 1) + ' cells';
            paint();
            animation.frame = window.requestAnimationFrame(tick);
            return;
        }

        animation.finished = true;
        animation.frame = null;
        paint();
    }

    function clearPath() {
        if (animation.frame) window.cancelAnimationFrame(animation.frame);
        animation.frame = null;
        animation.order = [];
        animation.path = [];
        animation.rank = null;
        animation.shown = 0;
        animation.pathShown = 0;
        animation.finished = true;
        visitedOut.textContent = '—';
        lengthOut.textContent = '—';
        costOut.textContent = '—';
        paint();
    }

    function run(search) {
        clearPath();
        var result = search(grid.start, grid.end);
        if (!result.path.length) {
            visitedOut.textContent = result.order.length.toLocaleString('en-US');
            lengthOut.textContent = 'no path';
            costOut.textContent = '—';
            animation.order = result.order;
            animation.rank = new Int32Array(grid.cells.length).fill(-1);
            for (var i = 0; i < result.order.length; i++) animation.rank[result.order[i]] = i;
            animation.shown = result.order.length;
            animation.path = [];
            paint();
            return;
        }
        visitedOut.textContent = '0';
        lengthOut.textContent = '0 cells';
        costOut.textContent = String(pathCost(result.path));
        replay(result.order, result.path);
    }


    /* ---- building the grid ----------------------------------------------- */

    function buildGrid() {
        if (!size.w) return;
        var targetCell = 26;
        var cols = Math.max(10, Math.round(size.w / targetCell));
        var rows = Math.max(8, Math.round(size.h / targetCell));

        if (cols === grid.cols && rows === grid.rows && grid.cells) return;

        grid.cols = cols;
        grid.rows = rows;
        grid.cells = new Uint8Array(cols * rows);
        grid.start = (rows >> 1) * cols + 1;
        grid.end = (rows >> 1) * cols + (cols - 2);
        clearPath();
        paint();
    }

    function resetGrid() {
        grid.cells = new Uint8Array(grid.cols * grid.rows);
        grid.start = (grid.rows >> 1) * grid.cols + 1;
        grid.end = (grid.rows >> 1) * grid.cols + (grid.cols - 2);
        clearPath();
        paint();
    }

    function randomWalls() {
        grid.cells = new Uint8Array(grid.cols * grid.rows);
        for (var i = 0; i < grid.cells.length; i++) {
            if (Math.random() < 0.22) grid.cells[i] = WALL;
            else if (Math.random() < 0.10) grid.cells[i] = ROUGH;
        }
        grid.cells[grid.start] = OPEN;
        grid.cells[grid.end] = OPEN;
        clearPath();
        paint();
    }


    /* ---- pointer --------------------------------------------------------- */

    function cellAt(event) {
        var rect = canvas.getBoundingClientRect();
        var x = Math.floor(((event.clientX - rect.left) / rect.width) * grid.cols);
        var y = Math.floor(((event.clientY - rect.top) / rect.height) * grid.rows);
        if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) return -1;
        return y * grid.cols + x;
    }

    function edit(cell) {
        if (cell < 0 || cell === grid.start || cell === grid.end) return;
        var value = draw.tool === 'wall' ? WALL : draw.tool === 'rough' ? ROUGH : OPEN;
        if (grid.cells[cell] === value) return;
        grid.cells[cell] = value;
        clearPath();
    }

    canvas.addEventListener('pointerdown', function (event) {
        var cell = cellAt(event);
        if (cell < 0) return;
        canvas.setPointerCapture(event.pointerId);
        if (cell === grid.start) {
            draw.drag = 'start';
        } else if (cell === grid.end) {
            draw.drag = 'end';
        } else {
            draw.drag = 'paint';
            edit(cell);
        }
        event.preventDefault();
    });

    canvas.addEventListener('pointermove', function (event) {
        if (!draw.drag) return;
        var cell = cellAt(event);
        if (cell < 0) return;
        if (draw.drag === 'start' && cell !== grid.end && grid.cells[cell] !== WALL) {
            grid.start = cell;
            clearPath();
        } else if (draw.drag === 'end' && cell !== grid.start && grid.cells[cell] !== WALL) {
            grid.end = cell;
            clearPath();
        } else if (draw.drag === 'paint') {
            edit(cell);
        }
    });

    function endDrag() {
        draw.drag = null;
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);


    /* ---- controls -------------------------------------------------------- */

    Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (button) {
        button.addEventListener('click', function () {
            draw.tool = button.dataset.tool;
            Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (other) {
                other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
            });
        });
    });

    document.getElementById('path-bfs').addEventListener('click', function () {
        run(bfs);
    });

    document.getElementById('path-dijkstra').addEventListener('click', function () {
        run(dijkstra);
    });

    document.getElementById('path-clear').addEventListener('click', clearPath);
    document.getElementById('path-reset').addEventListener('click', resetGrid);
    document.getElementById('path-random').addEventListener('click', randomWalls);


    /* ---- start ----------------------------------------------------------- */

    size = window.DemoCanvas.track(canvas, function (w, h) {
        size.w = w;
        size.h = h;
        buildGrid();
        paint();
    });

    buildGrid();
    paint();
})();
