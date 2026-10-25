import SwiftUI

struct TrackingView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                Text(Date(), format: .dateTime.weekday(.wide).month(.abbreviated).day())
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .font(.headline)

                ForEach(PrayerName.allCases.filter(\.isTrackable)) { prayer in
                    AppCard {
                        VStack(alignment: .leading, spacing: 14) {
                            Text(prayer.rawValue).font(.headline)
                            HStack {
                                ForEach(PrayerStatus.allCases) { status in
                                    Button(status.rawValue) {
                                        model.setStatus(status, for: prayer)
                                    }
                                    .buttonStyle(.bordered)
                                    .tint(model.prayerStatuses[prayer] == status ? AppTheme.sage : .secondary)
                                }
                            }
                        }
                    }
                }
            }
            .padding()
        }
        .background(AppTheme.canvas)
        .navigationTitle("Tracking")
    }
}

