// ─── Vesta Global Kalıcı Veri Katmanı (SQLite) ─────────────────────────────
// Bellek içi koleksiyonları SQLite'a JSON olarak kalıcılaştırır.
// Her koleksiyon derin bir Proxy ile sarılır: dizi veya içindeki herhangi bir
// nesnede yapılan her değişiklik, kısa bir debounce sonrasında diske yazılır.
// Böylece server.js'deki mevcut dizi-mutasyon kodu hiç değişmeden kalıcı olur.
// Postgres'e geçişte bu katman jsonb kolonlu tablolara birebir taşınabilir.

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.VESTA_DB_PATH || path.join(__dirname, 'vesta.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
        name TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
`);

const selectStmt = db.prepare('SELECT data FROM collections WHERE name = ?');
const upsertStmt = db.prepare(`
    INSERT INTO collections (name, data, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(name) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
`);

const saveTimers = new Map();
const pendingSaves = new Map();

function writeNow(name, target) {
    try {
        upsertStmt.run(name, JSON.stringify(target));
    } catch (err) {
        console.error(`[DB] "${name}" koleksiyonu kaydedilemedi:`, err.message);
    }
}

function scheduleSave(name, target) {
    pendingSaves.set(name, target);
    clearTimeout(saveTimers.get(name));
    saveTimers.set(name, setTimeout(() => {
        pendingSaves.delete(name);
        writeNow(name, target);
    }, 50));
}

function deepProxy(value, onChange) {
    if (value === null || typeof value !== 'object') return value;

    return new Proxy(value, {
        get(target, prop, receiver) {
            const result = Reflect.get(target, prop, receiver);
            // İç nesneler de değişiklikte kaydetmeyi tetiklesin
            if (result !== null && typeof result === 'object') {
                return deepProxy(result, onChange);
            }
            return result;
        },
        set(target, prop, newValue, receiver) {
            const ok = Reflect.set(target, prop, newValue, receiver);
            onChange();
            return ok;
        },
        deleteProperty(target, prop) {
            const ok = Reflect.deleteProperty(target, prop);
            onChange();
            return ok;
        }
    });
}

/**
 * Kalıcı koleksiyon döndürür. DB'de kayıt varsa onu yükler,
 * yoksa seed verisiyle başlatıp diske yazar.
 * Dönen dizi normal bir dizi gibi kullanılır (push, find, splice...);
 * her mutasyon otomatik olarak SQLite'a kaydedilir.
 */
function collection(name, seed = []) {
    let target;
    const row = selectStmt.get(name);
    if (row) {
        target = JSON.parse(row.data);
    } else {
        target = seed;
        upsertStmt.run(name, JSON.stringify(target));
        console.log(`[DB] "${name}" koleksiyonu seed verisiyle oluşturuldu (${target.length} kayıt).`);
    }
    return deepProxy(target, () => scheduleSave(name, target));
}

// Süreç kapanırken bekleyen yazmaları tamamla
function flush() {
    for (const timer of saveTimers.values()) clearTimeout(timer);
    saveTimers.clear();
    for (const [name, target] of pendingSaves) writeNow(name, target);
    pendingSaves.clear();
}
process.on('exit', flush);
process.on('SIGINT', () => { flush(); process.exit(0); });
process.on('SIGTERM', () => { flush(); process.exit(0); });

module.exports = { collection, db, DB_PATH };
