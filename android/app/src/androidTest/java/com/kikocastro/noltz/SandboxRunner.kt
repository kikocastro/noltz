package com.kikocastro.noltz

import android.app.Application
import android.content.Context
import androidx.test.runner.AndroidJUnitRunner
import java.io.File
import java.nio.file.Files

// Even an existing debug installation can have a persisted grant or a private draft.
// Give the entire instrumented app fresh storage before its first Activity is created.
class SandboxRunner : AndroidJUnitRunner() {
    override fun newApplication(cl: ClassLoader, name: String, context: Context): Application =
        super.newApplication(Sandbox::class.java.classLoader, Sandbox::class.java.name, context)
}

class Sandbox : Application() {
    private val scratch by lazy {
        check(packageName == "com.kikocastro.noltz.debug")
        Files.createTempDirectory(cacheDir.toPath(), "noltz-ui-").toFile()
    }

    override fun getNoBackupFilesDir(): File = scratch
}
