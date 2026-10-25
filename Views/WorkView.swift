import SwiftUI

struct WorkView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                AppCard {
                    VStack(alignment: .leading, spacing: 14) {
                        Text(model.activeWorkSession == nil ? "OFF SHIFT" : "ON SHIFT")
                            .font(.caption.weight(.bold)).foregroundStyle(.secondary)
                        Text(scheduleText).font(.system(size: 34, weight: .semibold, design: .rounded))
                        Button {
                            model.toggleClock()
                        } label: {
                            Label(model.activeWorkSession == nil ? "Clock in" : "Clock out", systemImage: "rectangle.portrait.and.arrow.right")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }

                Text("HISTORY").font(.caption.weight(.bold)).foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)

                ForEach(model.workSessions) { session in
                    AppCard {
                        HStack {
                            Text(session.clockIn, format: .dateTime.weekday().month(.abbreviated).day())
                            Spacer()
                            Text(session.duration.formattedDuration).monospacedDigit().foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .padding()
        }
        .background(AppTheme.canvas)
        .navigationTitle("Work")
    }

    private var scheduleText: String {
        "\(model.workStartMinutes.clockText) – \(model.workEndMinutes.clockText)"
    }
}

private extension Int {
    var clockText: String { String(format: "%02d:%02d", self / 60, self % 60) }
}

private extension TimeInterval {
    var formattedDuration: String {
        let totalMinutes = max(0, Int(self / 60))
        return "\(totalMinutes / 60)h \(String(format: "%02d", totalMinutes % 60))m"
    }
}

