import SwiftUI

enum AppTheme {
    static let sage = Color(red: 0.37, green: 0.47, blue: 0.36)
    static let paleSage = Color(red: 0.91, green: 0.94, blue: 0.90)
    static let canvas = Color(red: 0.98, green: 0.97, blue: 0.95)
}

struct AppCard<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        content
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.background, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .stroke(.separator.opacity(0.35), lineWidth: 1)
            }
    }
}

struct LocationAccessCard: View {
    let purpose: String
    let action: () -> Void

    var body: some View {
        AppCard {
            VStack(alignment: .leading, spacing: 14) {
                Image(systemName: "location.circle.fill")
                    .font(.title2)
                    .foregroundStyle(AppTheme.sage)
                Text("Allow location").font(.title3.weight(.semibold))
                Text(purpose).foregroundStyle(.secondary)
                Button("Allow access", action: action)
                    .buttonStyle(.borderedProminent)
                    .frame(maxWidth: .infinity)
            }
        }
    }
}

