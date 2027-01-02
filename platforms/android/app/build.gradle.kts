plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ua.vydyvo.player"
    compileSdk = 35

    defaultConfig {
        applicationId = "ua.vydyvo.player"
        minSdk = 24
        targetSdk = 35
        versionCode = 4
        versionName = "1.3.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    // Keep media, HLS, audio, and subtitle assets uncompressed so AssetManager.openFd()
    // can serve HTTP 206 byte ranges with O(1) random access.
    androidResources {
        noCompress += listOf(
            "mp4", "m4v", "ogg", "jpg", "jpeg", "png",
            "vtt", "srt", "ass", "ssa", "sbv", "ttml", "dfxp", "lrc", "sub",
            "ts", "m3u8", "mpd", "m4s", "flv", "m3u", "xspf",
            "mp3", "m4a", "flac", "wav", "opus"
        )
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

val webRootDir = rootProject.projectDir.parentFile.parentFile
val wwwAssetsDir = layout.projectDirectory.dir("src/main/assets/www")

val syncWebAssets by tasks.registering(Sync::class) {
    description = "Syncs the Vydyvo web core, vendor libs, and media (HLS/MP4/audio/subtitles, excluding .webm) into app/src/main/assets/www"
    group = "build"

    into(wwwAssetsDir)

    from(webRootDir) {
        include("index.html", "manifest.webmanifest")
    }
    from(webRootDir.resolve("styles")) {
        into("styles")
    }
    from(webRootDir.resolve("src")) {
        into("src")
    }
    from(webRootDir.resolve("vendor")) {
        into("vendor")
    }
    from(webRootDir.resolve("icons")) {
        into("icons")
    }
    from(webRootDir.resolve("media")) {
        into("media")
        exclude("**/*.webm")
    }
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

tasks.matching { task ->
    (task.name.startsWith("merge") && task.name.endsWith("Assets")) ||
        (task.name.startsWith("generate") && task.name.endsWith("Assets")) ||
        task.name.startsWith("lint")
}.configureEach {
    dependsOn(syncWebAssets)
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
}
