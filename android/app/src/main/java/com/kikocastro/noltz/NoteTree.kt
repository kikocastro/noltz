package com.kikocastro.noltz

import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.LinkOption.NOFOLLOW_LINKS
import java.nio.file.Path
import java.nio.file.StandardOpenOption.READ
import java.nio.file.attribute.BasicFileAttributes
import java.security.MessageDigest
import java.text.Normalizer
import java.util.UUID

internal const val MAX_NOTE = 2 * 1024 * 1024
internal const val MAX_ENTRIES = 60_000
private const val MAX_NOTES = 20_000
private const val MAX_DEPTH = 24
private const val MAX_FOLDERS = 4_096

internal class VaultError(message: String) : IOException(message)
internal fun conflict(): Nothing = throw VaultError("The note changed, moved or already exists. Save a copy.")
internal fun invalidPath(): Nothing = throw VaultError("Check the note name and folder.")
internal fun unavailable(): Nothing = throw VaultError("Folder access lost. Select the folder again.")
internal fun tooLarge(): Nothing = throw VaultError("Each note can be up to 2 MiB.")
internal fun key(name: String): String = Normalizer.normalize(name, Normalizer.Form.NFC).lowercase()
private fun segment(name: String) = name.isNotEmpty() && !name.startsWith('.') && name != "node_modules" &&
    name.none { it.isISOControl() || it == '/' || it == '\\' }
private fun markdown(name: String) = name.length > 3 && name.endsWith(".md", ignoreCase = true)

internal fun validatePath(path: String) {
    val parts = path.split('/')
    if (!markdown(parts.last()) || parts.size > MAX_DEPTH || !parts.all(::segment)) invalidPath()
    path.encodeToByteArray(throwOnInvalidSequence = true)
}

internal fun validateFolder(folder: String) {
    if (folder.isEmpty()) return
    val parts = folder.removeSuffix("/").split('/')
    if (!folder.endsWith('/') || parts.size >= MAX_DEPTH || !parts.all(::segment)) invalidPath()
    folder.encodeToByteArray(throwOnInvalidSequence = true)
}

internal fun encoded(text: String): ByteArray {
    if (text.length > MAX_NOTE) tooLarge()
    val bytes = text.encodeToByteArray(throwOnInvalidSequence = true)
    if (bytes.size > MAX_NOTE) tooLarge()
    if ('\u0000' in text) throw VaultError("This note contains binary data.")
    return bytes
}

internal fun fingerprint(id: String, data: ByteArray = byteArrayOf()): String {
    val digest = MessageDigest.getInstance("SHA-256")
    digest.update(id.toByteArray())
    digest.update(0)
    return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(digest.digest(data))
}

internal data class Note(val text: String, val version: String)

internal fun InputStream.note(id: String): Note {
    val bytes = readNBytes(MAX_NOTE + 1)
    if (bytes.size > MAX_NOTE) tooLarge()
    val text = bytes.decodeToString(throwOnInvalidSequence = true)
    if ('\u0000' in text) throw VaultError("This note contains binary data.")
    return Note(text, fingerprint(id, bytes))
}

internal data class Entry(
    val name: String, val folder: Boolean = false, val size: Long = 0, val modified: Long = 0,
)

internal class Listing {
    val notes = mutableListOf<Entry>()
    var incomplete = false
}

// Both adapters enumerate one directory at a time. Never use provider-supplied names as paths.
internal interface NoteTree {
    val name: String
    val editInPlace: Boolean
    fun children(folder: String, limit: Int): List<Entry>
    fun read(path: String): Note
    fun save(path: String, bytes: ByteArray, version: String?): Note
    // Both refuse a note that no longer matches `version`. delete keeps a copy in .trash.
    fun delete(path: String, version: String)
    fun rename(path: String, version: String, to: String): Note
    // Moves a folder and all in it into .trash. Returns the name it has there.
    fun deleteFolder(folder: String): String
    // Puts it back, unless something is at its old place by now.
    fun restoreFolder(kept: String, folder: String)
}

// The calls a provider without compare-and-swap or exclusive rename offers, within one folder.
internal interface Folder {
    fun has(name: String): Boolean
    fun read(name: String): ByteArray
    // A new file. Never writes over an existing one.
    fun create(name: String, bytes: ByteArray)
    // Returns the name the file got. The provider picks another rather than replace a file.
    fun rename(from: String, to: String): String
    fun delete(name: String)
}

// Nothing is truncated. The old file moves aside and is removed only once the new one is in
// place and the old one still holds what was edited. A crash leaves it as a "Recovered" note.
internal fun Folder.replace(name: String, bytes: ByteArray, unchanged: (ByteArray) -> Boolean) {
    if (!has(name) || !unchanged(read(name))) conflict()
    val staged = ".noltz-${UUID.randomUUID()}.tmp"
    var left: String? = staged
    try {
        create(staged, bytes)
        val backup = rename(name, "Recovered ${UUID.randomUUID()}.md")
        try {
            if (!unchanged(read(backup))) conflict()
            val placed = rename(staged, name)
            left = if (placed == name) null else placed
            if (left != null || !read(name).contentEquals(bytes) || !unchanged(read(backup))) conflict()
        } catch (e: Exception) {
            if (has(name) || rename(backup, name) != name) {
                throw VaultError("Save conflict. The previous version is in $backup.")
            }
            throw e
        }
        runCatching { delete(backup) }
    } finally {
        left?.let { runCatching { delete(it) } }
    }
}

internal const val TRASH = ".trash"

// The first free name in the trash, so that an earlier deletion is never replaced.
internal fun trashName(name: String, taken: List<String>): String {
    val used = taken.mapTo(HashSet(), ::key)
    if (key(name) !in used) return name
    var n = 2
    while (key("${name.dropLast(3)} $n.md") in used) n++
    return "${name.dropLast(3)} $n.md"
}

// A folder's name in the trash. A new one must also be free beside the folder,
// because the provider renames in place before it moves.
internal fun folderName(name: String, trashed: List<String>, beside: List<String>): String {
    val used = trashed.mapTo(HashSet(), ::key)
    if (key(name) !in used) return name
    used.addAll(beside.map(::key))
    var n = 2
    while (key("$name $n") in used) n++
    return "$name $n"
}

// The folder's parent, with its slash, and its own name. The workspace itself is never one.
internal fun folderParts(folder: String): Pair<String, String> {
    if (folder.isEmpty()) invalidPath()
    validateFolder(folder)
    val path = folder.removeSuffix("/")
    val name = path.substringAfterLast('/')
    return path.dropLast(name.length) to name
}

internal fun NoteTree.scan(): Listing {
    val result = Listing()
    val folders = ArrayDeque(listOf(""))
    var remaining = MAX_ENTRIES
    var folderCount = 1
    while (folders.isNotEmpty()) {
        val folder = folders.removeFirst()
        val entries = try {
            children(folder, remaining + 1)
        } catch (e: Exception) {
            if (folder.isEmpty()) throw e
            result.incomplete = true
            continue
        }
        val names = entries.groupingBy { it.name }.eachCount()
        for (entry in entries) {
            if (--remaining < 0 || result.notes.size >= MAX_NOTES) {
                result.incomplete = true
                return result
            }
            if (!segment(entry.name)) continue
            val path = folder + entry.name
            if (names[entry.name] != 1) {
                result.incomplete = true
            } else if (entry.folder) {
                if (++folderCount > MAX_FOLDERS || path.count { it == '/' } + 1 >= MAX_DEPTH) {
                    result.incomplete = true
                } else folders.addLast("$path/")
            } else if (markdown(entry.name)) {
                if (entry.size > MAX_NOTE) result.incomplete = true
                else result.notes.add(entry.copy(name = path))
            }
        }
    }
    return result
}

private fun Path.stat(): BasicFileAttributes =
    Files.readAttributes(this, BasicFileAttributes::class.java, NOFOLLOW_LINKS)

// All private mutations pass through the process lock in VaultStore. Move siblings
// without REPLACE_EXISTING. Android denies hard links inside the app sandbox.
// During a replacement the old inode remains a visible recovery note, even after a crash.
internal class LocalNotes(
    private val root: Path,
    private val beforePublish: () -> Unit = {},
) : NoteTree {
    override val name = "On this device"
    override val editInPlace = true

    init {
        Files.createDirectories(root)
        if (!root.stat().isDirectory) unavailable()
    }

    private fun directory(relative: String): Path {
        var dir = root
        for (part in relative.split('/').filter { it.isNotEmpty() }) {
            dir = dir.resolve(part)
            if (!dir.stat().isDirectory) invalidPath()
        }
        return dir
    }

    override fun children(folder: String, limit: Int): List<Entry> =
        Files.newDirectoryStream(directory(folder)).use { entries ->
            entries.asSequence().take(limit).map { file ->
                val info = file.stat()
                if (info.isRegularFile || info.isDirectory)
                    Entry(file.fileName.toString(), info.isDirectory, info.size(), info.lastModifiedTime().toMillis())
                else Entry("")
            }.toList()
        }

    private fun load(file: Path, path: String): Note {
        val info = file.stat()
        if (!info.isRegularFile) invalidPath()
        if (info.size() > MAX_NOTE) tooLarge()
        val note = Files.newInputStream(file, READ, NOFOLLOW_LINKS).use {
            it.note("$path\u0000${info.fileKey()}")
        }
        if (file.stat().fileKey() != info.fileKey()) conflict()
        return note
    }

    override fun read(path: String): Note =
        load(directory(path.substringBeforeLast('/', "")).resolve(path.substringAfterLast('/')), path)

    private fun expect(file: Path, path: String, version: String) {
        if (!Files.exists(file, NOFOLLOW_LINKS) || load(file, path).version != version) conflict()
    }

    // Moves the file and checks that what arrived is the note that was asked for. Puts it back if not.
    private fun move(file: Path, target: Path, path: String, version: String) {
        Files.move(file, target)
        val found = runCatching { load(target, path).version }.getOrNull()
        if (found == version) return
        try {
            Files.move(target, file)
        } catch (_: IOException) {
            throw VaultError("The note changed. It is now at ${root.relativize(target)}.")
        }
        conflict()
    }

    override fun delete(path: String, version: String) {
        val file = directory(path.substringBeforeLast('/', "")).resolve(path.substringAfterLast('/'))
        expect(file, path, version)
        val trash = root.resolve(TRASH)
        if (!Files.exists(trash, NOFOLLOW_LINKS)) Files.createDirectory(trash)
        if (!trash.stat().isDirectory) invalidPath()
        val taken = Files.newDirectoryStream(trash).use { files -> files.map { it.fileName.toString() } }
        beforePublish()
        move(file, trash.resolve(trashName(file.fileName.toString(), taken)), path, version)
    }

    override fun deleteFolder(folder: String): String {
        val (parent, name) = folderParts(folder)
        val source = directory(folder)
        val trash = root.resolve(TRASH)
        if (!Files.exists(trash, NOFOLLOW_LINKS)) Files.createDirectory(trash)
        if (!trash.stat().isDirectory) invalidPath()
        fun names(dir: Path) = Files.newDirectoryStream(dir).use { files -> files.map { it.fileName.toString() } }
        val kept = folderName(name, names(trash), names(directory(parent)))
        beforePublish()
        Files.move(source, trash.resolve(kept))
        return kept
    }

    override fun restoreFolder(kept: String, folder: String) {
        val (parent, name) = folderParts(folder)
        folderParts("$kept/")
        if ('/' in kept) invalidPath()
        val source = directory("$TRASH/$kept")
        val dir = directory(parent)
        Files.newDirectoryStream(dir).use { siblings ->
            if (siblings.any { key(it.fileName.toString()) == key(name) }) conflict()
        }
        beforePublish()
        try {
            Files.move(source, dir.resolve(name))
        } catch (_: java.nio.file.FileAlreadyExistsException) {
            conflict()
        }
    }

    override fun rename(path: String, version: String, to: String): Note {
        val dir = directory(path.substringBeforeLast('/', ""))
        val old = path.substringAfterLast('/')
        val name = to.substringAfterLast('/')
        val file = dir.resolve(old)
        expect(file, path, version)
        Files.newDirectoryStream(dir).use { siblings ->
            if (siblings.any { it.fileName.toString() != old && key(it.fileName.toString()) == key(name) }) conflict()
        }
        beforePublish()
        if (key(old) == key(name)) {
            // A case-only change passes through another name, for file systems that ignore case.
            val stage = dir.resolve(".noltz-${UUID.randomUUID()}.tmp")
            move(file, stage, path, version)
            try {
                Files.move(stage, dir.resolve(name))
            } catch (e: IOException) {
                Files.move(stage, file)
                throw e
            }
        } else {
            try {
                move(file, dir.resolve(name), path, version)
            } catch (_: java.nio.file.FileAlreadyExistsException) {
                conflict()
            }
        }
        return read(to)
    }

    override fun save(path: String, bytes: ByteArray, version: String?): Note {
        val dir = directory(path.substringBeforeLast('/', ""))
        val name = path.substringAfterLast('/')
        val file = dir.resolve(name)
        if (version == null) {
            Files.newDirectoryStream(dir).use { siblings ->
                if (siblings.any { key(it.fileName.toString()) == key(name) }) conflict()
            }
        } else if (!Files.exists(file, NOFOLLOW_LINKS) || load(file, path).version != version) conflict()

        val stage = Files.createTempFile(dir, ".noltz-", ".tmp")
        val backup = dir.resolve("Recovered ${UUID.randomUUID()}.md")
        try {
            Files.newOutputStream(stage, java.nio.file.StandardOpenOption.SYNC, NOFOLLOW_LINKS).use { it.write(bytes) }
            val expected = fingerprint("$path\u0000${stage.stat().fileKey()}", bytes)
            if (load(stage, path).version != expected) conflict()
            if (version != null) Files.move(file, backup)
            try {
                beforePublish()
                if (version != null && load(backup, path).version != version) conflict()
                Files.move(stage, file)
                val saved = read(path)
                if (saved.version != expected) conflict()
                if (version != null) {
                    if (load(backup, path).version != version) conflict()
                    Files.delete(backup)
                }
                return saved
            } catch (e: Exception) {
                if (version != null && Files.exists(backup, NOFOLLOW_LINKS)) {
                    try {
                        Files.move(backup, file)
                    } catch (_: IOException) {
                        throw VaultError("Save conflict. The previous version is in ${backup.fileName}.")
                    }
                }
                if (e is java.nio.file.FileAlreadyExistsException) conflict()
                throw e
            }
        } finally {
            Files.deleteIfExists(stage)
        }
    }
}
