import { getDb } from "./index";

const db = getDb();
const counts = {
  restaurants: (db.prepare("SELECT COUNT(*) as c FROM restaurants").get() as { c: number }).c,
  tables: (db.prepare("SELECT COUNT(*) as c FROM tables").get() as { c: number }).c,
  categories: (db.prepare("SELECT COUNT(*) as c FROM menu_categories").get() as { c: number }).c,
  items: (db.prepare("SELECT COUNT(*) as c FROM menu_items").get() as { c: number }).c,
  variants: (db.prepare("SELECT COUNT(*) as c FROM menu_item_variants").get() as { c: number }).c,
  assistance: (db.prepare("SELECT COUNT(*) as c FROM assistance_catalogue").get() as { c: number }).c,
  staff: (db.prepare("SELECT COUNT(*) as c FROM staff_accounts").get() as { c: number }).c,
};
console.log("Seeded Table Assiisst DB:", counts);
