import Foundation

// The same rules as trip.js, so the phone warns alike with the page open or in the background.

public struct Point: Sendable { public var lat, lon: Double; public init(_ lat: Double, _ lon: Double) { self.lat = lat; self.lon = lon } }

public func metres(_ a: Point, _ b: Point) -> Double {
    let r = Double.pi / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r
    let h = pow(sin(dLat / 2), 2) + cos(a.lat * r) * cos(b.lat * r) * pow(sin(dLon / 2), 2)
    return 12_742_000 * asin(min(1, sqrt(h)))
}

public func bearing(_ a: Point, _ b: Point) -> Double {
    let r = Double.pi / 180, dLon = (b.lon - a.lon) * r
    let y = sin(dLon) * cos(b.lat * r), x = cos(a.lat * r) * sin(b.lat * r) - sin(a.lat * r) * cos(b.lat * r) * cos(dLon)
    return (atan2(y, x) / r + 360).truncatingRemainder(dividingBy: 360)
}

/// A camera, or something reported on the road. `until` is when a report stops counting.
public struct Spot: Sendable {
    public var at: Point, limit: Int, kind: String, until: Date?
    public init(_ at: Point, limit: Int = 0, kind: String, until: Date? = nil) { self.at = at; self.limit = limit; self.kind = kind; self.until = until }
    public var id: String { "\(at.lat),\(at.lon)" }
    public var name: String {
        ["speed": "กล้องความเร็ว", "light": "กล้องไฟแดง", "own": "กล้องที่ปักไว้", "check": "ด่านตรวจ", "crash": "อุบัติเหตุ", "broken": "รถเสีย",
         "flood": "น้ำท่วม", "fire": "ไฟไหม้", "closed": "ถนนปิด", "works": "ก่อสร้าง"][kind] ?? "ระวัง"
    }
}

/// The nearest spot roughly in the direction of travel.
public func ahead(_ spots: [Spot], from pos: Point, heading: Double, range: Double) -> (spot: Spot, distance: Double)? {
    var best: (spot: Spot, distance: Double)?
    let dLat = range / 111_000, dLon = dLat / cos(pos.lat * .pi / 180)
    for s in spots where abs(s.at.lat - pos.lat) <= dLat && abs(s.at.lon - pos.lon) <= dLon {
        let d = metres(pos, s.at)
        if d > range || d >= (best?.distance ?? .infinity) { continue }
        let off = abs((bearing(pos, s.at) - heading + 540).truncatingRemainder(dividingBy: 360) - 180)
        if off < 40 { best = (s, d) }
    }
    return best
}

/// Follows the car and says what is ahead, warning about each spot at most once in three minutes.
public struct Lookout: Sendable {
    private var heading: Double?, from: Point?, warned: [String: Date] = [:]
    public init() {}
    public mutating func see(_ pos: Point, speed: Double, course: Double?, now: Date, cameras: [Spot], live: [Spot]) -> (spot: Spot, distance: Double, warn: String?)? {
        if let course, speed > 2 { heading = course } else if let from, metres(from, pos) > 15 { heading = bearing(from, pos) }
        if from == nil || metres(from!, pos) > 15 { from = pos }
        guard let heading, speed >= 2 else { return nil }
        let range = min(1000, max(300, speed * 22))
        guard let near = ahead(cameras, from: pos, heading: heading, range: range)
            ?? ahead(live.filter { ($0.until ?? .distantFuture) > now }, from: pos, heading: heading, range: range) else { return nil }
        if let last = warned[near.spot.id], now.timeIntervalSince(last) < 180 { return (near.spot, near.distance, nil) }
        warned[near.spot.id] = now
        let m = max(50, Int((near.distance / 50).rounded()) * 50)
        return (near.spot, near.distance, "\(near.spot.name)ข้างหน้า \(m) เมตร" + (near.spot.limit > 0 ? " จำกัด \(near.spot.limit)" : ""))
    }
}

// Checkpoints reported by people using the app, read from Firestore.
public let reportLife: TimeInterval = 3 * 3600

public func reportsQuery(now: Date) -> Data {
    let since = ISO8601DateFormatter().string(from: now.addingTimeInterval(-reportLife))
    return try! JSONSerialization.data(withJSONObject: ["structuredQuery": ["from": [["collectionId": "checkpoints"]], "limit": 200,
        "orderBy": [["field": ["fieldPath": "at"], "direction": "DESCENDING"]],
        "where": ["fieldFilter": ["field": ["fieldPath": "at"], "op": "GREATER_THAN", "value": ["timestampValue": since]]]] as [String: Any]])
}

/// Returns nil when the answer is not a list of reports, so an error never clears what is already known.
public func checkpoints(from data: Data, now: Date) -> [Spot]? {
    guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return nil }
    let iso = ISO8601DateFormatter()
    func number(_ v: Any?) -> Double? {
        guard let v = v as? [String: Any] else { return nil }
        return v["doubleValue"] as? Double ?? (v["doubleValue"] as? Int).map(Double.init) ?? (v["integerValue"] as? String).flatMap(Double.init)
    }
    var list: [(at: Point, gone: Bool, time: Date)] = []
    for row in rows {
        guard let f = (row["document"] as? [String: Any])?["fields"] as? [String: Any], let lat = number(f["lat"]), let lon = number(f["lon"]),
              let stamp = (f["at"] as? [String: Any])?["timestampValue"] as? String,
              let time = iso.date(from: stamp.replacingOccurrences(of: "\\.\\d+", with: "", options: .regularExpression)),
              lat > 5, lat < 21, lon > 97, lon < 106, now.timeIntervalSince(time) <= reportLife else { continue }
        list.append((Point(lat, lon), (f["gone"] as? [String: Any])?["booleanValue"] as? Bool ?? false, time))
    }
    var spots: [Spot] = []
    for r in list.sorted(by: { $0.time < $1.time }) {
        if r.gone { spots.removeAll { metres($0.at, r.at) < 400 }; continue }
        if let i = spots.firstIndex(where: { metres($0.at, r.at) < 400 }) { spots[i].until = r.time + reportLife }
        else { spots.append(Spot(r.at, kind: "check", until: r.time + reportLife)) }
    }
    return spots
}
