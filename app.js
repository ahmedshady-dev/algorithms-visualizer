/* Tabs, and the one canvas helper both demos use.
   Kept separate so sorting.js and pathfinding.js each stay about algorithms. */

(function () {
    'use strict';

    /* ---- tabs ----------------------------------------------------------- */

    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));

    function selectTab(tab) {
        tabs.forEach(function (other) {
            var on = other === tab;
            other.setAttribute('aria-selected', on ? 'true' : 'false');
            other.tabIndex = on ? 0 : -1;
            var panel = document.getElementById(other.dataset.panel);
            if (panel) panel.hidden = !on;
        });
        tab.focus();
    }

    tabs.forEach(function (tab, index) {
        tab.addEventListener('click', function () { selectTab(tab); });
        tab.addEventListener('keydown', function (event) {
            var step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            selectTab(tabs[(index + step + tabs.length) % tabs.length]);
        });
    });

    /* ---- canvas ---------------------------------------------------------
       A canvas has two sizes: the CSS box it occupies and the pixel grid it
       draws into. On a screen with a pixel ratio of 2 the grid must be twice
       the box, or every line comes out soft. This keeps the two in step and
       re-reports the box whenever the layout changes, including when a hidden
       tab becomes visible. */

    window.DemoCanvas = {
        track: function (canvas, onResize) {
            var ctx = canvas.getContext('2d');
            var size = { w: 0, h: 0 };

            function fit() {
                var rect = canvas.getBoundingClientRect();
                var dpr = Math.min(window.devicePixelRatio || 1, 2);
                var w = Math.round(rect.width);
                var h = Math.round(rect.height);
                if (!w || !h) return;
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                size.w = w;
                size.h = h;
                onResize(w, h);
            }

            if (window.ResizeObserver) {
                new ResizeObserver(fit).observe(canvas);
            } else {
                window.addEventListener('resize', fit);
            }
            fit();
            return size;
        }
    };
})();
