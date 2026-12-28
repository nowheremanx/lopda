# Real streets as a game map

Pick a place; its real street plan becomes a map for 单王 / Courier (`registry/apps/courier-king`), and the game runs on it
in the page. An experiment: can a generated map be ridden as well as one of the game's thirteen, which were drawn by hand?

```sh
python3 -m http.server 8086                    # from the repo root
# http://localhost:8086/experiments/street-game/          ?place=big for a made-up city, no network; ?at=39.908,116.461
node experiments/street-game/check.mjs         # the made-up cities against the hand-drawn maps
```

| File | What |
| --- | --- |
| `roads.js` | the named streets of a vector tile |
| `generate.js` | the generator: join, pick, meet, pull, dress (its header says how) |
| `judge.js` | the questions the game's own test asks of a map, and a scripted rider |
| `play.js` | the game's page with the map put in; the game itself is not changed |
| `fake-cities.js` | three made-up cities to try it on |

Tiles come from `vector.openstreetmap.org` for the place being looked at, at most a few at a time, with the credit on the
page ([policy](https://operations.osmfoundation.org/policies/vector/)); no map data is in the repo.

**Not there yet.** Water, landmarks, stairs and one-way streets. Street names only where the game's small font has every character.
