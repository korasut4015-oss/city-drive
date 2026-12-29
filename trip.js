// Trip maths, kept free of the page so it can be tested alone. Speeds are m/s, distances m, times ms.
const MOVING = 1;          // below this, GPS drift looks like movement
const MAX_ACCURACY = 50;   // ignore fixes worse than this
const MAX_PLAUSIBLE = 70;  // about 250 km/h: anything faster is a GPS jump

function metres(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const newTrip = () => ({ distance: 0, moving: 0, max: 0, elapsed: 0 });

// Adds one fix to the trip. Returns the speed to show, or null when the fix is unusable.
function addFix(trip, last, fix) {
  if (fix.accuracy > MAX_ACCURACY) return null;
  const dt = last ? fix.time - last.time : 0;
  const d = dt > 0 ? metres(last, fix) : 0;
  const implied = dt > 0 ? d / (dt / 1000) : 0;
  const measured = Number.isFinite(fix.speed) && fix.speed >= 0;
  // After a gap (tunnel, app in background) only the distance between the two points is known.
  const pace = measured && dt <= 10000 ? fix.speed : implied;
  if (dt > 0 && pace >= MOVING && implied < MAX_PLAUSIBLE) {
    trip.distance += d;
    trip.moving += dt;
  }
  let speed = measured ? fix.speed : implied;
  if (speed >= MAX_PLAUSIBLE) return null;
  if (speed < MOVING) speed = 0;
  trip.max = Math.max(trip.max, speed);
  return speed;
}

function bearing(a, b) {
  const r = Math.PI / 180, dLon = (b.lon - a.lon) * r;
  const y = Math.sin(dLon) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos(dLon);
  return (Math.atan2(y, x) / r + 360) % 360;
}

// Cameras are [lat, lon, limit in km/h or 0, kind]; kind is 'speed', 'light', 'own' (saved by the driver) or a live event.
// Returns the nearest one roughly in the direction of travel, or null.
function cameraAhead(cams, pos, heading, range) {
  let best = null;
  const dLat = range / 111000, dLon = dLat / Math.cos(pos.lat * Math.PI / 180);
  for (const c of cams) {
    if (Math.abs(c[0] - pos.lat) > dLat || Math.abs(c[1] - pos.lon) > dLon) continue;
    const p = { lat: c[0], lon: c[1] }, d = metres(pos, p);
    if (d > range || (best && d >= best.d)) continue;
    const off = Math.abs((bearing(pos, p) - heading + 540) % 360 - 180);
    if (off < 40) best = { d, limit: c[2], kind: c[3], id: c[0] + ',' + c[1] };
  }
  return best;
}

// Every camera mapped in Thailand. The request carries no position.
const CAMERA_URL = 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(
  '[out:json][timeout:60];area["ISO3166-1"="TH"]["admin_level"="2"]->.th;' +
  'relation["type"="enforcement"](area.th)->.r;.r out body;' +
  '(node["highway"="speed_camera"](area.th);node(r.r:"device"););out body;');

function parseCameras(json) {
  const info = {}, out = [], limitOf = t => { const n = parseInt(t.maxspeed, 10); return n >= 20 && n <= 130 ? n : 0 };
  for (const e of json.elements) if (e.type === 'relation')
    for (const m of e.members || []) if (m.role === 'device') info[m.ref] = e.tags || {};
  for (const e of json.elements) if (e.type === 'node') {
    const tags = e.tags || {}, r = info[e.id] || {}, what = r.enforcement;
    if (tags.highway !== 'speed_camera' && !['maxspeed', 'average_speed', 'traffic_signals'].includes(what)) continue;
    out.push([+e.lat.toFixed(5), +e.lon.toFixed(5), limitOf(tags) || limitOf(r), what === 'traffic_signals' ? 'light' : 'speed']);
  }
  return out;
}

// Drops a second pole of the same kind within 60 m, so one spot warns once.
function mergeCameras(a, b) {
  const out = [];
  for (const c of a.concat(b)) {
    const twin = out.find(o => o[3] === c[3] && Math.abs(o[0] - c[0]) < .001 && metres({ lat: o[0], lon: o[1] }, { lat: c[0], lon: c[1] }) < 60);
    if (!twin) out.push(c.slice()); else if (!twin[2]) twin[2] = c[2];
  }
  return out;
}

// MapAtlas Camera Index. It gives every red-light camera a limit of 140, which no Thai road has, so those limits are dropped.
function parseAtlas(json) {
  return mergeCameras(json.features.map(f => {
    const [lon, lat] = f.geometry.coordinates, p = f.properties, light = p.class === 'signal';
    return [lat, lon, !light && p.limitKph >= 20 && p.limitKph <= 120 ? p.limitKph : 0, light ? 'light' : 'speed'];
  }), []);
}

// Live reports from iTIC. Times are Thai local time.
const EVENTS_URL = 'https://event.longdo.com/feed/json', EVENT_KINDS = { 9: 'check', 3: 'crash', 1: 'broken', 6: 'flood', 15: 'fire', 19: 'closed', 2: 'works' };
function parseEvents(json, now) {
  const time = s => Date.parse(String(s).replace(' ', 'T') + (String(s).length > 10 ? '' : 'T23:59:59') + '+07:00');
  return json.map(e => ({ lat: +e.latitude, lon: +e.longitude, kind: EVENT_KINDS[e.type], title: String(e.title || '').trim(), text: String(e.description || '').trim(), start: time(e.start), stop: time(e.stop) }))
    .filter(e => e.kind && e.lat > 5 && e.lat < 21 && e.lon > 97 && e.lon < 106 && e.start <= now && e.stop > now);
}

// Checkpoints reported by people using this app. A report lasts three hours; "gone" clears what was reported there before it.
const REPORT_LIFE = 3 * 36e5;
function reportsQuery(now) {
  return { structuredQuery: { from: [{ collectionId: 'checkpoints' }], orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 200,
    where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: new Date(now - REPORT_LIFE).toISOString() } } } } };
}
function reportWrite(project, id, r) { // the server stamps the time
  return { writes: [{ update: { name: `projects/${project}/databases/(default)/documents/checkpoints/${id}`,
    fields: { lat: { doubleValue: r.lat }, lon: { doubleValue: r.lon }, gone: { booleanValue: r.gone } } },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] };
}
function parseReports(rows) {
  const num = v => v ? Number(v.doubleValue !== undefined ? v.doubleValue : v.integerValue) : NaN;
  return rows.filter(r => r.document).map(r => r.document.fields).map(f => ({ lat: num(f.lat), lon: num(f.lon), gone: !!(f.gone && f.gone.booleanValue), at: Date.parse(f.at && f.at.timestampValue) }))
    .filter(r => r.lat > 5 && r.lat < 21 && r.lon > 97 && r.lon < 106 && r.at);
}
function gatherReports(list, now) {
  let spots = [];
  for (const r of list.slice().sort((a, b) => a.at - b.at)) {
    if (now - r.at > REPORT_LIFE) continue;
    const near = s => metres(s, r) < 400;
    if (r.gone) { spots = spots.filter(s => !near(s)); continue }
    const spot = spots.find(near);
    if (spot) { spot.count++; spot.at = r.at } else spots.push({ lat: r.lat, lon: r.lon, count: 1, at: r.at });
  }
  return spots.map(s => ({ lat: s.lat, lon: s.lon, kind: 'check', crowd: true, title: 'ด่านตรวจ', start: s.at, stop: s.at + REPORT_LIFE,
    text: `ผู้ใช้แอพแจ้ง ${s.count} ครั้ง ล่าสุด ${Math.max(0, Math.round((now - s.at) / 6e4))} นาทีที่แล้ว` }));
}

if (typeof module !== 'undefined') module.exports = { metres, newTrip, addFix, bearing, cameraAhead, parseCameras, CAMERA_URL, mergeCameras, parseAtlas, parseEvents, reportsQuery, reportWrite, parseReports, gatherReports };
