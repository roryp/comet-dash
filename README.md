# Comet Dash

A small arcade dodger that runs in the browser. Fly your ship, dodge the falling comets and grab the gold stars for bonus points. It gets faster the longer you survive.

Built as a hands-off end-to-end test by Milo and Neo for Rory Preddy (28 Dec 2026).

## Play

Open `index.html` in any modern browser. It is a single self-contained file: plain HTML, CSS and JavaScript, no build step, no dependencies, no network requests.

- **Phone / touch:** drag anywhere to fly (the ship sits just above your finger). Tap **PLAY** / **PLAY AGAIN**.
- **Desktop:** Arrow keys or WASD to move. Space or Enter to start and restart.

The score goes up with survival time, and each star is worth 50. Your best score is saved in `localStorage` (`cometDash.highScore`).

The playfield adapts to the screen shape, so it fills a portrait phone as well as a landscape desktop window.

## Test

`test.mjs` is a headless Playwright test (desktop 1280x800 with keyboard/mouse, and a 390x844 touch viewport). It checks that the title screen loads, PLAY starts the game, the score increases, a comet hit ends the game, the high score is saved and persists across a reload, restart works (Space and the PLAY AGAIN tap), the canvas fits the mobile viewport, and there are no console errors.

```bash
npm install playwright   # or point the import in test.mjs at an existing install
node test.mjs
```

The test uses Google Chrome at `/usr/bin/google-chrome`; change `executablePath` if yours is elsewhere.
