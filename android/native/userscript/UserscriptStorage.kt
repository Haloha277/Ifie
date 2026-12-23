package com.ifie.browser.userscript

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import java.util.UUID

/**
 * Zero-dependency SQLite storage for IFIE Userscripts on Android.
 * Uses parameterized queries exclusively (no string interpolation).
 * Stores scripts, namespaced GM_* values, cached @require/@resource blobs, and internal logs.
 */
class UserscriptStorage(context: Context) :
    SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS userscripts (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                namespace TEXT NOT NULL,
                version TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 0,
                source_code TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                last_run_at INTEGER,
                run_count INTEGER NOT NULL DEFAULT 0,
                source_origin TEXT NOT NULL DEFAULT 'manual'
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS gm_values (
                script_id TEXT NOT NULL,
                gm_key TEXT NOT NULL,
                gm_value TEXT NOT NULL,
                PRIMARY KEY (script_id, gm_key)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS resource_cache (
                url TEXT PRIMARY KEY,
                content_type TEXT NOT NULL,
                data TEXT NOT NULL,
                fetched_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS script_logs (
                id TEXT PRIMARY KEY,
                script_id TEXT NOT NULL,
                level TEXT NOT NULL,
                message TEXT NOT NULL,
                url TEXT,
                timestamp INTEGER NOT NULL
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Additive schema migrations go here when DB_VERSION increments.
    }

    fun getAllScripts(): List<UserscriptEntity> {
        val list = mutableListOf<UserscriptEntity>()
        val db = readableDatabase
        db.rawQuery(
            "SELECT id, name, namespace, version, enabled, source_code, created_at, updated_at, last_run_at, run_count, source_origin FROM userscripts ORDER BY updated_at DESC",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val source = cursor.getString(5)
                val meta = UserscriptParser.parseMetadata(source)
                val lastRunCol = if (cursor.isNull(8)) null else cursor.getLong(8)
                list.add(
                    UserscriptEntity(
                        id = cursor.getString(0),
                        name = cursor.getString(1),
                        namespace = cursor.getString(2),
                        version = cursor.getString(3),
                        enabled = cursor.getInt(4) == 1,
                        metadata = meta,
                        sourceCode = source,
                        createdAt = cursor.getLong(6),
                        updatedAt = cursor.getLong(7),
                        lastRunAt = lastRunCol,
                        runCount = cursor.getInt(9),
                        sourceOrigin = cursor.getString(10)
                    )
                )
            }
        }
        return list
    }

    fun upsertScript(
        sourceCode: String,
        id: String? = null,
        enabled: Boolean = false,
        origin: String = "manual"
    ): UserscriptEntity {
        val meta = UserscriptParser.parseMetadata(sourceCode)
        val now = System.currentTimeMillis()
        val targetId = id ?: UUID.randomUUID().toString()
        val db = writableDatabase

        val values = ContentValues().apply {
            put("id", targetId)
            put("name", meta.name)
            put("namespace", meta.namespace)
            put("version", meta.version)
            put("enabled", if (enabled) 1 else 0)
            put("source_code", sourceCode)
            put("updated_at", now)
            put("source_origin", origin)
        }

        val updated = db.update("userscripts", values, "id = ?", arrayOf(targetId))
        if (updated == 0) {
            values.put("created_at", now)
            values.put("run_count", 0)
            db.insert("userscripts", null, values)
        }

        return getAllScripts().first { it.id == targetId }
    }

    fun setScriptEnabled(scriptId: String, enabled: Boolean) {
        val values = ContentValues().apply {
            put("enabled", if (enabled) 1 else 0)
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.update("userscripts", values, "id = ?", arrayOf(scriptId))
    }

    fun recordRun(scriptId: String) {
        writableDatabase.execSQL(
            "UPDATE userscripts SET run_count = run_count + 1, last_run_at = ? WHERE id = ?",
            arrayOf(System.currentTimeMillis(), scriptId)
        )
    }

    fun deleteScript(scriptId: String) {
        val db = writableDatabase
        db.delete("userscripts", "id = ?", arrayOf(scriptId))
        db.delete("gm_values", "script_id = ?", arrayOf(scriptId))
        db.delete("script_logs", "script_id = ?", arrayOf(scriptId))
    }

    // Namespaced per-script GM_* key-value storage
    fun gmGetValue(scriptId: String, key: String): String? {
        readableDatabase.rawQuery(
            "SELECT gm_value FROM gm_values WHERE script_id = ? AND gm_key = ?",
            arrayOf(scriptId, key)
        ).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }

    fun gmSetValue(scriptId: String, key: String, jsonValue: String) {
        val values = ContentValues().apply {
            put("script_id", scriptId)
            put("gm_key", key)
            put("gm_value", jsonValue)
        }
        writableDatabase.insertWithOnConflict(
            "gm_values",
            null,
            values,
            SQLiteDatabase.CONFLICT_REPLACE
        )
    }

    fun gmDeleteValue(scriptId: String, key: String) {
        writableDatabase.delete(
            "gm_values",
            "script_id = ? AND gm_key = ?",
            arrayOf(scriptId, key)
        )
    }

    fun gmListValuesJson(scriptId: String): String {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT gm_key FROM gm_values WHERE script_id = ? ORDER BY gm_key ASC",
            arrayOf(scriptId)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                arr.put(cursor.getString(0))
            }
        }
        return arr.toString()
    }

    // Cached @require JS & @resource data URLs
    fun getCachedResource(url: String): String? {
        readableDatabase.rawQuery(
            "SELECT data FROM resource_cache WHERE url = ?",
            arrayOf(url)
        ).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }

    fun putCachedResource(url: String, contentType: String, data: String) {
        val values = ContentValues().apply {
            put("url", url)
            put("content_type", contentType)
            put("data", data)
            put("fetched_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict(
            "resource_cache",
            null,
            values,
            SQLiteDatabase.CONFLICT_REPLACE
        )
    }

    // Internal console logs
    fun appendLog(scriptId: String, level: String, message: String, url: String? = null) {
        val values = ContentValues().apply {
            put("id", UUID.randomUUID().toString())
            put("script_id", scriptId)
            put("level", level)
            put("message", message.take(4096))
            put("url", url)
            put("timestamp", System.currentTimeMillis())
        }
        writableDatabase.insert("script_logs", null, values)
        // Retain latest 250 logs
        writableDatabase.execSQL(
            "DELETE FROM script_logs WHERE id NOT IN (SELECT id FROM script_logs ORDER BY timestamp DESC LIMIT 250)"
        )
    }

    fun getLogs(limit: Int = 100): List<UserscriptLogEntity> {
        val list = mutableListOf<UserscriptLogEntity>()
        readableDatabase.rawQuery(
            "SELECT id, script_id, level, message, url, timestamp FROM script_logs ORDER BY timestamp DESC LIMIT ?",
            arrayOf(limit.coerceIn(1, 250).toString())
        ).use { cursor ->
            while (cursor.moveToNext()) {
                list.add(
                    UserscriptLogEntity(
                        id = cursor.getString(0),
                        scriptId = cursor.getString(1),
                        level = cursor.getString(2),
                        message = cursor.getString(3),
                        url = if (cursor.isNull(4)) null else cursor.getString(4),
                        timestamp = cursor.getLong(5)
                    )
                )
            }
        }
        return list
    }

    fun clearLogs() {
        writableDatabase.delete("script_logs", null, null)
    }

    companion object {
        private const val DB_NAME = "ifie_userscripts.db"
        private const val DB_VERSION = 1
    }
}
