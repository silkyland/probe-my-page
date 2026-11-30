# Gotchas (learned the hard way)

## Rendering and timing
- **Hidden / background browser panes render no frames.** CSS transitions and animations stay at their start value and
  `getComputedStyle` lags behind the DOM (an inline `transform: translateX(-100%)` can report an identity matrix for
  seconds). Symptoms: elements "stuck" off-screen in a measurement, rects shifted by exactly one slide width.
  Fixes: set a viewport through the tool (emulation), call `__P.settle()` before measuring, or take any screenshot to force a frame.
- `requestAnimationFrame` is throttled in such panes (a 4 s sample may contain only ~20 frames): never derive easing curves from it.
  Read `transition-duration` / `transition-timing-function` / `animation-*` from computed style instead, and use
  `element.getAnimations()` to see what is running.
- Autoplay moves the active item while you measure: dispatch `mouseover`/`mouseenter` first (`__P.hover(name, true)`) or measure
  autoplay deliberately with `__P.watch`. Measure the *same* item on both sides.
- Timers: the first autoplay tick after load includes script init time; compare the *interval between* ticks, not the first timestamp.
- A property can be set by a transition in progress: wait for `transitionend` or `settle()` before reading final values.

## Interaction
- Prefer `el.click()` and `dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}))` to moving a pointer.
- `:hover`, `:focus-visible`, `:active` styles cannot be switched on from script. Use `__P.rulesFor(el, ['transform','opacity'])`
  to read which rules would apply, or test a single real hover with the tool. Do not build the whole check on pointer simulation.
- Touch/swipe handlers: dispatch `TouchEvent`/`PointerEvent` only if you must; otherwise call the component's method or
  measure the layout of the swiped-to state through its triggers.
- Drag and drop with the mouse tool is slow and flaky; if you need to prove a drag handler, dispatch `pointerdown`/`pointermove`/`pointerup`
  with coordinates or call the library API, and assert on the resulting state.

## Environment
- Page served over HTTP can load `http://127.0.0.1:8777/probe.js`; an HTTPS page cannot (mixed content). Use the HTTP vhost or a local CA.
- The local dev domain may answer differently on HTTP and HTTPS (another app can own the HTTPS vhost): check the page title/markup first.
- Reload after changing the viewport so media queries, `matchMedia` and `window.innerWidth` based code re-run; wait for fonts/images.
- Cached pages: after changing CSS/twig clear the app cache and rebuild the compiled assets before measuring, then confirm the new
  rule exists in the loaded stylesheet (`__P.rulesFor`).
- Database or container restarts during a session can silently change the state under test; re-check preconditions after any surprise.

## Reading results
- Compare semantic values (position inside the component, size, colour, counts, durations); never compare raw DOM or class names.
- Tolerate sub-pixel rounding (1px) and animated items (a moving background image has a different rect at every instant).
- `start` and `left` are the same alignment in LTR; `rgb(0, 0, 0)` and `rgb(0,0,0)` are the same colour (compare.py normalises both).
- Do not "fix" a 7px difference before checking which element is the tallest: one tall item changes the container height for all.

## Reversibility
Take baselines before the change. If the change can be rolled back (migration with `--rollback`, git stash, flag), say how to
restore the old state so the baseline can be re-taken later (other viewports, other pages).
