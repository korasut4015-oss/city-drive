// Refreshes the bundled camera list: node update-cameras.js [saved-overpass-answer.json]
const fs = require('fs'), { CAMERA_URL, parseCameras } = require('./trip.js');
(async () => {
  let json;
  if (process.argv[2]) json = JSON.parse(fs.readFileSync(process.argv[2]));
  else { const r = await fetch(CAMERA_URL, { headers: { 'User-Agent': 'city-drive-app' } }); if (!r.ok) throw Error('HTTP ' + r.status); json = await r.json() }
  const list = parseCameras(json);
  if (!list.length) throw Error('no cameras in the answer');
  fs.writeFileSync(__dirname + '/cameras.json', JSON.stringify({ at: Date.now(), list }));
  console.log(list.length + ' cameras');
})().catch(e => { console.error(e.message); process.exit(1) });
