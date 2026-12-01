import React from "react";
import { StaffConsole } from "@/components/StaffConsole";

export const dynamic = "force-dynamic";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return <StaffConsole initialTab={tab} />;
}
