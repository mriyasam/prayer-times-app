import SwiftUI

struct QiblaView: View {
    @EnvironmentObject private var location: LocationManager

    private var qiblaBearing: Double? {
        location.location.map { QiblaCalculator.bearing(from: $0.coordinate) }
    }

    private var rotation: Double {
        let deviceHeading = location.heading?.trueHeading ?? location.heading?.magneticHeading ?? 0
        return (qiblaBearing ?? 0) - deviceHeading
    }

    var body: some View {
        VStack {
            if !location.hasLocationAccess {
                LocationAccessCard(purpose: "To find the Qibla.") {
                    location.requestAccess()
                }
            } else {
                Spacer()
                ZStack {
                    Circle().stroke(AppTheme.paleSage, lineWidth: 24)
                    Image(systemName: "location.north.fill")
                        .font(.system(size: 92))
                        .foregroundStyle(AppTheme.sage)
                        .rotationEffect(.degrees(rotation))
                        .animation(.smooth, value: rotation)
                }
                .frame(width: 250, height: 250)
                Text(qiblaBearing.map { "Qibla \(Int($0.rounded()))°" } ?? "Finding Qibla…")
                    .font(.title2.weight(.semibold))
                Text("Keep the phone flat and away from magnets.")
                    .foregroundStyle(.secondary)
                Spacer()
            }
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.canvas)
        .navigationTitle("Qibla")
        .onAppear { location.start() }
    }
}

