import SwiftUI
import WidgetKit

private struct PrayerEntry: TimelineEntry {
    let date: Date
    let prayerName: String
    let prayerDate: Date
}

private struct PrayerProvider: TimelineProvider {
    func placeholder(in context: Context) -> PrayerEntry {
        PrayerEntry(date: Date(), prayerName: "Maghrib", prayerDate: Date().addingTimeInterval(3600))
    }

    func getSnapshot(in context: Context, completion: @escaping (PrayerEntry) -> Void) {
        completion(readEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PrayerEntry>) -> Void) {
        let entry = readEntry()
        let refresh = max(entry.prayerDate.addingTimeInterval(30), Date().addingTimeInterval(15 * 60))
        completion(Timeline(entries: [entry], policy: .after(refresh)))
    }

    private func readEntry() -> PrayerEntry {
        let defaults = UserDefaults(suiteName: "group.com.example.DarulIlm")
        return PrayerEntry(
            date: Date(),
            prayerName: defaults?.string(forKey: "nextPrayerName") ?? "Open Darul Ilm",
            prayerDate: defaults?.object(forKey: "nextPrayerDate") as? Date ?? Date()
        )
    }
}

private struct PrayerWidgetView: View {
    let entry: PrayerEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("NEXT PRAYER", systemImage: "moon.stars.fill")
                .font(.caption2.weight(.bold))
                .foregroundStyle(.secondary)
            Spacer()
            Text(entry.prayerName).font(.title2.weight(.semibold))
            Text(entry.prayerDate, style: .time)
                .font(.title3.monospacedDigit())
                .foregroundStyle(.green)
        }
        .containerBackground(for: .widget) {
            Color(red: 0.98, green: 0.97, blue: 0.95)
        }
    }
}

@main
struct DarulIlmWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DarulIlmPrayerWidget", provider: PrayerProvider()) { entry in
            PrayerWidgetView(entry: entry)
        }
        .configurationDisplayName("Next Prayer")
        .description("See the next prayer and its time.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

