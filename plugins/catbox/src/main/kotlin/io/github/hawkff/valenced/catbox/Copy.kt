package io.github.hawkff.valenced.catbox

import java.io.InputStream
import java.io.OutputStream

private val protected = Regex("""-----BEGIN [^-\r\n]{0,64}PRIVATE KEY-----""", RegexOption.IGNORE_CASE)

internal fun copyBounded(input: InputStream, output: OutputStream, checkActive: () -> Unit) {
    val buffer = ByteArray(64 * 1024)
    var total = 0
    var tail = ""
    while (true) {
        checkActive()
        val count = input.read(buffer)
        if (count < 0) break
        require(count > 0 && count <= 200_000_000 - total) { "Invalid document size" }
        val text = tail + String(buffer, 0, count, Charsets.ISO_8859_1)
        require(!protected.containsMatchIn(text)) { "Protected document" }
        tail = text.takeLast(128)
        output.write(buffer, 0, count)
        total += count
    }
    require(total > 0) { "Empty document" }
}
