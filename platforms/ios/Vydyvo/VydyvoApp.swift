import AVFoundation
import SwiftUI

struct ExternalVideoRequest: Equatable {
    let id = UUID()
    let url: URL
    let title: String
}

@main
struct VydyvoApp: App {
    @StateObject private var server = LocalHTTPServer()
    @State private var externalVideo: ExternalVideoRequest?

    init() {
        configureAudioSession()
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 17.0 / 255.0, green: 19.0 / 255.0, blue: 21.0 / 255.0)
                    .ignoresSafeArea()

                if let baseURL = server.baseURL {
                    PlayerWebView(
                        url: baseURL,
                        externalVideo: $externalVideo
                    )
                    .ignoresSafeArea()
                } else if let errorMessage = server.startupError {
                    VStack(spacing: 14) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .font(.system(size: 36))
                            .foregroundColor(Color(red: 240.0 / 255.0, green: 185.0 / 255.0, blue: 77.0 / 255.0))
                        Text("Не вдалося запустити «Видиво»")
                            .font(.headline)
                            .foregroundColor(.white)
                        Text(errorMessage)
                            .font(.subheadline)
                            .foregroundColor(.gray)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 24)
                    }
                    .ignoresSafeArea()
                } else {
                    ProgressView("Завантаження «Видиво»…")
                        .progressViewStyle(CircularProgressViewStyle(tint: .white))
                        .foregroundColor(.white)
                        .ignoresSafeArea()
                }
            }
            .statusBar(hidden: false)
            .onAppear {
                server.start()
            }
            .onOpenURL { fileURL in
                handleOpenedDocument(fileURL)
            }
        }
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .moviePlayback, options: [.allowAirPlay])
            try session.setActive(true)
        } catch {
            // Продовжуємо запуск навіть якщо система тимчасово обмежила аудіосесію
        }
    }

    private func handleOpenedDocument(_ fileURL: URL) {
        guard let registered = server.registerExternalFile(fileURL) else { return }
        externalVideo = ExternalVideoRequest(url: registered.streamURL, title: registered.title)
    }
}
