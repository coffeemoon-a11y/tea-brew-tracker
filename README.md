# Tea brew tracker

A web app for finding the water temperature, pot size and water hardness that suit each Chinese tea. It works on iPhone and Android from a link, and can be added to the home screen.

## How it works

1. Pick a tea, a pot size, and soft, medium or hard water.
2. The app suggests a temperature, leaf amount and first steep. The first suggestion comes from a published guide, linked in the app.
3. Time each steep, then rate the brew and add a comment.
4. The next suggestion follows your ratings. It changes one thing at a time.
5. To find what suits you, start a guided test of two temperatures (10°C apart), two waters or two pot sizes: four brews, two each way, with everything else the same. Eight brews give a surer answer.

Suggestions come from fixed rules in `engine.js`, not from an AI model, so the same brews always give the same answer. Brews stay in the browser. There are no accounts and no tracking, and the page contacts no other site. `_headers` holds the security rules for the host.

## Files

| File | What it holds |
|---|---|
| `teas.js` | Starting points for 28 teas, each with its source |
| `engine.js` | The rules: reading comments, ranking combinations, suggesting the next brew |
| `link.js` | Reads a tea's name and type from a product link, and doses from pasted packet text |
| `card.js` | Packs one brew into a link, and checks any card before it is shown |
| `lang.js`, `zh.js` | English, Traditional and Simplified Chinese. `zh.js` is made by `npm run zh` from `tools/zh-source.js` |
| `app.js`, `index.html`, `style.css` | The page |
| `mcp/` | The tools for AI assistants |
| `sw.js`, `manifest.webmanifest` | Offline use and home screen install |
| `test/` | Rule tests, and labelled comments that score the comment reader |

## Use it from an AI assistant

`mcp/` holds a small server for the Model Context Protocol, the common way to give an assistant such as Claude new tools. The assistant does the talking, and the app's rules decide the numbers. It has three tools: list the teas, suggest the next brew, and compare past brews. A comment never counts by itself: the server hands back a question for the person instead.

    cd mcp && npm ci && npm test

Then add it to an assistant that runs on the same computer. For Claude Code:

    claude mcp add tea-brew -- node /full/path/to/tea-brew-tracker/mcp/server.js

It uses no network and stores nothing. It cannot see the brews saved in the app on a phone, so the person describes them in the chat.

## Run and test

    python3 -m http.server 8000      # then open http://localhost:8000
    npm test                         # rules, link reader, comment scores
    npm run score                    # comment scores in full, with every miss
    npm ci && npx playwright install chromium webkit
    npm run test:browser             # uses the app at phone sizes, in Chrome's and Safari's engines
    npm run test:access              # accessibility: axe on every screen, and the layout at twice the text size

GitHub runs all of these on every push. Safari's engine on Linux is close to an iPhone, but it is not one.

## Known limits

- The comment reader matches phrases, not meaning. On 57 sentences from real tea reviews, labelled before it was run on them, it read 51 correctly, found 16 of 21 faults and raised 1 false alarm. The first version read 48, found 20 of 21 and raised 7. So it now misses a little more and misleads much less (30 December 2026). The reviews are other people's words, so they are not in this repository.
- Chinese comments that say the tea was only a little weak were often missed. On 36 more sentences from real Chinese tea pages, labelled before the changed reader was run on them, it read 30 correctly (was 24), found 14 of 19 faults (was 8) and raised 1 false alarm (unchanged). One more phrase, 特别淡, was added after that score (31 December 2026). These are also other people's words, so they are not in this repository.
- `test/comments-held.json` was written before the reader was rebuilt, but by the same author, and its score (57 of 60) flatters the reader.
- The app only uses the reader to ask a question, such as "Was it bitter?", and counts nothing until the person answers yes.
- The guided test is small. With four cups, luck alone can put both cups of one kind above both of the other up to one time in three, and the app says so. With eight it is under 3 in 100. The drinker knows how each cup was made, so expectation can sway the scores. The 10°C gap is a choice, not a finding.
- The starting points differ between guides. Each tea uses one guide, not an average.
- Hardness and pot size change the tips and which brews are compared. They do not change the starting numbers, because no source found gives a reliable figure for that.
- Adding a tea from a link reads only the link's own words. A web page may not open a shop's page, and Amazon refuses automated reading. Short links such as `amzn.eu` hold no name, so the person types it.
- The Chinese was written by Claude and turned into Traditional characters by OpenCC with a list of corrections. No fluent reader has checked it yet. Notes on brew cards stay in the language they were written in.
- The accessibility checks are automatic. Nobody has used the app with VoiceOver or TalkBack yet. The four tabs at the bottom grow only a little with the text size, so that they stay on one line.
- Brew cards pass from person to person as links. There is no public list of cards, and nothing is stored online. A card's text has not been checked by anyone, so the app shows it as plain text only.
