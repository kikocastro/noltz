package com.kikocastro.noltz

import android.content.Intent
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.util.UUID
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

class OfflineHostTest {
    @Test fun offlineEngineSaveSearchAndReopen() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        check(app is Sandbox && app.packageName == "com.kikocastro.noltz.debug")
        val scratch = app.noBackupFilesDir
        check(scratch.parentFile == app.cacheDir && scratch.name.startsWith("noltz-ui-"))
        val listing = VaultStore(app).request("list", JSONObject())
        check(listing.getBoolean("private") && listing.getJSONArray("notes").length() == 0)
        assertEquals("On this device", listing.getString("name"))
        assertEquals("New note", app.getString(R.string.new_note))
        val title = "Sample-${UUID.randomUUID()}"
        val text = "# Jardim\n\n- [ ] Ação no jardim 🌱\n"
        val file = File(scratch, "noltz/notes/$title.md")
        try {
            ActivityScenario.launch(MainActivity::class.java).use { scenario ->
                val ui = Page(scenario)
                ui.waitFor("local page", "location.href === 'https://noltz.local/index.html' && !!get('#first')")
                ui.waitFor("JS listener", "typeof window.noltzEvent === 'function'")
                ui.waitFor("bridge and WebAssembly worker", PROBE)
                ui.waitFor("English library", """
                    document.documentElement.lang === 'en' &&
                    get('#first').textContent.trim() === 'New note' &&
                    get('#browse').textContent.trim() === 'Open folder' &&
                    get('#query').placeholder === 'Search notes'
                """)
                ui.click("#first")
                ui.waitFor("English editor", """
                    get('#save').textContent === 'Save' &&
                    get('#body').placeholder === 'Write here…' &&
                    get('#preview').getAttribute('aria-label') === 'Preview'
                """)
                ui.input("#title", title)
                ui.input("#body", text)
                ui.click("#preview")
                ui.waitFor("inert preview", "visible('#reader') && get('#reader .task button')?.disabled && !visible('#save')")
                assertFalse(file.exists())
                ui.click("#edit")
                ui.click("#save")
                ui.waitFor("rendered Markdown", READER)
                assertArrayEquals(text.toByteArray(), file.readBytes())
                ui.click("#back")
                ui.waitFor("library", "visible('#entries .entry')")
                ui.input("#query", "missing")
                ui.waitFor("no results", "!get('#entries .entry')")
                ui.input("#query", "acao")
                ui.waitFor("accent-insensitive result", "get('#entries .entry')?.textContent.includes('$title')")
                ui.click("#entries .entry")
                ui.waitFor("reopened task", READER)
                ui.click("#edit")
                ui.waitFor("exact source", "visible('#body') && get('#body').value === ${JSONObject.quote(text)}")
                ui.click("#back")
                ui.click("#reader .task button")
                ui.waitFor("staged task", "visible('#body') && get('#body').value.includes('[x]')")
                assertArrayEquals(text.toByteArray(), file.readBytes())
                ui.click("#save")
                ui.waitFor("saved task", "visible('#reader .done')")
                assertTrue(file.readText().contains("- [x] Ação no jardim 🌱"))
            }
        } finally {
            scratch.deleteRecursively()
        }
    }

    @Test fun sharingRestoresAnUnpublishedDraftAfterRestart() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        check(app is Sandbox && app.packageName == "com.kikocastro.noltz.debug")
        val scratch = app.noBackupFilesDir
        check(scratch.parentFile == app.cacheDir && scratch.name.startsWith("noltz-ui-"))
        val text = "Exemplo 🌱\n<script>window.x = 1</script>"
        val share = Intent(app, MainActivity::class.java).apply {
            action = Intent.ACTION_SEND
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            ActivityScenario.launch<MainActivity>(share).use { scenario ->
                val ui = Page(scenario)
                ui.waitFor("incoming text", "visible('#body') && get('#body').value === ${JSONObject.quote(text)}")
                ui.input("#title", "Teste")
                ui.waitFor("checkpoint", "get('#status').textContent === 'Local draft'")
            }
            ActivityScenario.launch(MainActivity::class.java).use { scenario ->
                val ui = Page(scenario)
                ui.waitFor("restored draft", "visible('#body') && get('#title').value === 'Teste' && get('#body').value === ${JSONObject.quote(text)}")
                ui.click("#preview")
                ui.waitFor("safe text", "visible('#reader') && !window.x && get('#reader').textContent.includes('<script>')")
                val listing = VaultStore(app).request("list", JSONObject())
                assertEquals(0, listing.getJSONArray("notes").length())
            }
        } finally {
            scratch.deleteRecursively()
        }
    }

    private class Page(private val scenario: ActivityScenario<MainActivity>) {
        fun click(selector: String) =
            waitFor("click $selector", "visible('$selector') && (get('$selector').click(), true)")

        fun input(selector: String, value: String) = waitFor("input $selector", """
            visible('$selector') && (() => {
                const node = get('$selector');
                node.value = ${JSONObject.quote(value)};
                node.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText'}));
                return true;
            })()
        """)

        // Return a boolean only. Never include a page, path or note in the instrumentation log.
        fun waitFor(step: String, expression: String) {
            val probe = """
                (() => {
                    const get = selector => document.querySelector(selector);
                    const visible = selector => get(selector)?.getClientRects().length && !get(selector).disabled;
                    return Boolean($expression);
                })()
            """
            val deadline = SystemClock.elapsedRealtime() + 15_000
            while (SystemClock.elapsedRealtime() < deadline) {
                val replies = LinkedBlockingQueue<Boolean>()
                scenario.onActivity { activity ->
                    val content = activity.findViewById<ViewGroup>(android.R.id.content)
                    val page = (content.getChildAt(0) as ViewGroup).getChildAt(0) as WebView
                    page.evaluateJavascript(probe) { replies.offer(it == "true") }
                }
                val result = replies.poll(3, TimeUnit.SECONDS) ?: fail("Unresponsive WebView at $step")
                if (result == true) return
                SystemClock.sleep(100)
            }
            fail("Timed out at $step")
        }
    }

    private companion object {
        const val READER = """
            visible('#reader .task button[role=checkbox]') &&
                get('#reader h1')?.textContent.includes('Jardim') &&
                get('#reader').textContent.includes('Ação')
        """
        const val PROBE = """
            (() => {
                if (location.href !== 'https://noltz.local/index.html'
                    || typeof window.Noltz?.request !== 'function'
                    || typeof window.noltzEvent !== 'function') return false;
                if (!window.hostProbe) {
                    window.hostProbe = 'starting';
                    import(new URL('catalog.js', location.href).href).then(async ({Catalog}) => {
                        const catalog = new Catalog([{path:'Example.md'}]);
                        try {
                            await catalog.ready;
                            window.hostProbe = 'ready';
                        } finally {
                            catalog.close();
                        }
                    }).catch(() => { window.hostProbe = 'failed'; });
                }
                return window.hostProbe === 'ready';
            })()
        """
    }
}
