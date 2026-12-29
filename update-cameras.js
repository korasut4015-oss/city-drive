// Refreshes the bundled camera lists: node update-cameras.js [saved TH.geojson] [saved Overpass answer]
// Two files, because the sources have different licences: MapAtlas is CC BY 4.0, OpenStreetMap is ODbL.
const fs = require('fs'), { parseAtlas, parseCameras, CAMERA_URL } = require('./trip.js');
const ATLAS = 'https://mapatlas.eu/data/camera-index/TH.geojson';
const read = async (file, url) => {
  if (file) return JSON.parse(fs.readFileSync(file));
  const r = await fetch(url); if (!r.ok) throw Error('HTTP ' + r.status); return r.json();
};
const write = (name, at, list) => {
  if (!list.length || !(at > 0)) throw Error('no cameras in the answer for ' + name);
  fs.writeFileSync(__dirname + '/' + name, JSON.stringify({ at, list }));
  console.log(`${name}: ${list.length} cameras, ${new Date(at).toISOString().slice(0, 10)}`);
};
(async () => {
  const atlas = await read(process.argv[2], ATLAS); write('cameras.json', Date.parse(atlas.snapshot), parseAtlas(atlas));
  const osm = await read(process.argv[3], CAMERA_URL); write('cameras-osm.json', Date.parse(osm.osm3s.timestamp_osm_base), parseCameras(osm));
})().catch(e => { console.error(e.message); process.exit(1) });
