# The owner's side of Vahak: release shrinking.
#
# kotlinx.serialization resolves each `@Serializable` class's `Companion` and
# `serializer()` reflectively; R8 cannot see that, so the wire types are kept.

-keepattributes *Annotation*, InnerClasses, Signature, EnclosingMethod
-dontnote kotlinx.serialization.**

-keepclassmembers class com.saarthi.owner.network.** {
    *** Companion;
}
-keepclasseswithmembers class com.saarthi.owner.network.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# libwebrtc's native code calls back into org.webrtc classes by name over JNI, which
# R8 cannot see; renaming or stripping them crashes a live camera view on release only.
-keep class org.webrtc.** { *; }

# Tink (under androidx.security.crypto, which encrypts the saved sign-in) names
# Error Prone's annotations. They are build-time checks with no code to ship.
-dontwarn com.google.errorprone.annotations.**
