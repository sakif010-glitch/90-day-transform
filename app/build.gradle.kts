import java.util.Properties

plugins {
    id("com.android.application")
}

// Release signing key ("upload key" for Google Play).
// Locally: put the details in keystore.properties next to settings.gradle.kts (see README).
// On GitHub: the workflow passes them in as environment variables from repository secrets.
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun signingValue(name: String): String? =
    keystoreProps.getProperty(name) ?: System.getenv("ANDROID_" + name.uppercase())

val releaseStoreFile = signingValue("storeFile")

android {
    namespace = "com.transform.ninetyday"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.transform.ninetyday"
        minSdk = 26
        targetSdk = 36
        // Raise versionCode by 1 for every upload to Google Play.
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        if (releaseStoreFile != null) {
            create("release") {
                storeFile = rootProject.file(releaseStoreFile)
                storePassword = signingValue("storePassword")
                keyAlias = signingValue("keyAlias")
                keyPassword = signingValue("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (releaseStoreFile != null) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
