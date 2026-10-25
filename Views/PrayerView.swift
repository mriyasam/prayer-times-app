import SwiftUI

struct PrayerView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var location: LocationManager

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                if !location.hasLocationAccess {
                    LocationAccessCard(purpose: "For accurate prayer times.") {
                        location.requestAccess()
                    }
                } else {
                    nextPrayerCard
                    prayerList
                }
            }
            .padding()
        }
        .background(AppTheme.canvas)
        .navigationTitle("Prayer Times")
        .onAppear { location.start() }
    }

    private var nextPrayerCard: some View {
        AppCard {
            VStack(alignment: .leading, spacing: 6) {
                Text("NEXT PRAYER").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                Text(model.nextPrayer?.name.rawValue ?? "—").font(.largeTitle.weight(.semibold))
                if let date = model.nextPrayer?.date {
                    Text(date, style: .time).font(.title3).foregroundStyle(AppTheme.sage)
                }
            }
        }
    }

    private var prayerList: some View {
        AppCard {
            VStack(spacing: 0) {
                ForEach(model.prayerTimes) { prayer in
                    HStack {
                        Text(prayer.name.rawValue)
                        Spacer()
                        Text(prayer.date, style: .time).monospacedDigit().foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 12)
                    if prayer != model.prayerTimes.last { Divider() }
                }
            }
        }
    }
}

