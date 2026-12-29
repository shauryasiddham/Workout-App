// Only for the emulator test: stands in for other step apps and for the installed Steady. Never published.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.steady.fake"
    compileSdk = 35
    defaultConfig { minSdk = 34; targetSdk = 35; versionCode = 1; versionName = "1" }
    flavorDimensions += "role"
    productFlavors {
        create("steady") { dimension = "role"; applicationId = "org.chromium.webapk.fake_v2"; resValue("string", "app", "Fake Steady") }
        create("health") { dimension = "role"; applicationId = "com.example.health"; resValue("string", "app", "Fake Health") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
