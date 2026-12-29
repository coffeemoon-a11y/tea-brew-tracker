# Tea brew tracker

A web app for finding the water temperature, pot size and water hardness that suit each Chinese tea. It works on iPhone and Android from a link, and can be added to the home screen.

## How it works

1. Pick a tea, a pot size, and soft, medium or hard water.
2. The app suggests a temperature, leaf amount and first steep. The first suggestion comes from a published guide, linked in the app.
3. Time each steep, then rate the brew and add a comment.
4. The next suggestion follows your ratings. It changes one thing at a time.

Suggestions come from fixed rules in `engine.js`, not from an AI model, so the same brews always give the same answer. Brews stay in the browser. There are no accounts and no tracking.

## Files

| File | What it holds |
|---|---|
| `teas.js` | Starting points for 17 teas, each with its source |
| `engine.js` | The rules: reading comments, ranking combinations, suggesting the next brew |
| `app.js`, `index.html`, `style.css` | The page |
| `sw.js`, `manifest.webmanifest` | Offline use and home screen install |
| `test/` | Rule tests, and labelled comments that score the comment reader |

## Run and test

    python3 -m http.server 8000      # then open http://localhost:8000
    node --test test/engine.test.js
    node test/comments.js

## Known limits

- The comment reader finds words, not meaning. It reads 29 of the 30 labelled comments correctly, but its word list was adjusted using that same set, so expect less on real comments.
- The starting points differ between guides. Each tea uses one guide, not an average.
- Hardness and pot size change the tips and which brews are compared. They do not change the starting numbers, because no source found gives a reliable figure for that.
- Comments are not shared between people yet.
