package com.kikocastro.noltz

import android.content.ContentResolver
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// A persisted tree grant is the only access to shared storage. ExternalStorageProvider
// assigns path-based IDs. Never apply its ID or append semantics to a cloud provider.
internal class AndroidNotes(
    private val resolver: ContentResolver,
    private val tree: Uri,
) : NoteTree {
    override val editInPlace = true
    private val root: String
    // A listing runs beside reads and writes.
    private val ids = ConcurrentHashMap<String, String>()

    init {
        if (tree.scheme != ContentResolver.SCHEME_CONTENT ||
            tree.authority != "com.android.externalstorage.documents" ||
            !DocumentsContract.isTreeUri(tree)) {
            throw VaultError("Choose a local folder on this device.")
        }
        root = DocumentsContract.getTreeDocumentId(tree)
        ids[""] = root
    }

    private fun document(id: String): Uri = DocumentsContract.buildDocumentUriUsingTree(tree, id)
    private fun child(parent: String, name: String) = (if (parent.endsWith(':')) parent else "$parent/") + name

    private fun displayName(uri: Uri): String {
        resolver.query(uri, arrayOf(Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) return it.getString(0)
        }
        unavailable()
    }

    override val name: String get() = displayName(document(root))

    // Offsets and numeric positions in a list never identify a file. On restart or after
    // switching workspaces resolve each folder again through the selected tree.
    private fun resolve(path: String): String {
        ids[path]?.let { return it }
        val parent = path.substringBeforeLast('/', "").let { if (it.isEmpty()) "" else "$it/" }
        children(parent, MAX_ENTRIES)
        return ids[path] ?: invalidPath()
    }

    override fun children(folder: String, limit: Int): List<Entry> {
        val path = folder.removeSuffix("/")
        val parent = resolve(path)
        val uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent)
        val fields = arrayOf(
            Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
            Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED,
        )
        val list = ArrayList<Entry>()
        resolver.query(uri, fields, null, null, null)?.use { cursor ->
            while (list.size < limit && cursor.moveToNext()) {
                val id = cursor.getString(0)
                val leaf = cursor.getString(1)
                if (leaf == "." || leaf == ".." || '/' in leaf || id != child(parent, leaf)) invalidPath()
                val isDirectory = cursor.getString(2) == Document.MIME_TYPE_DIR
                list.add(Entry(leaf, isDirectory, cursor.getLong(3), cursor.getLong(4)))
                ids[folder + leaf] = id
            }
            if (cursor.extras.getBoolean(DocumentsContract.EXTRA_LOADING)) unavailable()
        } ?: unavailable()
        return list
    }

    override fun read(path: String): Note {
        val id = resolve(path)
        val uri = document(id)
        if (displayName(uri) != path.substringAfterLast('/')) conflict()
        return resolver.openInputStream(uri)?.use { it.note(id) } ?: unavailable()
    }

    private inner class Shared(private val path: String, private val folder: String) : Folder {
        private val prefix = child(folder, "")
        private fun uri(name: String) = document(prefix + name)

        override fun has(name: String) = children(path, MAX_ENTRIES + 1).any { it.name == name }

        override fun read(name: String): ByteArray =
            resolver.openInputStream(uri(name))?.use { it.readNBytes(MAX_NOTE + 1) } ?: unavailable()

        override fun create(name: String, bytes: ByteArray) {
            val type = if (name.endsWith(".md", ignoreCase = true)) "text/markdown" else "application/octet-stream"
            val uri = DocumentsContract.createDocument(resolver, document(folder), type, name)
                ?: unavailable()
            val id = DocumentsContract.getDocumentId(uri)
            if (uri.authority != tree.authority || id != prefix + name || displayName(uri) != name) conflict()
            val file = resolver.openFileDescriptor(uri, "wa") ?: unavailable()
            ParcelFileDescriptor.AutoCloseOutputStream(file).use { stream ->
                if (stream.channel.size() != 0L) conflict()
                stream.write(bytes)
                stream.fd.sync()
            }
            if (!read(name).contentEquals(bytes)) conflict()
        }

        override fun rename(from: String, to: String): String {
            val id = renameDocument(prefix + from, to)
            if (!id.startsWith(prefix) || '/' in id.removePrefix(prefix)) invalidPath()
            return id.removePrefix(prefix)
        }

        override fun delete(name: String) {
            if (!DocumentsContract.deleteDocument(resolver, uri(name))) unavailable()
        }
    }

    // A null version creates. Otherwise the note is replaced only if it still matches it.
    override fun save(path: String, bytes: ByteArray, version: String?): Note {
        val parent = path.substringBeforeLast('/', "")
        val prefix = if (parent.isEmpty()) "" else "$parent/"
        val name = path.substringAfterLast('/')
        val siblings = children(prefix, MAX_ENTRIES + 1)
        if (siblings.size > MAX_ENTRIES) conflict()

        val folder = resolve(parent)
        val files = Shared(prefix, folder)
        val id = child(folder, name)
        if (version == null) {
            if (siblings.any { key(it.name) == key(name) }) conflict()
            files.create(name, bytes)
        } else {
            files.replace(name, bytes) { fingerprint(id, it) == version }
        }
        ids.remove(path)
        val result = read(path)
        if (result.version != fingerprint(id, bytes)) conflict()
        return result
    }

    private fun trash(): List<String> {
        if (children("", MAX_ENTRIES).none { it.name == TRASH }) {
            val uri = DocumentsContract.createDocument(resolver, document(root), Document.MIME_TYPE_DIR, TRASH)
                ?: unavailable()
            if (DocumentsContract.getDocumentId(uri) != child(root, TRASH)) conflict()
            ids[TRASH] = child(root, TRASH)
        }
        return children("$TRASH/", MAX_ENTRIES).map { it.name }
    }

    // The provider has no conditional delete. Copy the bytes aside first, then check again.
    override fun delete(path: String, version: String) {
        ids.keys.retainAll(setOf(""))
        val note = read(path)
        if (note.version != version) conflict()
        val bytes = encoded(note.text)
        save("$TRASH/${trashName(path.substringAfterLast('/'), trash())}", bytes, null)
        if (read(path).version != version) conflict()
        if (!DocumentsContract.deleteDocument(resolver, document(resolve(path)))) unavailable()
        ids.remove(path)
    }

    private fun renameDocument(id: String, name: String): String {
        val uri = DocumentsContract.renameDocument(resolver, document(id), name) ?: unavailable()
        return DocumentsContract.getDocumentId(uri)
    }

    private fun folderEntry(parent: String, name: String, entries: List<Entry>) {
        if (entries.size > MAX_ENTRIES || entries.none { it.folder && it.name == name }) conflict()
    }

    private fun moveDocument(id: String, from: String, to: String): String {
        val uri = DocumentsContract.moveDocument(resolver, document(id), document(from), document(to))
            ?: unavailable()
        return DocumentsContract.getDocumentId(uri)
    }

    // The provider renames and moves whole folders, so nothing inside is copied or rewritten.
    override fun deleteFolder(folder: String): String {
        ids.keys.retainAll(setOf(""))
        val (parent, name) = folderParts(folder)
        val siblings = children(parent, MAX_ENTRIES + 1)
        folderEntry(parent, name, siblings)
        val kept = folderName(name, trash(), siblings.map { it.name })
        val from = resolve(parent.removeSuffix("/"))
        val bin = resolve(TRASH)
        var id = resolve(parent + name)
        try {
            if (kept != name) {
                id = renameDocument(id, kept)
                if (id != child(from, kept)) conflict()
            }
            if (moveDocument(id, from, bin) != child(bin, kept)) conflict()
        } catch (e: Exception) {
            if (id != child(from, name)) runCatching { renameDocument(id, name) }
            throw e
        } finally {
            ids.keys.retainAll(setOf(""))
        }
        return kept
    }

    override fun restoreFolder(kept: String, folder: String) {
        ids.keys.retainAll(setOf(""))
        val (parent, name) = folderParts(folder)
        folderParts("$kept/")
        if ('/' in kept) invalidPath()
        val siblings = children(parent, MAX_ENTRIES + 1)
        if (siblings.size > MAX_ENTRIES || siblings.any { key(it.name) == key(name) || key(it.name) == key(kept) }) {
            conflict()
        }
        folderEntry("$TRASH/", kept, children("$TRASH/", MAX_ENTRIES + 1))
        val to = resolve(parent.removeSuffix("/"))
        val id = moveDocument(resolve("$TRASH/$kept"), resolve(TRASH), to)
        try {
            if (id != child(to, kept)) conflict()
            if (kept != name && renameDocument(id, name) != child(to, name)) conflict()
        } finally {
            ids.keys.retainAll(setOf(""))
        }
    }

    // The bytes are never rewritten. The provider picks another name rather than replace a file.
    override fun rename(path: String, version: String, to: String): Note {
        ids.keys.retainAll(setOf(""))
        if (read(path).version != version) conflict()
        val parent = path.substringBeforeLast('/', "")
        val old = path.substringAfterLast('/')
        val name = to.substringAfterLast('/')
        val siblings = children(if (parent.isEmpty()) "" else "$parent/", MAX_ENTRIES + 1)
        if (siblings.size > MAX_ENTRIES || siblings.any { it.name != old && key(it.name) == key(name) }) conflict()

        val folder = resolve(parent)
        var id = resolve(path)
        if (key(old) == key(name)) id = renameDocument(id, "noltz-rename-${UUID.randomUUID()}.md")
        id = renameDocument(id, name)
        ids.remove(path)
        if (id != child(folder, name)) {
            renameDocument(id, old)
            conflict()
        }
        return read(to)
    }
}
