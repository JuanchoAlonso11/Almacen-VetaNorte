import { createApp } from "./app.js";
import { createDb, seedIfEmpty } from "./db.js";

const PORT = process.env.PORT || 4000;

const db = createDb();
seedIfEmpty(db);

const app = createApp(db);

app.listen(PORT, () => {
  console.log(`[almacen-vetanorte] API escuchando en http://localhost:${PORT}`);
});
