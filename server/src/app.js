import express from "express";
import cors from "cors";

/**
 * Build the Express application around a database instance.
 * Keeping this separate from server startup makes it testable.
 */
export function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const productoConStock = db.prepare(`
    SELECT
      p.*,
      COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.cantidad
                        WHEN m.tipo = 'salida'  THEN -m.cantidad END), 0) AS stock
    FROM productos p
    LEFT JOIN movimientos m ON m.producto_id = p.id
    GROUP BY p.id
  `);

  const withEstado = (row) => ({
    ...row,
    stockBajo: row.stock <= row.stock_minimo,
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", servicio: "almacen-vetanorte", hora: new Date().toISOString() });
  });

  app.get("/api/resumen", (_req, res) => {
    const productos = productoConStock.all().map(withEstado);
    const totalProductos = productos.length;
    const totalUnidades = productos.reduce((acc, p) => acc + p.stock, 0);
    const valorInventario = productos.reduce((acc, p) => acc + p.stock * p.precio, 0);
    const alertas = productos.filter((p) => p.stockBajo);
    const totalMovimientos = db.prepare("SELECT COUNT(*) AS n FROM movimientos").get().n;
    res.json({
      totalProductos,
      totalUnidades,
      valorInventario: Number(valorInventario.toFixed(2)),
      totalMovimientos,
      alertasStockBajo: alertas.length,
      alertas: alertas.map((p) => ({ id: p.id, sku: p.sku, nombre: p.nombre, stock: p.stock, stockMinimo: p.stock_minimo })),
    });
  });

  app.get("/api/productos", (_req, res) => {
    res.json(productoConStock.all().map(withEstado));
  });

  const productoUnoConStock = db.prepare(`
    SELECT p.*, COALESCE(SUM(CASE WHEN m.tipo='entrada' THEN m.cantidad WHEN m.tipo='salida' THEN -m.cantidad END),0) AS stock
    FROM productos p LEFT JOIN movimientos m ON m.producto_id = p.id
    WHERE p.id = ? GROUP BY p.id`);

  app.get("/api/productos/:id", (req, res) => {
    const row = productoUnoConStock.get(req.params.id);
    if (!row) return res.status(404).json({ error: "Producto no encontrado" });
    res.json(withEstado(row));
  });

  app.post("/api/productos", (req, res) => {
    const { sku, nombre, categoria, unidad, precio, stockMinimo } = req.body ?? {};
    if (!sku || !nombre) {
      return res.status(400).json({ error: "sku y nombre son obligatorios" });
    }
    try {
      const info = db
        .prepare(`INSERT INTO productos (sku, nombre, categoria, unidad, precio, stock_minimo)
                  VALUES (?, ?, ?, ?, ?, ?)`)
        .run(
          String(sku).trim(),
          String(nombre).trim(),
          categoria?.trim() || "General",
          unidad?.trim() || "unidad",
          Number(precio) || 0,
          Number.parseInt(stockMinimo, 10) || 0
        );
      const created = db.prepare("SELECT *, 0 AS stock FROM productos WHERE id = ?").get(info.lastInsertRowid);
      res.status(201).json(withEstado(created));
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: `Ya existe un producto con el SKU "${sku}"` });
      }
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/productos/:id", (req, res) => {
    const existing = db.prepare("SELECT * FROM productos WHERE id = ?").get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Producto no encontrado" });
    const { nombre, categoria, unidad, precio, stockMinimo } = req.body ?? {};
    db.prepare(
      `UPDATE productos SET nombre = ?, categoria = ?, unidad = ?, precio = ?, stock_minimo = ? WHERE id = ?`
    ).run(
      nombre?.trim() || existing.nombre,
      categoria?.trim() || existing.categoria,
      unidad?.trim() || existing.unidad,
      precio != null ? Number(precio) : existing.precio,
      stockMinimo != null ? Number.parseInt(stockMinimo, 10) : existing.stock_minimo,
      req.params.id
    );
    res.json(withEstado(productoUnoConStock.get(req.params.id)));
  });

  app.delete("/api/productos/:id", (req, res) => {
    const info = db.prepare("DELETE FROM productos WHERE id = ?").run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: "Producto no encontrado" });
    res.status(204).end();
  });

  app.get("/api/movimientos", (req, res) => {
    const { productoId } = req.query;
    const base = `
      SELECT m.*, p.sku, p.nombre AS producto_nombre
      FROM movimientos m JOIN productos p ON p.id = m.producto_id`;
    const rows = productoId
      ? db.prepare(`${base} WHERE m.producto_id = ? ORDER BY m.id DESC`).all(productoId)
      : db.prepare(`${base} ORDER BY m.id DESC`).all();
    res.json(rows);
  });

  app.post("/api/movimientos", (req, res) => {
    const { productoId, tipo, cantidad, motivo } = req.body ?? {};
    if (!productoId || !["entrada", "salida"].includes(tipo) || !(Number(cantidad) > 0)) {
      return res.status(400).json({ error: "productoId, tipo (entrada|salida) y cantidad > 0 son obligatorios" });
    }
    const producto = productoUnoConStock.get(productoId);
    if (!producto) return res.status(404).json({ error: "Producto no encontrado" });

    const cant = Number.parseInt(cantidad, 10);
    if (tipo === "salida" && cant > producto.stock) {
      return res.status(409).json({ error: `Stock insuficiente. Disponible: ${producto.stock}` });
    }
    const info = db
      .prepare(`INSERT INTO movimientos (producto_id, tipo, cantidad, motivo) VALUES (?, ?, ?, ?)`)
      .run(productoId, tipo, cant, motivo?.trim() || "");
    const created = db.prepare(`
      SELECT m.*, p.sku, p.nombre AS producto_nombre
      FROM movimientos m JOIN productos p ON p.id = m.producto_id WHERE m.id = ?`).get(info.lastInsertRowid);
    res.status(201).json(created);
  });

  return app;
}
