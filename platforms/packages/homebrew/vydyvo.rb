class Vydyvo < Formula
  desc "Ukrainian cross-platform video & audio player with subtitles, HLS/DASH, and FFmpeg transcoding"
  homepage "https://joncarterisaman-source.github.io/vydyvo-video-player/website/"
  version "1.5.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/joncarterisaman-source/vydyvo-video-player/releases/download/v1.5.0/vydyvo-macos-arm64"
    else
      url "https://github.com/joncarterisaman-source/vydyvo-video-player/releases/download/v1.5.0/vydyvo-macos-amd64"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/joncarterisaman-source/vydyvo-video-player/releases/download/v1.5.0/vydyvo-linux-arm64"
    else
      url "https://github.com/joncarterisaman-source/vydyvo-video-player/releases/download/v1.5.0/vydyvo-linux-amd64"
    end
  end

  depends_on "ffmpeg" => :recommended

  def install
    binary = Dir["vydyvo-*"].first
    bin.install binary => "vydyvo"
  end

  test do
    assert_match "Видиво v1.5.0", shell_output("#{bin}/vydyvo --version")
    assert_match "[PASS]", shell_output("#{bin}/vydyvo --headless-check")
  end
end
