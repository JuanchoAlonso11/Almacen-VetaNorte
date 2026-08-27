# Almacén VetaNorte

Sistema de gestión de almacén e inventario. Permite administrar productos,
registrar entradas y salidas de stock, y visualizar el estado del inventario
con alertas de stock bajo.

## Arquitectura

Monorepo con workspaces de npm:

- `server/` — API REST con Express y SQLite (`better-sqlite3`).
- `client/` — Interfaz web con React, Vite y TypeScript.

El stock de cada producto se calcula a partir de sus movimientos
(`entradas` menos `salidas`), por lo que el inventario siempre refleja el
historial real de operaciones.

## Requisitos

- Node.js 20 o superior (probado con Node 22)

## Instalación

```bash
npm install
```

Esto instala las dependencias de los dos workspaces.

## Desarrollo

Levanta la API y la interfaz web al mismo tiempo:

```bash
npm run dev
```

- API: http://localhost:4000
- Web: http://localhost:5173 (usa un proxy hacia `/api`)

También puedes iniciarlas por separado:

```bash
npm run dev:api   # solo la API
npm run dev:web   # solo la interfaz web
```

La primera vez, la API crea `server/data/almacen.db` y carga datos de ejemplo.

## Pruebas

```bash
npm test
```

Ejecuta las pruebas de la API con el runner integrado de Node (`node --test`),
usando una base de datos en memoria.

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/health` | Estado del servicio |
| GET | `/api/resumen` | Totales del inventario y alertas |
| GET | `/api/productos` | Lista de productos con stock calculado |
| POST | `/api/productos` | Crea un producto |
| PUT | `/api/productos/:id` | Actualiza un producto |
| DELETE | `/api/productos/:id` | Elimina un producto |
| GET | `/api/movimientos` | Lista de movimientos |
| POST | `/api/movimientos` | Registra una entrada o salida |
