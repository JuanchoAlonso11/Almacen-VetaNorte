import { useEffect, useState, type FormEvent } from "react";
import { api, type Producto, type Movimiento, type Resumen } from "./api";

const money = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

export default function App() {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  async function refrescar() {
    try {
      const [r, p, m] = await Promise.all([api.resumen(), api.productos(), api.movimientos()]);
      setResumen(r);
      setProductos(p);
      setMovimientos(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    refrescar();
  }, []);

  function flash(msg: string) {
    setOk(msg);
    setError("");
    setTimeout(() => setOk(""), 2500);
  }

  async function onCrearProducto(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      await api.crearProducto(data);
      form.reset();
      flash(`Producto "${data.nombre}" agregado`);
      refrescar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function onMovimiento(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      await api.crearMovimiento(data);
      form.reset();
      flash("Movimiento registrado");
      refrescar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function onEliminar(id: number, nombre: string) {
    if (!confirm(`¿Eliminar "${nombre}"? Se borrarán sus movimientos.`)) return;
    try {
      await api.eliminarProducto(id);
      flash("Producto eliminado");
      refrescar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">VN</span>
          <div>
            <h1>Almacén VetaNorte</h1>
            <p>Gestión de inventario y movimientos de stock</p>
          </div>
        </div>
        <button className="ghost" onClick={refrescar}>Actualizar</button>
      </header>

      {error && <div className="banner error">{error}</div>}
      {ok && <div className="banner ok">{ok}</div>}

      {resumen && (
        <section className="cards">
          <div className="card">
            <span className="card-label">Productos</span>
            <span className="card-value">{resumen.totalProductos}</span>
          </div>
          <div className="card">
            <span className="card-label">Unidades en stock</span>
            <span className="card-value">{resumen.totalUnidades}</span>
          </div>
          <div className="card">
            <span className="card-label">Valor del inventario</span>
            <span className="card-value">{money(resumen.valorInventario)}</span>
          </div>
          <div className={`card ${resumen.alertasStockBajo ? "alert" : ""}`}>
            <span className="card-label">Alertas de stock bajo</span>
            <span className="card-value">{resumen.alertasStockBajo}</span>
          </div>
        </section>
      )}

      <div className="grid">
        <section className="panel">
          <h2>Inventario</h2>
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Producto</th>
                <th>Categoría</th>
                <th className="num">Precio</th>
                <th className="num">Stock</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => (
                <tr key={p.id} className={p.stockBajo ? "row-alert" : ""}>
                  <td className="mono">{p.sku}</td>
                  <td>{p.nombre}</td>
                  <td>{p.categoria}</td>
                  <td className="num">{money(p.precio)}</td>
                  <td className="num">
                    <span className={`pill ${p.stockBajo ? "low" : "good"}`}>
                      {p.stock} {p.unidad}
                    </span>
                  </td>
                  <td>
                    <button className="link danger" onClick={() => onEliminar(p.id, p.nombre)}>
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
              {productos.length === 0 && (
                <tr><td colSpan={6} className="empty">Sin productos todavía</td></tr>
              )}
            </tbody>
          </table>
        </section>

        <div className="side">
          <section className="panel">
            <h2>Nuevo producto</h2>
            <form onSubmit={onCrearProducto} className="form">
              <input name="sku" placeholder="SKU (ej. TOR-002)" required />
              <input name="nombre" placeholder="Nombre del producto" required />
              <input name="categoria" placeholder="Categoría" />
              <div className="row">
                <input name="unidad" placeholder="Unidad" />
                <input name="precio" type="number" step="0.01" min="0" placeholder="Precio" />
              </div>
              <input name="stockMinimo" type="number" min="0" placeholder="Stock mínimo" />
              <button type="submit">Agregar producto</button>
            </form>
          </section>

          <section className="panel">
            <h2>Registrar movimiento</h2>
            <form onSubmit={onMovimiento} className="form">
              <select name="productoId" required defaultValue="">
                <option value="" disabled>Selecciona un producto</option>
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>
                ))}
              </select>
              <div className="row">
                <select name="tipo" defaultValue="entrada">
                  <option value="entrada">Entrada</option>
                  <option value="salida">Salida</option>
                </select>
                <input name="cantidad" type="number" min="1" placeholder="Cantidad" required />
              </div>
              <input name="motivo" placeholder="Motivo (opcional)" />
              <button type="submit">Registrar</button>
            </form>
          </section>
        </div>
      </div>

      <section className="panel">
        <h2>Movimientos recientes</h2>
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Producto</th>
              <th>Tipo</th>
              <th className="num">Cantidad</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            {movimientos.slice(0, 12).map((m) => (
              <tr key={m.id}>
                <td className="mono">{m.creado_en}</td>
                <td>{m.producto_nombre}</td>
                <td>
                  <span className={`tag ${m.tipo}`}>{m.tipo}</span>
                </td>
                <td className="num">{m.cantidad}</td>
                <td>{m.motivo || "—"}</td>
              </tr>
            ))}
            {movimientos.length === 0 && (
              <tr><td colSpan={5} className="empty">Sin movimientos todavía</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <footer className="footer">Almacén VetaNorte · Sistema de inventario</footer>
    </div>
  );
}
