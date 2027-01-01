package com.kikocastro.noltz

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.RandomAccessFile
import java.nio.file.Files

class VaultStoreTest {
    @get:Rule val temp = TemporaryFolder()

    private val state get() = File(temp.root, "state")
    private val notes get() = File(state, "notes")
    private fun session() = VaultStore(state) { LocalNotes(File(temp.root, "other").toPath()) }
    private fun JSONObject.id() = getString("workspace")
    private fun JSONObject.paths() = getJSONArray("notes").let { notes ->
        List(notes.length()) { notes.getJSONObject(it).getString("path") }.toSet()
    }
    private fun call(id: String, path: String, text: String = "", version: String? = null) =
        JSONObject().put("workspace", id).put("path", path).put("text", text).put("version", version ?: JSONObject.NULL)
    private fun VaultStore.list() = request("list", JSONObject())
    private fun refused(run: () -> Unit) { assertThrows(VaultError::class.java) { run() } }

    @Test fun exactBytesAndFileIdentitySurviveRestart() {
        val app = session()
        val id = app.list().id()
        File(notes, "Pasta").mkdir()
        val path = "Pasta/Cafe\u0301.MD"
        val text = "\uFEFF# 👨‍👨‍👧‍👦\r\n<!-- keep -->\r\n"
        val initial = app.request("save", call(id, path, text))
        assertEquals(setOf(path), session().list().paths())
        val read = session().request("read", call(id, path))
        assertEquals(text, read.getString("text"))
        assertEquals(initial.getString("version"), read.getString("version"))
        val next = session().request("save", call(id, path, text + "ação", read.getString("version")))
        assertArrayEquals((text + "ação").toByteArray(), File(notes, path).readBytes())
        refused { app.request("save", call(id, path, "stale", initial.getString("version"))) }
        refused { app.request("save", call(id, "Pasta/CAFÉ.md", "alias")) }
        val second = File(notes, "same.md")
        second.writeBytes(File(notes, path).readBytes())
        Files.move(second.toPath(), File(notes, path).toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING)
        refused { app.request("save", call(id, path, "replacement", next.getString("version"))) }
        assertEquals(setOf(path), app.list().paths())
    }

    @Test fun lateWriterWinsCreationAndReplacement() {
        val root = temp.newFolder()
        val file = File(root, "A.md")
        val dir = root.toPath()
        val intruder = LocalNotes(dir) { file.writeText("other") }
        refused { intruder.save("A.md", encoded("new"), null) }
        assertEquals("other", file.readText())
        file.writeText("original")
        val version = intruder.read("A.md").version
        refused { intruder.save("A.md", encoded("change"), version) }
        assertEquals("other", file.readText())
        assertEquals(setOf("other", "original"), root.listFiles()!!.map { it.readText() }.toSet())
    }

    @Test fun oldWriterKeepsItsChangesEvenAfterDisplacement() {
        val root = temp.newFolder()
        val file = File(root, "A.md").also { it.writeText("original") }
        RandomAccessFile(file, "rw").use { writer ->
            val intruder = LocalNotes(root.toPath()) { writer.writeBytes("external") }
            val version = intruder.read("A.md").version
            refused { intruder.save("A.md", encoded("change"), version) }
            assertEquals("external", file.readText())
        }
        assertEquals(listOf(file), root.listFiles()!!.toList())
    }

    @Test fun pathBoundariesAndInvalidText() {
        val app = session()
        val id = app.list().id()
        val outside = temp.newFolder()
        File(outside, "A.md").writeText("private")
        Files.createSymbolicLink(File(notes, "out").toPath(), outside.toPath())
        Files.createSymbolicLink(File(notes, "A.md").toPath(), File(outside, "A.md").toPath())
        File(notes, "bad.md").writeBytes(byteArrayOf(0xC0.toByte()))
        File(notes, ".git").mkdir()
        File(notes, ".git/index.md").writeText("hidden")
        assertEquals(setOf("bad.md"), app.list().paths())
        for (path in listOf("../A.md", "/A.md", "out/A.md", "A.md", ".git/index.md", "x.txt", "a//b.md")) {
            refused { app.request("read", call(id, path)) }
            refused { app.request("save", call(id, path, "changed")) }
        }
        refused { app.request("read", call(id, "bad.md")) }
        refused { app.request("save", call(id, "new.md", "🚫".repeat(MAX_NOTE / 4 + 1))) }
        refused { app.request("save", call(id, "new.md", "\uD800")) }
        assertFalse(File(notes, "new.md").exists())
        assertEquals("private", File(outside, "A.md").readText())
    }

    @Test fun draftAndSelectionSurviveRestartAndRejectPreviousWorkspace() {
        val app = session()
        val id = app.list().id()
        val draft = call(id, "", "não salvo").put("title", "Título")
        app.request("draft", draft)
        val selected = session().request("select", JSONObject().put("uri", "test"))
        assertNotEquals(id, selected.id())
        assertTrue(selected.isNull("draft"))
        assertEquals(selected.id(), session().list().id())
        refused { app.request("draft", draft) }
        refused { app.request("clearDraft", draft) }
        refused { app.request("save", call(id, "wrong.md", "late")) }
        val revoked = VaultStore(state) { unavailable() }.list()
        assertTrue(revoked.getBoolean("unavailable"))
        val reopened = session().request("private", JSONObject()).getJSONObject("draft")
        assertEquals("Título", reopened.getString("title"))
        assertEquals("não salvo", reopened.getString("text"))
        assertTrue(reopened.isNull("version"))
        session().request("clearDraft", draft)
        assertTrue(session().list().isNull("draft"))
    }

    @Test fun exportCreatesAnExactCopyWithoutChangingTheWorkspaceOrReplacingAFile() {
        val app = session()
        val id = app.list().id()
        val text = "\uFEFFOlá\r\n"
        val data = call(id, "Café.md", text).put("uri", "test")
        app.request("export", data)
        val out = File(temp.root, "other/Café.md")
        assertArrayEquals(text.toByteArray(), out.readBytes())
        refused { app.request("export", data.put("text", "other")) }
        refused { app.request("export", data.put("path", "sub/Other.md")) }
        assertEquals(text, out.readText())
        assertEquals(id, app.list().id())
        assertTrue(app.list().paths().isEmpty())
    }

    @Test fun corruptedCheckpointIsPreserved() {
        val app = session()
        val id = app.list().id()
        val draft = call(id, "", "pending")
        app.request("draft", draft)
        val file = state.listFiles()!!.single { it.name.startsWith("draft-") }
        file.writeText("{partial")
        refused { session().request("draft", draft) }
        refused { session().request("clearDraft", draft) }
        val reopened = session().list()
        assertTrue(reopened.isNull("draft"))
        assertTrue(reopened.getString("warning").contains("Could not read the draft."))
        session().request("draft", draft)
        assertEquals("pending", session().list().getJSONObject("draft").getString("text"))
        assertEquals("{partial", state.listFiles()!!.single { it.name.startsWith("recovery-") }.readText())
    }

    @Test fun newDraftKeepsItsFolderBeforeItHasAName() {
        val app = session()
        val id = app.list().id()
        val draft = call(id, "", "sem nome").put("folder", "Pasta/Cafe\u0301/")
        app.request("draft", draft)
        for (invalid in listOf("Pasta", "/", "../", ".git/", "x//", "p/../", "p/".repeat(24))) {
            refused { app.request("draft", draft.put("folder", invalid)) }
        }
        refused { app.request("draft", call(id, "a/b.md").put("folder", "other/")) }
        assertEquals("Pasta/Cafe\u0301/", session().list().getJSONObject("draft").getString("folder"))
    }

    @Test fun aDeletedFolderMovesToTrashWholeAndComesBack() {
        val app = session()
        val id = app.list().id()
        File(notes, "Beds/Herbs").mkdirs()
        val text = "\uFEFF# Seeds\r\n"
        File(notes, "Beds/Herbs/Mint.md").writeText(text)
        File(notes, "Beds/photo.bin").writeText("x")
        for (bad in listOf("", "/", ".trash/", "Beds", "Gone/", "../")) {
            assertThrows(Exception::class.java) { app.request("deleteFolder", call(id, bad)) }
        }
        assertEquals("Beds", app.request("deleteFolder", call(id, "Beds/")).getString("kept"))
        assertTrue(app.list().paths().isEmpty())
        assertArrayEquals(text.toByteArray(), File(notes, ".trash/Beds/Herbs/Mint.md").readBytes())
        assertEquals("x", File(notes, ".trash/Beds/photo.bin").readText())

        // A second one of the same name never replaces the first.
        File(notes, "Beds").mkdir()
        File(notes, "Beds/New.md").writeText("new")
        assertThrows(Exception::class.java) { app.request("restoreFolder", call(id, "Beds/").put("kept", "Beds")) }
        assertEquals("Beds 2", app.request("deleteFolder", call(id, "Beds/")).getString("kept"))
        app.request("restoreFolder", call(id, "Beds/").put("kept", "Beds"))
        assertEquals(setOf("Beds/Herbs/Mint.md"), app.list().paths())
        assertEquals("new", File(notes, ".trash/Beds 2/New.md").readText())
    }

    @Test fun deletedNotesKeepTheirBytesInTrash() {
        val app = session()
        val id = app.list().id()
        val first = "\uFEFF# Seeds\r\n<!-- keep -->\r\n"
        val version = app.request("save", call(id, "Garden.md", first)).getString("version")
        refused { app.request("delete", call(id, "Garden.md", version = "stale")) }
        refused { app.request("delete", call(id, "Garden.md")) }
        refused { app.request("delete", call("other", "Garden.md", version = version)) }
        assertEquals(setOf("Garden.md"), app.list().paths())
        app.request("delete", call(id, "Garden.md", version = version))
        assertTrue(app.list().paths().isEmpty())
        assertArrayEquals(first.toByteArray(), File(notes, ".trash/Garden.md").readBytes())
        val again = app.request("save", call(id, "Garden.md", "second")).getString("version")
        app.request("delete", call(id, "Garden.md", version = again))
        assertArrayEquals(first.toByteArray(), File(notes, ".trash/Garden.md").readBytes())
        assertEquals("second", File(notes, ".trash/Garden 2.md").readText())
    }

    @Test fun renameNeverReplacesAnotherNote() {
        val app = session()
        val id = app.list().id()
        val version = app.request("save", call(id, "Plan.md", "plan")).getString("version")
        app.request("save", call(id, "Other.md", "other"))
        fun rename(to: String, expected: String = version) =
            app.request("rename", call(id, "Plan.md", version = expected).put("to", to))
        refused { rename("Other.md") }
        refused { rename("OTHER.md") }
        refused { rename("New.md", "stale") }
        refused { rename("../New.md") }
        refused { rename("sub/New.md") }
        assertEquals(setOf("Plan.md", "Other.md"), app.list().paths())
        val moved = rename("PLAN.md")
        assertEquals(setOf("PLAN.md", "Other.md"), app.list().paths())
        app.request("rename", call(id, "PLAN.md", version = moved.getString("version")).put("to", "Seeds.md"))
        assertEquals(setOf("Seeds.md", "Other.md"), app.list().paths())
        assertEquals("plan", File(notes, "Seeds.md").readText())
        assertEquals("other", File(notes, "Other.md").readText())
    }

    @Test fun lateWriterSurvivesDeleteAndRename() {
        val root = temp.newFolder()
        val file = File(root, "Plan.md")
        var late = false
        val tree = LocalNotes(root.toPath()) { if (late) file.writeText("late") }
        file.writeText("plan")
        val version = tree.read("Plan.md").version
        late = true
        refused { tree.delete("Plan.md", version) }
        assertEquals("late", file.readText())
        file.writeText("plan")
        val next = tree.read("Plan.md").version
        refused { tree.rename("Plan.md", next, "Moved.md") }
        assertEquals("late", file.readText())
        assertFalse(File(root, "Moved.md").exists())
    }

    // Shared storage as its provider behaves: rename picks another name instead of replacing.
    private class Shared(var onRename: (MutableMap<String, ByteArray>, String) -> Unit = { _, _ -> }) : Folder {
        val files = mutableMapOf("A.md" to "original".toByteArray())
        val texts get() = files.mapValues { it.value.decodeToString() }
        override fun has(name: String) = name in files
        override fun read(name: String) = files.getValue(name)
        override fun create(name: String, bytes: ByteArray) {
            check(files.putIfAbsent(name, bytes) == null)
        }
        override fun rename(from: String, to: String): String {
            onRename(files, to)
            val name = if (to in files) "(1) $to" else to
            files[name] = files.remove(from)!!
            return name
        }
        override fun delete(name: String) { files.remove(name) }
        fun save(text: String) = replace("A.md", text.toByteArray()) { it.decodeToString() == "original" }
    }

    @Test fun sharedFilesAreReplacedOnlyWhileUnchanged() {
        val clean = Shared()
        clean.save("change")
        assertEquals(mapOf("A.md" to "change"), clean.texts)

        val edited = Shared().also { it.files["A.md"] = "synced".toByteArray() }
        refused { edited.save("change") }
        assertEquals(mapOf("A.md" to "synced"), edited.texts)

        // Another writer gets in just before the old file moves aside.
        val late = Shared { files, to -> if (to.startsWith("Recovered ")) files["A.md"] = "synced".toByteArray() }
        refused { late.save("change") }
        assertEquals(mapOf("A.md" to "synced"), late.texts)

        // Another writer takes the name while it is free.
        val taken = Shared { files, to -> if (to == "A.md") files.putIfAbsent("A.md", "synced".toByteArray()) }
        refused { taken.save("change") }
        assertEquals("synced", taken.texts["A.md"])
        assertEquals(setOf("synced", "original"), taken.texts.values.toSet())
        assertEquals(2, taken.files.size)
    }

    @Test fun boundsAndAmbiguitiesAreVisible() {
        val folder = object : NoteTree by LocalNotes(temp.newFolder().toPath()) {
            override fun children(folder: String, limit: Int) = listOf(
                Entry("a.md"), Entry("a.md"), Entry("huge.md", size = MAX_NOTE + 1L)
            ) + List(25_000) { Entry("$it.md") }
        }
        val result = folder.scan()
        assertTrue(result.incomplete)
        assertEquals(20_000, result.notes.size)
        assertFalse(result.notes.any { it.name == "a.md" || it.name == "huge.md" })
    }
}
