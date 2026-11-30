import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type FixtureOrder = { id: string; customerId: string };

function loadFixtureOrders(): FixtureOrder[] {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "data/orders.json"), "utf-8"),
  ) as FixtureOrder[];
}

/** Ids da massa atual para um customerId (ordenados). */
export function fixtureOrderIdsFor(customerId: string): string[] {
  return loadFixtureOrders()
    .filter((order) => order.customerId === customerId)
    .map((order) => order.id)
    .sort();
}
