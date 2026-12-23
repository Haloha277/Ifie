package com.ifie.browser.userscript

enum class UserscriptRunAt(val directive: String) {
    DOCUMENT_START("document-start"),
    DOCUMENT_BODY("document-body"),
    DOCUMENT_END("document-end"),
    DOCUMENT_IDLE("document-idle");

    companion object {
        fun fromDirective(value: String): UserscriptRunAt {
            return values().firstOrNull { it.directive.equals(value.trim(), ignoreCase = true) }
                ?: DOCUMENT_IDLE
        }
    }
}

data class ResourceEntry(
    val name: String,
    val url: String
)

data class UserscriptMeta(
    val name: String = "Unnamed Userscript",
    val namespace: String = "https://ifie.local/userscripts",
    val version: String = "1.0.0",
    val description: String = "",
    val author: String = "Unknown",
    val matches: List<String> = emptyList(),
    val includes: List<String> = emptyList(),
    val excludes: List<String> = emptyList(),
    val runAt: UserscriptRunAt = UserscriptRunAt.DOCUMENT_IDLE,
    val grants: List<String> = listOf("none"),
    val requires: List<String> = emptyList(),
    val resources: List<ResourceEntry> = emptyList(),
    val noframes: Boolean = false,
    val icon: String? = null,
    val homepage: String? = null,
    val downloadUrl: String? = null,
    val updateUrl: String? = null,
    val rawHeader: String = ""
)

data class UserscriptEntity(
    val id: String,
    val name: String,
    val namespace: String,
    val version: String,
    val enabled: Boolean,
    val metadata: UserscriptMeta,
    val sourceCode: String,
    val createdAt: Long,
    val updatedAt: Long,
    val lastRunAt: Long?,
    val runCount: Int,
    val sourceOrigin: String
)

data class UserscriptLogEntity(
    val id: String,
    val scriptId: String,
    val level: String,
    val message: String,
    val url: String?,
    val timestamp: Long
)
