import AVFoundation
import SwiftUI

struct ExternalVideoRequest: Equatable {
    let id = UUID()
    let url: URL
    let title: String
}

@main
struct VydyvoApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var server = LocalHTTPServer()
    @State private var externalVideo: ExternalVideoRequest?
    @State private var pendingOpenedURLs: [URL] = []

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
            .onAppear {
                server.start()
            }
            .onChange(of: scenePhase) { newPhase in
                if newPhase == .active {
                    configureAudioSession()
                    server.ensureRunning()
                }
            }
            .onChange(of: server.baseURL) { newBaseURL in
                guard newBaseURL != nil, !pendingOpenedURLs.isEmpty else { return }
                let queued = pendingOpenedURLs
                pendingOpenedURLs.removeAll()
                for fileURL in queued {
                    handleOpenedDocument(fileURL)
                }
            }
            .onOpenURL { fileURL in
                handleOpenedDocument(fileURL)
            }
        }
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            // Для .playback AirPlay активний за замовчуванням; .allowAirPlay невалідна для .playback (OSStatus -50)
            try session.setCategory(.playback, mode: .moviePlayback)
            try session.setActive(true)
        } catch {
            // Продовжуємо запуск навіть якщо система тимчасово обмежила аудіосесію
        }
    }

    private func handleOpenedDocument(_ fileURL: URL) {
        guard server.baseURL != nil else {
            pendingOpenedURLs.append(fileURL)
            return
        }
        guard let registered = server.registerExternalFile(fileURL) else { return }
        externalVideo = ExternalVideoRequest(url: registered.streamURL, title: registered.title)
    }
}
