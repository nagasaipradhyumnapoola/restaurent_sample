import { getDb } from "./index";

async function main() {
  const db = await getDb();
  const counts = {
    restaurants: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM restaurants"))?.c ?? 0,
    tables: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM tables"))?.c ?? 0,
    categories: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM menu_categories"))?.c ?? 0,
    items: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM menu_items"))?.c ?? 0,
    variants: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM menu_item_variants"))?.c ?? 0,
    assistance: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM assistance_catalogue"))?.c ?? 0,
    staff: (await db.queryOne<{ c: number }>("SELECT COUNT(*) as c FROM staff_accounts"))?.c ?? 0,
  };
  console.log("Seeded Table Assiisst DB:", counts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
