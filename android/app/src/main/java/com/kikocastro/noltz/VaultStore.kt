package com.kikocastro.noltz

import android.content.Context
import androidx.core.net.toUri
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.nio.charset.CharacterCodingException
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.nio.file.StandardOpenOption.SYNC
import java.util.UUID

private const val PRIVATE = "private"

// State and drafts live outside every notes directory. No text goes in preferences,
// shared storage, intent extras or a browser cache to implement recovery.
class VaultStore internal constructor(
    private val state: File,
    private val selected: (String) -> NoteTree,
) {
    constructor(context: Context) : this(File(context.noBackupFilesDir, "noltz"), {
        AndroidNotes(context.contentResolver, it.toUri())
    })

    private val selection = File(state, "selection")
    private var current: Pair<String, NoteTree>? = null

    private fun open(location: String): NoteTree {
        current?.takeIf { it.first == location }?.let { return it.second }
        val tree = if (location == PRIVATE) LocalNotes(File(state, "notes").toPath()) else selected(location)
        current = Pair(location, tree)
        return tree
    }

    private fun draftFile(id: String) = File(state, "draft-$id.json")
    private fun File.replace(text: String) {
        val temp = Files.createTempFile(state.toPath(), ".state-", ".tmp")
        try {
            Files.write(temp, text.encodeToByteArray(throwOnInvalidSequence = true), SYNC)
            Files.move(temp, toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            Files.deleteIfExists(temp)
        }
    }

    private fun draft(id: String): Any {
        val file = draftFile(id)
        if (!file.exists()) return JSONObject.NULL
        try {
            return JSONObject(file.readBytes().decodeToString(throwOnInvalidSequence = true)).also {
                if (it.getInt("format") != 1) throw IOException()
                it.getString("path")
                it.getString("text")
                it.get("version")
                validateFolder(it.optString("folder"))
            }
        } catch (_: Exception) {
            throw VaultError("Could not read the draft. The file was preserved.")
        }
    }

    private fun list(location: String, switching: Boolean): JSONObject {
        val id = fingerprint(location)
        val local = location == PRIVATE
        val notes = JSONArray()
        val result = JSONObject().put("workspace", id).put("private", local).put("notes", notes)
        val warnings = mutableListOf<String>()
        try {
            result.put("draft", draft(id))
        } catch (_: VaultError) {
            // A damaged checkpoint must neither hide the vault nor become the next draft.
            val saved = File(state, "recovery-$id-${UUID.randomUUID()}.json")
            Files.move(draftFile(id).toPath(), saved.toPath())
            warnings.add("Could not read the draft. A copy was kept in private storage.")
            result.put("draft", JSONObject.NULL)
        }
        try {
            val tree = open(location)
            val listing = tree.scan()
            result.put("name", tree.name).put("editInPlace", tree.editInPlace)
            for (note in listing.notes) {
                notes.put(JSONObject().put("path", note.name).put("size", note.size).put("modified", note.modified))
            }
            if (listing.incomplete) {
                warnings.add("Some notes are missing from the list. A folder is inaccessible or a reading limit was reached.")
            }
        } catch (e: Exception) {
            if (switching || local) throw e
            result.put("name", "Folder unavailable").put("unavailable", true).put("editInPlace", false)
            warnings.add("Folder access lost. Select the folder again.")
        }
        if (warnings.isNotEmpty()) result.put("warning", warnings.joinToString(" "))
        if (switching) selection.replace(location)
        return result
    }

    // One lock also serializes a previous Activity's last checkpoint with a newly opened
    // Activity. Consult the current choice on disk before accepting any delayed request.
    fun request(op: String, args: JSONObject): JSONObject = synchronized(VaultStore::class.java) {
        try {
            dispatch(op, args)
        } catch (e: VaultError) {
            throw e
        } catch (_: CharacterCodingException) {
            throw VaultError("Use valid UTF-8 text.")
        } catch (_: SecurityException) {
            unavailable()
        } catch (_: IOException) {
            throw VaultError("Could not access the file. Check the folder and available space.")
        }
    }

    private fun dispatch(op: String, args: JSONObject): JSONObject {
        Files.createDirectories(state.toPath())
        val location = if (selection.exists()) selection.readText() else PRIVATE
        when (op) {
            "select" -> return list(args.getString("uri"), true)
            "private" -> return list(PRIVATE, true)
            "list" -> return list(location, false)
        }

        val id = fingerprint(location)
        if (args.getString("workspace") != id) throw VaultError("The active folder changed.")
        if (op == "clearDraft") {
            draft(id)
            Files.deleteIfExists(draftFile(id).toPath())
            return JSONObject()
        }
        val path = args.getString("path")
        val version = if (args.isNull("version")) null else args.getString("version")
        if (op == "draft") {
            if (path.isNotEmpty() || version != null) validatePath(path)
            val parent = path.substring(0, path.lastIndexOf('/') + 1)
            val folder = args.optString("folder", parent)
            validateFolder(folder)
            if (path.isNotEmpty() && folder != parent) invalidPath()
            val text = args.getString("text")
            encoded(text)
            val data = JSONObject().put("format", 1).put("path", path).put("text", text).put("folder", folder)
                .put("title", args.optString("title")).put("version", version ?: JSONObject.NULL)
            draft(id) // Never overwrite an unreadable checkpoint.
            draftFile(id).replace(data.toString())
            return JSONObject()
        }
        validatePath(path)
        if (op == "export") {
            if ('/' in path || version != null) invalidPath()
            val destination = selected(args.getString("uri"))
            destination.save(path, encoded(args.getString("text")), null)
            return JSONObject().put("path", path)
        }
        val tree = open(location)
        if (op == "delete") {
            tree.delete(path, version ?: conflict())
            return JSONObject().put("path", path)
        }
        if (op == "rename") {
            val to = args.getString("to")
            validatePath(to)
            if (to.substringBeforeLast('/', "") != path.substringBeforeLast('/', "")) invalidPath()
            val renamed = tree.rename(path, version ?: conflict(), to)
            return JSONObject().put("version", renamed.version).put("path", to)
        }
        val note = when (op) {
            "read" -> tree.read(path)
            "save" -> tree.save(path, encoded(args.getString("text")), version)
            else -> throw VaultError("Unknown operation.")
        }
        return JSONObject().put("version", note.version).put("path", path).also {
            if (op == "read") it.put("text", note.text)
        }
    }
}
