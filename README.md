# probe-my-page

A skill for AI coding agents: verify that a UI looks and behaves the same after a change by **injecting a measuring script
into the page** and reading numbers from the DOM (rects, computed styles/transitions, autoplay timing, image weight, per-state
snapshots), instead of driving the mouse and eyeballing screenshots. Save results as JSON and diff before vs after.

- `SKILL.md` the method and rules
- `scripts/probe.js` generic harness (`snapshot`, `motion`, `perItem`, `watch`, `hover`, `resources`, `rulesFor`, `settle`, `save`)
- `scripts/srv.py` local server that serves the harness and stores results
- `scripts/compare.py` tolerant diff of two result files
- `references/gotchas.md` rendering and timing pitfalls (hidden panes, pseudo-classes, HTTPS mixed content, ...)

Works with any browser tool that can run JavaScript in the page (Playwright `page.evaluate`, DevTools, an agent's browser pane).
License: MIT.

## Development

Run the dependency-free regression tests:

```bash
node --test tests/probe.test.js
```
