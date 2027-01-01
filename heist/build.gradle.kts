// "Magpie: The Moonstone Job". A full-screen shell around the WebGL game in src/main/assets/www.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.magpie.heist"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.magpie.heist"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
