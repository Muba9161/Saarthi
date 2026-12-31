pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

// Standalone, exactly like `apps/device-android`: a Gradle build living inside
// an npm workspace that must not be pulled into either tool's graph. npm's
// `apps/*` glob only matches directories containing a package.json, so
// `npm install` skips this one; Gradle in turn knows nothing about the
// TypeScript around it.
//
// Deliberately a *separate* build from the device app rather than a second
// module in it. The two are different products with different release
// cadences — one is a developer's test harness, the other is fitted to a
// customer's vehicle — and a shared build would make every terminal release
// wait on the test app compiling.
/*
 * Two apps, and the modules they are made of.
 *
 * `:core` is the job: telemetry, map, cockpit, checklist, trips, updates. A
 * tablet is paired to a vehicle by a fitter; a phone is signed in to by a
 * person. Everything after that point is the same work, written once.
 *
 * `:terminal` is the tablet's app. `:vahak` is the phone's: one app for
 * everybody, opening the owner's screens (`:owner`) or the driver's
 * (`:driver`) by the account that signs in. Both draw with `:design` and
 * share the phone's own choices (language, appearance, App lock) in `:phone`,
 * and neither knows the other exists.
 */
rootProject.name = "saarthi-android"
include(":core")
include(":terminal")
include(":design")
include(":phone")
include(":driver")
include(":owner")
include(":vahak")
