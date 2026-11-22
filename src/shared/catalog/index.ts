import data from "./catalog-data.json";
import licenseData from "./licenses.json";
import type { WorshipItem } from "../contracts";
export const catalog = data as WorshipItem[];
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function lookupCatalogItem(id: string) {
  return catalog.find((i) => i.id === id) || null;
}
export function searchCatalog(q: string) {
  const term = normalize(q);
  return catalog
    .filter(
      (i) =>
        !term || normalize(i.reference + " " + (i.text || "")).includes(term),
    )
    .slice(0, 80);
}
export const licenses = licenseData;
