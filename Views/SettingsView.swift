import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        Form {
            Section("Prayer") {
                LabeledContent("Asr", value: "Shafi‘i")
                Toggle("Adhan alerts", isOn: persisted($model.adhanAlerts))
                Picker("Temperature", selection: persisted($model.temperatureUnit)) {
                    Text("°F").tag("°F")
                    Text("°C").tag("°C")
                }
            }

            Section("Work") {
                Toggle("Reminders", isOn: persisted($model.workReminders))
                Toggle("Sound", isOn: persisted($model.soundEnabled))
                Toggle("Vibrate", isOn: persisted($model.vibrationEnabled))
                Stepper("Start: \(model.workStartMinutes.clockText)", value: persisted($model.workStartMinutes), in: 0...(23 * 60 + 45), step: 15)
                Stepper("End: \(model.workEndMinutes.clockText)", value: persisted($model.workEndMinutes), in: 0...(23 * 60 + 45), step: 15)
                Stepper("Remind before: \(model.remindBeforeMinutes)m", value: persisted($model.remindBeforeMinutes), in: 0...60, step: 5)
                NavigationLink("Locations") { Text("Workplace geofences will appear here.") }
            }

            Section("Account") {
                LabeledContent("Account", value: "Local prototype")
            }
        }
        .navigationTitle("Settings")
    }

    private func persisted<Value>(_ binding: Binding<Value>) -> Binding<Value> {
        Binding(
            get: { binding.wrappedValue },
            set: {
                binding.wrappedValue = $0
                model.persist()
            }
        )
    }
}

private extension Int {
    var clockText: String { String(format: "%02d:%02d", self / 60, self % 60) }
}

