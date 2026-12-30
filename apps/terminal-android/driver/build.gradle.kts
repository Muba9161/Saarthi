plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

/**
 * Vahak for drivers, and for anybody riding along.
 *
 * The same job as the fitted terminal, reached from the other direction. A
 * tablet is bolted into a vehicle and a fitter pairs it; this is a driver's own
 * phone, and the driver signs in, scans whichever vehicle they have been given
 * that morning, and works. Nothing in it requires anybody to open a laptop.
 */
android {
    namespace = "com.saarthi.driver"
    compileSdk = 36

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("consumer-rules.pro")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(project(":core"))
    implementation(project(":design"))
    implementation(project(":phone"))

    /*
     * Android Auto, through the templated car app library.
     *
     * Only the phone depends on this. A fitted tablet *is* the car's screen;
     * Android Auto is for a phone the driver brought with them.
     */
    implementation(libs.car.app)

    /*
     * Awaiting a Play Services Task from a coroutine.
     *
     * :core keeps this to itself, and the car screens need it too: the nearby
     * map asks the fused provider for a last known fix when the reporting
     * service has not started, which is exactly the case when Android Auto is
     * what woke this process.
     */
    implementation(libs.kotlinx.coroutines.play.services)

    // Opens a credential the retired Quick Login sealed, once, on an old phone.
    implementation(libs.androidx.biometric)

    /*
     * Reading a vehicle's number plate with the camera, when riding along or
     * when the QR sticker is unreadable. A fitted tablet never asks for a number.
     */
    implementation(libs.mlkit.text.recognition)

    /*
     * Streaming the phone's camera when the owner opens it. Large (about 11 MB
     * of native code per ABI); the fitted tablet does not stream, so it does
     * not carry the encoder. See `SaarthiApp.liveCamera`.
     */
    implementation(libs.webrtc)

    debugImplementation(libs.androidx.compose.ui.tooling)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
