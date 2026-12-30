plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

/**
 * What belongs to the phone rather than to an account: its language, its
 * appearance and App lock. One set of choices, whoever is signed in.
 */
android {
    namespace = "com.saarthi.phone"
    compileSdk = 36

    defaultConfig {
        minSdk = 26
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
    api(project(":design"))
    // The chosen language is kept with the reporting service's settings, which reads it too.
    implementation(project(":core"))

    /*
     * The system biometric prompt. Vahak never touches a fingerprint itself;
     * this asks Android to check, and hands back only the answer.
     */
    implementation(libs.androidx.biometric)

    testImplementation(libs.junit)
}
