package com.ifie.browser.userscript

import android.net.Uri

object UrlMatcher {

    fun matchPattern(pattern: String, targetUrl: String): Boolean {
        val trimmed = pattern.trim()
        if (trimmed.isEmpty() || targetUrl.isEmpty()) return false

        if (trimmed == "<all_urls>" || trimmed == "*" || trimmed == "*://*/*") {
            return targetUrl.startsWith("http://", ignoreCase = true) ||
                targetUrl.startsWith("https://", ignoreCase = true)
        }

        // Regex format: /pattern/flags
        if (trimmed.length >= 2 && trimmed.startsWith("/")) {
            val lastSlash = trimmed.lastIndexOf('/')
            if (lastSlash > 0) {
                val body = trimmed.substring(1, lastSlash)
                val flags = trimmed.substring(lastSlash + 1)
                return try {
                    val options = mutableSetOf<RegexOption>()
                    if (flags.contains('i')) options.add(RegexOption.IGNORE_CASE)
                    if (flags.contains('m')) options.add(RegexOption.MULTILINE)
                    if (flags.contains('s')) options.add(RegexOption.DOT_MATCHES_ALL)
                    Regex(body, options).containsMatchIn(targetUrl)
                } catch (_: Exception) {
                    false
                }
            }
        }

        val parsed = try {
            Uri.parse(targetUrl)
        } catch (_: Exception) {
            return false
        }
        val urlScheme = parsed.scheme?.lowercase() ?: return false
        val urlHost = parsed.host?.lowercase() ?: return false
        val urlPath = (parsed.encodedPath ?: "/") + (parsed.encodedQuery?.let { "?$it" } ?: "")

        val structured = Regex("""^(\*|https?|http\*)://([^/]+)(/.*)?$""", RegexOption.IGNORE_CASE)
            .matchEntire(trimmed)

        if (structured != null) {
            val rawScheme = structured.groupValues[1].lowercase()
            val rawHost = structured.groupValues[2].lowercase()
            val rawPath = structured.groupValues[3].ifEmpty { "/*" }

            val schemeOk = when (rawScheme) {
                "*", "http*" -> urlScheme == "http" || urlScheme == "https"
                else -> urlScheme == rawScheme
            }
            if (!schemeOk) return false

            val hostOk = when {
                rawHost == "*" -> true
                rawHost.startsWith("*.") -> {
                    val base = rawHost.removePrefix("*.")
                    urlHost == base || urlHost.endsWith(".$base")
                }
                rawHost.contains("*") -> {
                    Regex("^${wildcardToRegex(rawHost)}$", RegexOption.IGNORE_CASE)
                        .matches(urlHost)
                }
                else -> urlHost == rawHost
            }
            if (!hostOk) return false

            val pathRegex = Regex("^${wildcardToRegex(rawPath)}$")
            return pathRegex.matches(urlPath) || pathRegex.matches(parsed.encodedPath ?: "/")
        }

        return try {
            Regex("^${wildcardToRegex(trimmed)}$", RegexOption.IGNORE_CASE).matches(targetUrl)
        } catch (_: Exception) {
            false
        }
    }

    fun matchesScript(
        script: UserscriptEntity,
        targetUrl: String,
        isFrame: Boolean = false
    ): Boolean {
        if (!script.enabled) return false
        if (!targetUrl.startsWith("http://", ignoreCase = true) &&
            !targetUrl.startsWith("https://", ignoreCase = true)
        ) return false
        if (isFrame && script.metadata.noframes) return false

        // @exclude always wins over @match / @include
        if (script.metadata.excludes.any { matchPattern(it, targetUrl) }) {
            return false
        }
        if (script.metadata.matches.isEmpty() && script.metadata.includes.isEmpty()) {
            return false
        }
        if (script.metadata.matches.any { matchPattern(it, targetUrl) }) {
            return true
        }
        return script.metadata.includes.any { matchPattern(it, targetUrl) }
    }

    private fun wildcardToRegex(pattern: String): String {
        return pattern.split("*").joinToString(".*") { Regex.escape(it) }
    }
}
