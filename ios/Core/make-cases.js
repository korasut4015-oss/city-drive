// Writes the shared test cases from trip.js: node ios/Core/make-cases.js
const fs = require('fs'), path = require('path'), t = require('../../trip.js');
let s = 7; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
const cams = JSON.parse(fs.readFileSync(path.join(__dirname, '../../cameras.json'))).list, ahead = [];
for (let i = 0; i < 400; i++) {
  const c = cams[Math.floor(rnd() * cams.length)], lat = c[0] + (rnd() - .5) * .014, lon = c[1] + (rnd() - .5) * .014, heading = rnd() * 360, range = 300 + rnd() * 700;
  const hit = t.cameraAhead(cams, { lat, lon }, heading, range); ahead.push({ lat, lon, heading, range, d: hit ? hit.d : null });
}
const now = 1.8e12, rows = [];
for (let i = 0; i < 40; i++) rows.push({ document: { fields: { lat: { doubleValue: +(13.7 + Math.floor(rnd() * 3) * .01 + rnd() * .002).toFixed(4) }, lon: rnd() < .1 ? { integerValue: '100' } : { doubleValue: 100.5 },
  gone: { booleanValue: rnd() < .15 }, at: { timestampValue: new Date(now - Math.floor(rnd() * 4 * 3600) * 1000).toISOString().replace('Z', '123Z') } } } });
rows.push({ readTime: 'x' });
const spots = t.gatherReports(t.parseReports(rows), now).map(e => [e.lat, e.lon, e.stop]);
fs.writeFileSync(path.join(__dirname, 'Tests/DriveCoreTests/cases.json'), JSON.stringify({ cams, ahead, reports: { now, rows, spots } }));
