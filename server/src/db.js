import Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Create and initialize a SQLite database.
 * Pass ":memory:" for an ephemeral database (used by tests).
 */
export function createDb(location) {
  let file = location ?? process.env.DB_PATH;
  if (!file) {
    const dataDir = join(__dirname, "..", "data");
    mkdirSync(dataDir, { recursive: true });
    file = join(dataDir, "almacen.db");
  }

  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      categoria TEXT NOT NULL DEFAULT 'General',
      unidad TEXT NOT NULL DEFAULT 'unidad',
      precio REAL NOT NULL DEFAULT 0,
      stock_minimo INTEGER NOT NULL DEFAULT 0,
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'salida')),
      cantidad INTEGER NOT NULL CHECK (cantidad > 0),
      motivo TEXT NOT NULL DEFAULT '',
      creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_movimientos_producto ON movimientos(producto_id);
  `);

  return db;
}

/** Insert a small demo dataset if the database is empty. */
export function seedIfEmpty(db) {
  const count = db.prepare("SELECT COUNT(*) AS n FROM productos").get().n;
  if (count > 0) return;

  const insertProducto = db.prepare(
    `INSERT INTO productos (sku, nombre, categoria, unidad, precio, stock_minimo)
     VALUES (@sku, @nombre, @categoria, @unidad, @precio, @stock_minimo)`
  );
  const insertMovimiento = db.prepare(
    `INSERT INTO movimientos (producto_id, tipo, cantidad, motivo)
     VALUES (@producto_id, @tipo, @cantidad, @motivo)`
  );

  const seed = db.transaction(() => {
    const productos = [
      { sku: "TOR-001", nombre: "Tornillo hexagonal 8mm", categoria: "Ferretería", unidad: "caja", precio: 12.5, stock_minimo: 10 },
      { sku: "PIN-050", nombre: "Pintura blanca mate 4L", categoria: "Pinturas", unidad: "lata", precio: 89.9, stock_minimo: 5 },
      { sku: "CAB-220", nombre: "Cable eléctrico 2.5mm", categoria: "Electricidad", unidad: "rollo", precio: 145.0, stock_minimo: 8 },
      { sku: "GUA-010", nombre: "Guantes de trabajo", categoria: "Seguridad", unidad: "par", precio: 22.0, stock_minimo: 20 },
    ];
    for (const p of productos) {
      const { lastInsertRowid: id } = insertProducto.run(p);
      insertMovimiento.run({ producto_id: id, tipo: "entrada", cantidad: 50, motivo: "Inventario inicial" });
    }
    insertMovimiento.run({ producto_id: 1, tipo: "salida", cantidad: 42, motivo: "Venta mostrador" });
    insertMovimiento.run({ producto_id: 4, tipo: "salida", cantidad: 35, motivo: "Entrega obra Norte" });
  });

  seed();
}
