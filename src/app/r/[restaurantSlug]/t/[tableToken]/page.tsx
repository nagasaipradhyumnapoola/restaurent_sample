import React from "react";
import { TableShellClient } from "@/components/TableShellClient";

export const dynamic = "force-dynamic";

export default async function TableEntryPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string; tableToken: string }>;
}) {
  const { restaurantSlug, tableToken } = await params;
  return <TableShellClient restaurantSlug={restaurantSlug} tableToken={tableToken} />;
}
