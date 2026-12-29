import ActivityKit
import SwiftUI
import WidgetKit

@main struct CityDriveWidgets: WidgetBundle { var body: some Widget { DriveCard() } }

struct DriveCard: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DriveAttributes.self) { c in
            Card(car: c.attributes.car, s: c.state, lost: c.isStale).activityBackgroundTint(Color(red: 0.05, green: 0.04, blue: 0.11)).activitySystemActionForegroundColor(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Speed(s: c.state, lost: c.isStale, size: 40) }
                DynamicIslandExpandedRegion(.trailing) { Image(c.attributes.car).resizable().scaledToFit().frame(height: 48) }
                DynamicIslandExpandedRegion(.bottom) { Ahead(s: c.state) }
            } compactLeading: { Text(c.isStale ? "--" : "\(c.state.speed)").bold().foregroundStyle(c.state.tint) }
              compactTrailing: { c.state.alert == nil ? Image(systemName: "car.fill") : Image(systemName: c.state.symbol) }
              minimal: { Text(c.isStale ? "--" : "\(c.state.speed)").bold().foregroundStyle(c.state.tint) }
        }
        .supplementalActivityFamilies([.small]) // the size CarPlay uses
    }
}

extension DriveAttributes.ContentState {
    var tint: Color { speed > limit ? Color(red: 1, green: 0.35, blue: 0.38) : .white }
    var symbol: String { kind == "check" ? "shield.fill" : ["speed", "light", "own"].contains(kind) ? "camera.fill" : "exclamationmark.triangle.fill" }
}

struct Card: View {
    @Environment(\.activityFamily) private var family
    let car: String, s: DriveAttributes.ContentState, lost: Bool
    var body: some View {
        let small = family == .small
        VStack(alignment: .leading, spacing: small ? 2 : 8) {
            HStack { Speed(s: s, lost: lost, size: small ? 38 : 52); Spacer(minLength: 4); Image(car).resizable().scaledToFit().frame(maxHeight: small ? 44 : 72) }
            Ahead(s: s)
        }.padding(small ? 8 : 16).foregroundStyle(.white)
    }
}

struct Speed: View {
    let s: DriveAttributes.ContentState, lost: Bool, size: CGFloat
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(lost ? "--" : "\(s.speed)").font(.custom("LINESeedSansTH-ExtraBold", size: size)).foregroundStyle(lost ? .white : s.tint)
            Text("กม./ชม.").font(.custom("LINESeedSansTH-Regular", size: 11, relativeTo: .caption2)).foregroundStyle(.secondary)
        }.lineLimit(1).minimumScaleFactor(0.6)
    }
}

struct Ahead: View {
    let s: DriveAttributes.ContentState
    var body: some View {
        Group {
            if let alert = s.alert, let m = s.metres { Label("\(alert) \(m) ม.", systemImage: s.symbol).foregroundStyle(Color(red: 1, green: 0.83, blue: 0.13)) }
            else { Label("เตือนเกิน \(s.limit)", systemImage: "gauge.with.needle").foregroundStyle(.secondary) }
        }.font(.custom("LINESeedSansTH-ExtraBold", size: 17, relativeTo: .headline)).lineLimit(1).minimumScaleFactor(0.6)
    }
}

#Preview("ด่าน", as: .content, using: DriveAttributes(car: "car-f3f4f5")) { DriveCard() } contentStates: {
    DriveAttributes.ContentState(speed: 86, limit: 90, alert: "ด่านตรวจ", kind: "check", metres: 300)
}
