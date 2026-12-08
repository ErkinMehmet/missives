import { test } from "node:test";
import assert from "node:assert/strict";

import { aujourdhui, initiales, lireAge, lireDate, nouveauJour, normaliserCode, quandCourt } from "@/format";

test("initiales", () => {
  assert.equal(initiales("Marie-Ève"), "MÈ");
  assert.equal(initiales("bob"), "B");
  assert.equal(initiales("  jean paul sartre "), "JP");
  assert.equal(initiales(""), "?");
});

test("normaliserCode accepte minuscules, espaces et tirets", () => {
  assert.equal(normaliserCode(" k7q-2m9 "), "K7Q2M9");
});

test("lireAge", () => {
  assert.equal(lireAge(""), null);
  assert.equal(lireAge(" 30 "), 30);
  assert.equal(lireAge("12"), undefined);
  assert.equal(lireAge("121"), undefined);
  assert.equal(lireAge("3a"), undefined);
});

test("lireDate : passé, aujourd'hui, futur, invalide", () => {
  const maintenant = new Date(2026, 11, 8, 15, 30);
  assert.equal(lireDate("2026-12-08", maintenant), maintenant);
  assert.deepEqual(lireDate("2025-07-14", maintenant), new Date(2025, 6, 14, 12));
  assert.equal(lireDate("2026-12-09", maintenant), null);
  assert.equal(lireDate("2026-02-31", maintenant), null);
  assert.equal(lireDate("14/07/2025", maintenant), null);
  assert.equal(aujourdhui(maintenant), "2026-12-08");
});

test("quandCourt et nouveauJour", () => {
  const maintenant = new Date(2026, 11, 8, 15, 30);
  assert.equal(quandCourt(new Date(2026, 11, 7, 9).toISOString(), maintenant), "hier");
  assert.match(quandCourt(new Date(2026, 11, 8, 9, 5).toISOString(), maintenant), /09/);
  assert.equal(nouveauJour(undefined, maintenant.toISOString()), true);
  assert.equal(nouveauJour(new Date(2026, 11, 8, 1).toISOString(), maintenant.toISOString()), false);
  assert.equal(nouveauJour(new Date(2026, 11, 7, 23).toISOString(), maintenant.toISOString()), true);
});
