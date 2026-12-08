plugins {
    id("com.android.application")
}

android {
    namespace = "com.cineflix.tv"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.cineflix.tv"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

dependencies {
    // Zero external dependencies — pure Android SDK Activity + WebView!
}
