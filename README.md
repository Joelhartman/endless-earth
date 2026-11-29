# endless.earth

The endless.earth map. Railway serves this folder as a website (`npm start`).

- `index.html`: the map (built from `src/` with `node src/build.js`, which needs `npm i three@0.147.0`).
- `map.json`: the players on the map. The morning update rewrites it; an empty list shows the sample test world.
- `src/matcher.js`, `src/update.js`: turn Instagram comments into players (see the "flat.earth Players" Google Sheet).
