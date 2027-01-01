package com.kikocastro.noltz

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.nio.file.Files

class VaultStoreDeviceTest {
    @Test fun privateFilesRoundTripAndRefuseAnExternalEdit() {
        val cache = InstrumentationRegistry.getInstrumentation().targetContext.cacheDir
        val root = Files.createTempDirectory(cache.toPath(), "noltz-test-").toFile()
        try {
            fun session() = VaultStore(root) { error("No shared storage in this test") }
            val app = session()
            val id = app.request("list", JSONObject()).getString("workspace")
            val path = "Cafe\u0301.md"
            val text = "# Ação 👩🏽‍💻\r\n<!-- preserve -->\r\n"
            val args = JSONObject().put("workspace", id).put("path", path)
                .put("version", JSONObject.NULL).put("text", text)
            val first = app.request("save", args)
            args.put("version", first.getString("version")).put("text", text + "fim")
            app.request("draft", args)
            assertEquals(text + "fim", session().request("list", JSONObject()).getJSONObject("draft").getString("text"))
            val second = session().request("save", args)
            val file = File(root, "notes/$path")
            assertArrayEquals((text + "fim").toByteArray(), file.readBytes())
            args.put("version", second.getString("version"))
            assertEquals(text + "fim", app.request("read", args).getString("text"))
            file.writeText("other")
            try {
                app.request("save", args)
                fail("Concurrent edit was ignored")
            } catch (_: VaultError) {
                assertEquals("other", file.readText())
            }
            app.request("clearDraft", args)
            assertTrue(session().request("list", JSONObject()).isNull("draft"))
        } finally {
            root.deleteRecursively()
        }
    }
}
