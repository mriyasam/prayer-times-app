import SwiftUI

struct RootView: View {
    var body: some View {
        TabView {
            NavigationStack { PrayerView() }
                .tabItem { Label("Prayer", systemImage: "sun.horizon") }
            NavigationStack { TrackingView() }
                .tabItem { Label("Tracking", systemImage: "checkmark.circle") }
            NavigationStack { QiblaView() }
                .tabItem { Label("Qibla", systemImage: "location.north.circle") }
            NavigationStack { WorkView() }
                .tabItem { Label("Work", systemImage: "briefcase") }
            NavigationStack { SettingsView() }
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
    }
}

