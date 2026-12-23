package com.ifie.browser.userscript

object UserscriptParser {
    private val headerRegex = Regex(
        """//\s*==UserScript==([\s\S]*?)//\s*==/UserScript==""",
        setOf(RegexOption.IGNORE_CASE)
    )
    private val directiveRegex = Regex("""^\s*//\s*@([a-zA-Z0-9_-]+)(?:\s+(.*))?$""")
    private val resourceRegex = Regex("""^(\S+)\s+(.+)$""")

    private val allowedGrants = setOf(
        "none",
        "GM_xmlhttpRequest",
        "GM_getValue",
        "GM_setValue",
        "GM_deleteValue",
        "GM_listValues",
        "GM_addStyle",
        "GM_log",
        "GM_notification",
        "GM_openInTab",
        "GM_getResourceURL",
        "unsafeWindow"
    )

    fun parseMetadata(sourceCode: String): UserscriptMeta {
        val headerMatch = headerRegex.find(sourceCode)
        val rawHeader = headerMatch?.value.orEmpty()
        val body = headerMatch?.groupValues?.getOrNull(1).orEmpty()

        var name = "Unnamed Userscript"
        var namespace = "https://ifie.local/userscripts"
        var version = "1.0.0"
        var description = ""
        var author = "Unknown"
        val matches = mutableListOf<String>()
        val includes = mutableListOf<String>()
        val excludes = mutableListOf<String>()
        var runAt = UserscriptRunAt.DOCUMENT_IDLE
        val grants = mutableListOf<String>()
        val requires = mutableListOf<String>()
        val resources = mutableListOf<ResourceEntry>()
        var noframes = false
        var icon: String? = null
        var homepage: String? = null
        var downloadUrl: String? = null
        var updateUrl: String? = null

        body.lineSequence().forEach { rawLine ->
            val m = directiveRegex.find(rawLine) ?: return@forEach
            val key = m.groupValues[1].lowercase()
            val value = m.groupValues[2].trim()

            when (key) {
                "name" -> if (value.isNotEmpty()) name = value
                "namespace" -> if (value.isNotEmpty()) namespace = value
                "version" -> if (value.isNotEmpty()) version = value
                "description" -> description = value
                "author" -> if (value.isNotEmpty()) author = value
                "match" -> if (value.isNotEmpty()) matches.add(value)
                "include" -> if (value.isNotEmpty()) includes.add(value)
                "exclude" -> if (value.isNotEmpty()) excludes.add(value)
                "run-at" -> runAt = UserscriptRunAt.fromDirective(value)
                "grant" -> if (value in allowedGrants && value !in grants) grants.add(value)
                "require" -> if (value.isNotEmpty()) requires.add(value)
                "resource" -> {
                    resourceRegex.find(value)?.let { rm ->
                        resources.add(ResourceEntry(rm.groupValues[1].trim(), rm.groupValues[2].trim()))
                    }
                }
                "noframes" -> noframes = true
                "icon", "iconurl" -> if (isHttpUrl(value)) icon = value
                "homepage", "homepageurl" -> if (isHttpUrl(value)) homepage = value
                "downloadurl" -> if (isHttpUrl(value)) downloadUrl = value
                "updateurl" -> if (isHttpUrl(value)) updateUrl = value
            }
        }

        val normalizedGrants = when {
            grants.isEmpty() -> listOf("none")
            grants.contains("none") && grants.size > 1 -> grants.filter { it != "none" }
            else -> grants
        }

        return UserscriptMeta(
            name = name,
            namespace = namespace,
            version = version,
            description = description,
            author = author,
            matches = matches,
            includes = includes,
            excludes = excludes,
            runAt = runAt,
            grants = normalizedGrants,
            requires = requires,
            resources = resources,
            noframes = noframes,
            icon = icon,
            homepage = homepage,
            downloadUrl = downloadUrl,
            updateUrl = updateUrl,
            rawHeader = rawHeader
        )
    }

    fun compareSemver(localVersion: String, remoteVersion: String): Int {
        fun parts(v: String): List<Int> =
            v.trim().removePrefix("v").removePrefix("V")
                .split(Regex("[^0-9]+"))
                .filter { it.isNotEmpty() }
                .map { it.toIntOrNull() ?: 0 }

        val a = parts(localVersion)
        val b = parts(remoteVersion)
        val len = maxOf(a.size, b.size, 3)
        for (i in 0 until len) {
            val av = a.getOrElse(i) { 0 }
            val bv = b.getOrElse(i) { 0 }
            if (av != bv) return if (bv > av) 1 else -1
        }
        return 0
    }

    private fun isHttpUrl(url: String): Boolean {
        return url.startsWith("https://", ignoreCase = true) ||
            url.startsWith("http://", ignoreCase = true)
    }
}
