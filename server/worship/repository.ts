import { lookupCatalogItem } from "../library/catalog";
import type { DB } from "../db";
import type { WorshipState } from "../../src/shared/contracts";
import { HttpError } from "../auth/authorization";
export function readWorship(db: DB, id: string): WorshipState {
  const r = db.prepare("SELECT * FROM worship WHERE id=?").get(id);
  if (!r) throw new HttpError(404, "Culto não encontrado.");
  return {
    id: String(r.id),
    churchId: String(r.church_id),
    code: String(r.code),
    title: String(r.title),
    status: r.status as "live" | "ended",
    sequence: Number(r.sequence),
    operatorId: r.operator_id ? String(r.operator_id) : null,
    current: r.current
      ? lookupCatalogItem(JSON.parse(String(r.current)).id) ||
        JSON.parse(String(r.current))
      : null,
  };
}
