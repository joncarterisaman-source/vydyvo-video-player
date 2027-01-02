{
  description = "Видиво v1.5.0 — Український кросплатформенний відео- та аудіоплеєр";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAllSystems (pkgs: {
        default = pkgs.buildGoModule {
          pname = "vydyvo";
          version = "1.5.0";
          src = ../../..;
          modRoot = "platforms/desktop-go";
          vendorHash = null;

          nativeBuildInputs = [ pkgs.nodejs_22 pkgs.makeWrapper ];

          preBuild = ''
            (cd ../.. && node scripts/sync-web-assets.mjs platforms/desktop-go/web)
          '';

          ldflags = [ "-s" "-w" ];

          postInstall = ''
            mv "$out/bin/desktop-go" "$out/bin/vydyvo" 2>/dev/null || true
            wrapProgram "$out/bin/vydyvo" \
              --prefix PATH : "${pkgs.lib.makeBinPath [ pkgs.ffmpeg ]}"
          '';

          meta = with pkgs.lib; {
            description = "Ukrainian cross-platform video & audio player with subtitles, HLS/DASH, LAN/Retro modes, and FFmpeg";
            homepage = "https://joncarterisaman-source.github.io/vydyvo-video-player/website/";
            license = licenses.mit;
            mainProgram = "vydyvo";
            platforms = platforms.unix;
          };
        };
      });

      apps = forAllSystems (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.system}.default}/bin/vydyvo";
        };
      });
    };
}
