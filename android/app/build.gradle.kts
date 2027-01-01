plugins {
    id("com.android.application")
}

// Both Android Studio and the CLI package the engine built from this checkout.
val buildPortable = tasks.register<Exec>("buildPortable") {
    val repo = rootProject.projectDir.parentFile
    workingDir(repo)
    inputs.files(listOf("workspace.blood", "package.lock", "scripts/build-portable.sh").map { repo.resolve(it) })
    inputs.files(listOf("core", "portable").map { fileTree(repo.resolve(it)) { include("**/*.blood") } })
    outputs.file(repo.resolve("target/mobile/noltz.wasm"))
    commandLine("scripts/build-portable.sh")
}

tasks.named("preBuild") {
    dependsOn(buildPortable)
}

fun packageField(script: String): String {
    val source = rootProject.file("../scripts/$script")
    return providers.exec {
        commandLine("bash", source.absolutePath)
    }.standardOutput.asText.get().trim()
}

val noltzVersion = packageField("version.sh")
val noltzRevision = packageField("revision.sh")
val (major, minor, patch) = noltzVersion.split(".").map(String::toInt)
require(major in 0..2099 && minor in 0..999 && patch in 0..999) {
    "Cannot encode $noltzVersion as an Android version code"
}

android {
    namespace = "com.kikocastro.noltz"
    compileSdk { version = release(37) }

    defaultConfig {
        applicationId = "com.kikocastro.noltz"
        minSdk = 33
        targetSdk = 37
        versionCode = major * 1_000_000 + minor * 1_000 + patch
        versionName = noltzVersion
        manifestPlaceholders["noltzRevision"] = noltzRevision
        testInstrumentationRunner = "com.kikocastro.noltz.SandboxRunner"
    }

    val signingDir = File(System.getProperty("user.home"), ".android/noltz")
    val localSigning = signingConfigs.create("local") {
        storeFile = signingDir.resolve("local.p12")
        val password = signingDir.resolve("password").takeIf { it.isFile }?.readText()?.trim()
        storePassword = password
        keyAlias = "noltz"
        keyPassword = password
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            signingConfig = localSigning
            optimization { enable = false }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.directories.addAll(listOf("../../mobile", "../../target/mobile"))
}

dependencies {
    implementation("androidx.activity:activity:1.13.0")
    implementation("androidx.core:core-ktx:1.19.1")
    constraints {
        implementation("androidx.compose.runtime:runtime-annotation:1.12.1")
    }
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20260814")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test:core:1.7.0")
}
