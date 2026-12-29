import XCTest
@testable import DriveCore

/// cases.json is written by make-cases.js from trip.js, so both sides must agree.
final class ParityTests: XCTestCase {
    func testSameAsThePage() throws {
        let file = try XCTUnwrap(Bundle.module.url(forResource: "cases", withExtension: "json"))
        let j = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
        let cams = (j["cams"] as! [[Any]]).map { Spot(Point(($0[0] as! NSNumber).doubleValue, ($0[1] as! NSNumber).doubleValue), limit: ($0[2] as! NSNumber).intValue, kind: $0[3] as! String) }
        var hits = 0
        for c in j["ahead"] as! [[String: Any]] {
            func n(_ k: String) -> Double { (c[k] as! NSNumber).doubleValue }
            let got = ahead(cams, from: Point(n("lat"), n("lon")), heading: n("heading"), range: n("range"))
            if let want = c["d"] as? NSNumber { hits += 1; XCTAssertEqual(try XCTUnwrap(got).distance, want.doubleValue, accuracy: 0.01) } else { XCTAssertNil(got) }
        }
        XCTAssertGreaterThan(hits, 30)
        let r = j["reports"] as! [String: Any], now = Date(timeIntervalSince1970: (r["now"] as! NSNumber).doubleValue / 1000)
        let spots = try XCTUnwrap(checkpoints(from: JSONSerialization.data(withJSONObject: r["rows"]!), now: now)), want = r["spots"] as! [[NSNumber]]
        XCTAssertGreaterThan(want.count, 2)
        XCTAssertEqual(spots.count, want.count)
        for (s, w) in zip(spots, want) { XCTAssertEqual(s.at.lat, w[0].doubleValue); XCTAssertEqual(s.at.lon, w[1].doubleValue); XCTAssertEqual(s.until!.timeIntervalSince1970 * 1000, w[2].doubleValue, accuracy: 1000) }
        XCTAssertNil(checkpoints(from: Data("{\"error\":1}".utf8), now: now))
    }

    func testWarnsOnceOnTheWay() {
        var look = Lookout(); let cam = [Spot(Point(13.8, 100.5), limit: 80, kind: "speed")]; var said: [String] = [], now = Date()
        for i in 0..<60 { // 25 m/s north, passing the camera
            let hit = look.see(Point(13.79 + Double(i) * 25 / 111_195, 100.5), speed: 25, course: 0, now: now, cameras: cam, live: [])
            if let w = hit?.warn { said.append(w) }
            now += 1
        }
        XCTAssertEqual(said, ["กล้องความเร็วข้างหน้า 550 เมตร จำกัด 80"])
        XCTAssertNil(look.see(Point(13.795, 100.5), speed: 0, course: nil, now: now, cameras: cam, live: []))
    }
}
