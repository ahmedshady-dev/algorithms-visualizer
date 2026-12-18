/* =========================================================================
   Sorting visualizer
   -------------------------------------------------------------------------
   Each algorithm is a generator. It walks the array exactly as the textbook
   version does, but instead of drawing anything it yields a step:

       { t: 'compare', i, j }   look at two positions
       { t: 'swap',    i, j }   exchange two values
       { t: 'write',   i, v }   put a value into a position
       { t: 'sorted',  i }      this position is final

   One animation loop pulls those steps and paints. The counters are the real
   cost of the run: comparisons and writes, counted as they happen.
   ========================================================================= */

(function () {
    'use strict';

    var canvas = document.getElementById('sort-canvas');
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    var size = { w: 0, h: 0 };

    var algoSelect = document.getElementById('sort-algorithm');
    var sizeInput = document.getElementById('sort-size');
    var sizeOut = document.getElementById('size-out');
    var speedInput = document.getElementById('sort-speed');
    var speedOut = document.getElementById('speed-out');
    var runButton = document.getElementById('sort-run');
    var shuffleButton = document.getElementById('sort-shuffle');
    var note = document.getElementById('sort-note');
    var statCompares = document.getElementById('stat-compares');
    var statWrites = document.getElementById('stat-writes');
    var statStatus = document.getElementById('stat-status');

    var COLORS = {
        idle: 'rgba(244, 246, 250, 0.20)',
        compare: '#ffffff',
        write: '#8fb2ff',
        sorted: '#3d7dff'
    };

    var NOTES = {
        bubble: 'Bubble sort compares neighbours and swaps them when they are out of order. About n²/2 comparisons on average, stable, in place. It is here because it is the easiest to watch, not because it is fast.',
        insertion: 'Insertion sort grows a sorted prefix and slides each new value into place. Quadratic on shuffled data, close to linear when the data is nearly sorted, which is why real libraries still use it for small ranges.',
        selection: 'Selection sort scans the rest of the array for the smallest value and swaps it into place. Always about n²/2 comparisons, but at most n−1 swaps, which mattered when a write was the expensive part.',
        merge: 'Merge sort splits the array in half, sorts each half, then merges the two sorted halves. O(n log n) every time and stable, at the cost of a second array of the same size.',
        quick: 'Quick sort partitions around the last value, then sorts each side. O(n log n) on average but O(n²) when the input is already sorted or already reversed, which is why production versions choose the pivot more carefully.'
    };

    var state = {
        values: [],
        sorted: new Set(),
        compare: [],
        write: [],
        generator: null,
        running: false,
        finished: false,
        comparisons: 0,
        writes: 0,
        frame: null,
        lastTime: 0,
        carry: 0
    };


    /* ---- the five algorithms -------------------------------------------- */

    function* bubbleSort(a) {
        for (var end = a.length - 1; end > 0; end--) {
            var swapped = false;
            for (var i = 0; i < end; i++) {
                yield { t: 'compare', i: i, j: i + 1 };
                if (a[i] > a[i + 1]) {
                    var tmp = a[i];
                    a[i] = a[i + 1];
                    a[i + 1] = tmp;
                    yield { t: 'swap', i: i, j: i + 1 };
                    swapped = true;
                }
            }
            yield { t: 'sorted', i: end };
            if (!swapped) {
                for (var k = end - 1; k >= 0; k--) yield { t: 'sorted', i: k };
                return;
            }
        }
        yield { t: 'sorted', i: 0 };
    }

    function* insertionSort(a) {
        for (var i = 1; i < a.length; i++) {
            var value = a[i];
            var j = i - 1;
            while (j >= 0) {
                yield { t: 'compare', i: j, j: i };
                if (a[j] <= value) break;
                a[j + 1] = a[j];
                yield { t: 'write', i: j + 1, v: a[j] };
                j--;
            }
            if (a[j + 1] !== value) {
                a[j + 1] = value;
                yield { t: 'write', i: j + 1, v: value };
            }
            yield { t: 'sorted', i: i };
        }
        if (a.length) yield { t: 'sorted', i: 0 };
    }

    function* selectionSort(a) {
        for (var i = 0; i < a.length; i++) {
            var smallest = i;
            for (var j = i + 1; j < a.length; j++) {
                yield { t: 'compare', i: j, j: smallest };
                if (a[j] < a[smallest]) smallest = j;
            }
            if (smallest !== i) {
                var tmp = a[i];
                a[i] = a[smallest];
                a[smallest] = tmp;
                yield { t: 'swap', i: i, j: smallest };
            }
            yield { t: 'sorted', i: i };
        }
    }

    function* mergeSort(a) {
        yield* mergeRange(a, 0, a.length - 1);
    }

    function* mergeRange(a, low, high) {
        if (low >= high) {
            if (low === high) yield { t: 'sorted', i: low };
            return;
        }
        var mid = (low + high) >> 1;
        yield* mergeRange(a, low, mid);
        yield* mergeRange(a, mid + 1, high);

        var left = a.slice(low, mid + 1);
        var right = a.slice(mid + 1, high + 1);
        var i = 0;
        var j = 0;
        var k = low;

        while (i < left.length && j < right.length) {
            yield { t: 'compare', i: low + i, j: mid + 1 + j };
            if (left[i] <= right[j]) {
                a[k] = left[i++];
            } else {
                a[k] = right[j++];
            }
            yield { t: 'write', i: k, v: a[k] };
            k++;
        }
        while (i < left.length) {
            a[k] = left[i++];
            yield { t: 'write', i: k, v: a[k] };
            k++;
        }
        while (j < right.length) {
            a[k] = right[j++];
            yield { t: 'write', i: k, v: a[k] };
            k++;
        }
    }

    function* quickSort(a) {
        yield* quickRange(a, 0, a.length - 1);
    }

    function* quickRange(a, low, high) {
        if (low >= high) {
            if (low === high) yield { t: 'sorted', i: low };
            return;
        }
        var pivot = a[high];
        var store = low;
        for (var j = low; j < high; j++) {
            yield { t: 'compare', i: j, j: high };
            if (a[j] < pivot) {
                if (store !== j) {
                    var tmp = a[store];
                    a[store] = a[j];
                    a[j] = tmp;
                    yield { t: 'swap', i: store, j: j };
                }
                store++;
            }
        }
        var last = a[store];
        a[store] = a[high];
        a[high] = last;
        yield { t: 'swap', i: store, j: high };
        yield { t: 'sorted', i: store };

        yield* quickRange(a, low, store - 1);
        yield* quickRange(a, store + 1, high);
    }

    var ALGORITHMS = {
        bubble: bubbleSort,
        insertion: insertionSort,
        selection: selectionSort,
        merge: mergeSort,
        quick: quickSort
    };


    /* ---- the array ------------------------------------------------------- */

    function shuffle() {
        var n = Number(sizeInput.value);
        var values = [];
        for (var i = 1; i <= n; i++) values.push(i);
        for (var j = n - 1; j > 0; j--) {
            var k = Math.floor(Math.random() * (j + 1));
            var tmp = values[j];
            values[j] = values[k];
            values[k] = tmp;
        }
        state.values = values;
        state.sorted = new Set();
        state.compare = [];
        state.write = [];
        state.comparisons = 0;
        state.writes = 0;
        state.finished = false;
        updateCounters();
        statStatus.textContent = 'ready';
        paint();
    }

    function updateCounters() {
        statCompares.textContent = state.comparisons.toLocaleString('en-US');
        statWrites.textContent = state.writes.toLocaleString('en-US');
    }

    function stepsPerSecond() {
        /* The slider runs from about 5 steps a second to about 1600, on a
           curve, because equal steps on a straight slider are useless: the
           interesting range is all crowded at the slow end. */
        return Math.round(Math.pow(10, 0.7 + (Number(speedInput.value) / 100) * 2.5));
    }

    function updateSpeedLabel() {
        speedOut.textContent = stepsPerSecond().toLocaleString('en-US') + ' steps/s';
    }


    /* ---- painting -------------------------------------------------------- */

    function paint() {
        if (!size.w) return;
        var w = size.w;
        var h = size.h;
        var pad = 10;
        var values = state.values;
        var n = values.length;

        ctx.clearRect(0, 0, w, h);
        if (!n) return;

        var gap = n > 60 ? 1 : 2;
        var barWidth = (w - gap * (n + 1)) / n;
        var maxValue = n;
        var usable = h - pad * 2;

        for (var i = 0; i < n; i++) {
            var barHeight = Math.max(2, (values[i] / maxValue) * usable);
            var x = gap + i * (barWidth + gap);
            var y = h - pad - barHeight;

            var color = COLORS.idle;
            if (state.sorted.has(i)) color = COLORS.sorted;
            if (state.write.indexOf(i) !== -1) color = COLORS.write;
            if (state.compare.indexOf(i) !== -1) color = COLORS.compare;

            ctx.fillStyle = color;
            ctx.fillRect(x, y, barWidth, barHeight);
        }
    }


    /* ---- running --------------------------------------------------------- */

    function applyStep(step) {
        if (step.t === 'compare') {
            state.comparisons++;
            state.compare = [step.i, step.j];
            state.write = [];
        } else if (step.t === 'swap') {
            state.writes += 2;
            state.compare = [];
            state.write = [step.i, step.j];
        } else if (step.t === 'write') {
            state.writes++;
            state.compare = [];
            state.write = [step.i];
        } else if (step.t === 'sorted') {
            state.sorted.add(step.i);
            state.compare = [];
            state.write = [];
        }
    }

    function tick(now) {
        if (!state.running) return;
        if (!state.lastTime) state.lastTime = now;

        var elapsed = Math.min(now - state.lastTime, 200);
        state.lastTime = now;
        state.carry += (elapsed / 1000) * stepsPerSecond();

        var budget = Math.min(Math.floor(state.carry), 20000);
        state.carry -= budget;

        while (budget-- > 0) {
            var next = state.generator.next();
            if (next.done) {
                finish();
                return;
            }
            applyStep(next.value);
        }

        updateCounters();
        paint();
        state.frame = window.requestAnimationFrame(tick);
    }

    function start() {
        if (state.finished) shuffle();
        state.generator = ALGORITHMS[algoSelect.value](state.values);
        state.running = true;
        state.lastTime = 0;
        state.carry = 0;
        runButton.textContent = 'Stop';
        statStatus.textContent = 'sorting';
        state.frame = window.requestAnimationFrame(tick);
    }

    function stop(label) {
        state.running = false;
        if (state.frame) window.cancelAnimationFrame(state.frame);
        state.frame = null;
        runButton.textContent = 'Sort';
        if (label) statStatus.textContent = label;
        updateCounters();
        paint();
    }

    function finish() {
        state.finished = true;
        state.sorted = new Set(state.values.map(function (_, index) { return index; }));
        state.compare = [];
        state.write = [];
        stop('sorted');
        runButton.textContent = 'Sort again';
        paint();
    }


    /* ---- wiring ---------------------------------------------------------- */

    runButton.addEventListener('click', function () {
        if (state.running) {
            stop('stopped');
            runButton.textContent = 'Sort';
        } else {
            start();
        }
    });

    shuffleButton.addEventListener('click', function () {
        if (state.running) stop('ready');
        shuffle();
        runButton.textContent = 'Sort';
    });

    sizeInput.addEventListener('input', function () {
        sizeOut.textContent = sizeInput.value;
        if (state.running) stop('ready');
        shuffle();
        runButton.textContent = 'Sort';
    });

    speedInput.addEventListener('input', updateSpeedLabel);

    algoSelect.addEventListener('change', function () {
        if (state.running) stop('ready');
        shuffle();
        runButton.textContent = 'Sort';
        note.textContent = NOTES[algoSelect.value];
    });

    note.textContent = NOTES[algoSelect.value];
    sizeOut.textContent = sizeInput.value;
    updateSpeedLabel();

    size = window.DemoCanvas.track(canvas, function (w, h) {
        size.w = w;
        size.h = h;
        paint();
    });

    shuffle();
})();
