import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

/**
 * VorldX Vahak: the one phone app.
 *
 * Everybody signs in to the same app and the account decides what opens: the
 * owner's screens for a fleet, a personal owner, a customer, a seller, a travel
 * operator or an association; the driver's for a driver. This module is only the
 * way in: the application, its one activity, and which side is on show.
 *
 * It keeps the application id the driver app was released under, so every phone
 * already carrying that app is offered this one as an ordinary update.
 */
val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use { stream -> load(stream) }
}

fun setting(name: String): String? =
    (project.findProperty(name) as String?) ?: localProperties.getProperty(name)

/**
 * The same lookup, except a release will not read a developer's machine.
 *
 * `local.properties` is where somebody keeps the tunnel they happen to be
 * testing against today, and it is not checked in, so a release that honoured
 * it would be built from settings nobody else can see or review. An explicit
 * `-PsaarthiApiUrl=...` still works, because a flag typed on the command line is
 * a decision somebody made on purpose.
 */
fun releaseSetting(name: String): String? = project.findProperty(name) as String?

/** Where Saarthi lives: the apex, not an `api.` subdomain, with the API under /api/v1. */
val productionApiUrl = "https://vorldxsaarthi.com"

/**
 * Where a debug build looks: the developer's own API through
 * `adb reverse tcp:4000 tcp:4000`, on a phone on the desk. A release build
 * follows the domain, and neither has to be remembered at the command line.
 */
val saarthiApiUrl: String = setting("saarthiApiUrl") ?: "http://localhost:4000"

/**
 * The basemap in the dark and the light look. OpenFreeMap for both, the same
 * provider the web app and the fitted terminal draw, so a junction looks the
 * same on all of them. No key and no vendor account.
 */
val saarthiMapStyleUrl: String =
    setting("saarthiMapStyleUrl") ?: "https://tiles.openfreemap.org/styles/dark"
val saarthiMapStyleUrlLight: String =
    setting("saarthiMapStyleUrlLight") ?: "https://tiles.openfreemap.org/styles/liberty"

/**
 * The Firebase project push notifications come through: its Android app id,
 * web API key, project id and sender number, from the Firebase console.
 * Not secrets (every Firebase app carries them), but each build names them
 * rather than the repository, and with none named push is simply off.
 */
fun firebase(name: String): String = setting(name) ?: ""

/**
 * The release key, kept outside the repository and named from the command line
 * or local.properties. The same key the driver app was released with: Android
 * refuses an update signed by any other. A build with no key named still
 * succeeds and simply produces an unsigned APK.
 */
val releaseStoreFile: String? = setting("releaseStoreFile")

// Raise the code on every build that leaves this machine. Two builds sharing a
// code are indistinguishable to Android and to the release pipeline: a phone
// that installed the first is never offered the second.
val appVersionCode = 30
val appVersionName = "2.0.0"

android {
    namespace = "com.saarthi.vahak"
    compileSdk = 36

    signingConfigs {
        if (releaseStoreFile != null) {
            create("release") {
                storeFile = file(releaseStoreFile)
                storePassword = setting("releaseStorePassword")
                keyAlias = setting("releaseKeyAlias")
                keyPassword = setting("releaseKeyPassword")
                enableV1Signing = true
                enableV2Signing = true
            }
        }
    }

    defaultConfig {
        applicationId = "com.saarthi.driver"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName

        buildConfigField("String", "SAARTHI_API_URL", "\"$saarthiApiUrl\"")
        buildConfigField("String", "MAP_STYLE_URL", "\"$saarthiMapStyleUrl\"")
        buildConfigField("String", "MAP_STYLE_URL_LIGHT", "\"$saarthiMapStyleUrlLight\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"${firebase("firebaseAppId")}\"")
        buildConfigField("String", "FIREBASE_API_KEY", "\"${firebase("firebaseApiKey")}\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${firebase("firebaseProjectId")}\"")
        buildConfigField("String", "FIREBASE_SENDER_ID", "\"${firebase("firebaseSenderId")}\"")
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            signingConfig = signingConfigs.findByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            buildConfigField(
                "String",
                "SAARTHI_API_URL",
                "\"${releaseSetting("saarthiApiUrl") ?: productionApiUrl}\"",
            )
        }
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
        buildConfig = true
    }

    /**
     * Per-architecture APKs: this is installed over somebody's own mobile data,
     * and the universal APK is more than twice the size of the one their phone
     * can actually run.
     */
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a", "x86_64")
            isUniversalApk = true
        }
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(project(":core"))
    implementation(project(":design"))
    implementation(project(":phone"))
    implementation(project(":driver"))
    implementation(project(":owner"))

    // The activity hosts the system biometric prompt behind App lock, which attaches to a fragment manager.
    implementation(libs.androidx.biometric)

    debugImplementation(libs.androidx.compose.ui.tooling)

    testImplementation(libs.junit)
}
