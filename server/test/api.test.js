import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createDb, seedIfEmpty } from "../src/db.js";

let server;
let baseUrl;

before(async () => {
  const db = createDb(":memory:");
  seedIfEmpty(db);
  const app = createApp(db);
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(() => server?.close());

const api = async (path, options) => {
  const res = await fetch(`${baseUrl}${path}`, options);
  const body = res.status === 204 ? null : await res.json();
  return { status: res.status, body };
};

test("health endpoint responde ok", async () => {
  const { status, body } = await api("/api/health");
  assert.equal(status, 200);
  assert.equal(body.status, "ok");
});

test("lista productos con stock calculado desde movimientos", async () => {
  const { status, body } = await api("/api/productos");
  assert.equal(status, 200);
  assert.ok(body.length >= 4);
  const tornillo = body.find((p) => p.sku === "TOR-001");
  assert.equal(tornillo.stock, 8); // 50 entrada - 42 salida
  assert.equal(tornillo.stockBajo, true); // 8 <= 10
});

test("crea un producto nuevo", async () => {
  const { status, body } = await api("/api/productos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sku: "MAR-777", nombre: "Martillo carpintero", categoria: "Ferretería", precio: 55, stockMinimo: 3 }),
  });
  assert.equal(status, 201);
  assert.equal(body.sku, "MAR-777");
  assert.equal(body.stock, 0);
});

test("rechaza SKU duplicado", async () => {
  const { status } = await api("/api/productos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sku: "MAR-777", nombre: "Duplicado" }),
  });
  assert.equal(status, 409);
});

test("registrar entrada aumenta el stock", async () => {
  const before = await api("/api/productos");
  const cable = before.body.find((p) => p.sku === "CAB-220");
  const { status } = await api("/api/movimientos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ productoId: cable.id, tipo: "entrada", cantidad: 10, motivo: "Compra" }),
  });
  assert.equal(status, 201);
  const after = await api("/api/productos");
  const cableAfter = after.body.find((p) => p.sku === "CAB-220");
  assert.equal(cableAfter.stock, cable.stock + 10);
});

test("salida mayor al stock disponible es rechazada", async () => {
  const productos = (await api("/api/productos")).body;
  const cable = productos.find((p) => p.sku === "CAB-220");
  const { status, body } = await api("/api/movimientos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ productoId: cable.id, tipo: "salida", cantidad: cable.stock + 999 }),
  });
  assert.equal(status, 409);
  assert.match(body.error, /Stock insuficiente/);
});

test("resumen agrega totales y alertas", async () => {
  const { status, body } = await api("/api/resumen");
  assert.equal(status, 200);
  assert.ok(body.totalProductos >= 4);
  assert.ok(Array.isArray(body.alertas));
});
