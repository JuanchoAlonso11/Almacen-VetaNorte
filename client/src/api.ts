export interface Producto {
  id: number;
  sku: string;
  nombre: string;
  categoria: string;
  unidad: string;
  precio: number;
  stock_minimo: number;
  stock: number;
  stockBajo: boolean;
}

export interface Movimiento {
  id: number;
  producto_id: number;
  tipo: "entrada" | "salida";
  cantidad: number;
  motivo: string;
  creado_en: string;
  sku: string;
  producto_nombre: string;
}

export interface Resumen {
  totalProductos: number;
  totalUnidades: number;
  valorInventario: number;
  totalMovimientos: number;
  alertasStockBajo: number;
  alertas: { id: number; sku: string; nombre: string; stock: number; stockMinimo: number }[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "content-type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Error ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  resumen: () => request<Resumen>("/resumen"),
  productos: () => request<Producto[]>("/productos"),
  crearProducto: (data: Record<string, unknown>) =>
    request<Producto>("/productos", { method: "POST", body: JSON.stringify(data) }),
  eliminarProducto: (id: number) => request<void>(`/productos/${id}`, { method: "DELETE" }),
  movimientos: () => request<Movimiento[]>("/movimientos"),
  crearMovimiento: (data: Record<string, unknown>) =>
    request<Movimiento>("/movimientos", { method: "POST", body: JSON.stringify(data) }),
};
