import { Router } from "express";
import licenses from "./licenses.json";
import { lookupCatalogItem, searchCatalog } from "./catalog";
import { HttpError } from "../auth/authorization";
export function libraryRoutes() {
  const r = Router();
  r.get("/library/search", (q, s) =>
    s.json(searchCatalog(String(q.query.q || ""))),
  );
  r.get("/library/licenses", (_q, s) => s.json(licenses));
  r.get("/library/items/:id", (q, s) => {
    const item = lookupCatalogItem(String(q.params.id));
    if (!item)
      throw new HttpError(
        404,
        "Referência não disponível no catálogo demonstrativo.",
      );
    s.json(item);
  });
  return r;
}
