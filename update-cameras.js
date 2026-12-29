// Refreshes the bundled camera list: node update-cameras.js [saved TH.geojson]
const fs = require('fs'), { parseAtlas } = require('./trip.js');
const URL = 'https://mapatlas.eu/data/camera-index/TH.geojson'; // CC BY 4.0
(async () => {
  let json;
  if (process.argv[2]) json = JSON.parse(fs.readFileSync(process.argv[2]));
  else { const r = await fetch(URL); if (!r.ok) throw Error('HTTP ' + r.status); json = await r.json() }
  const list = parseAtlas(json);
  if (!list.length) throw Error('no cameras in the answer');
  fs.writeFileSync(__dirname + '/cameras.json', JSON.stringify({ at: Date.parse(json.snapshot), list }));
  console.log(`${list.length} cameras, snapshot ${json.snapshot}`);
})().catch(e => { console.error(e.message); process.exit(1) });
