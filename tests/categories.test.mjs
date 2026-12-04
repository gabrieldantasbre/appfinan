import assert from "node:assert/strict";
import { test } from "node:test";
import { getCategory, isCategoryArchived } from "../src/lib/categories.ts";
import { categoryTotals, decodeData, demoData, emptyData, parseBackup, serializeBackup } from "../src/lib/finance.ts";

const parent = { id: "travel", label: "Viagens", type: "expense", icon: "car-outline" };
const child = { id: "lodging", label: "Hospedagem", type: "expense", icon: "home-outline", parentId: parent.id };

test("backups antigos recebem as categorias atuais e mantêm os vínculos dos lançamentos", () => {
  const { categories, ...legacy } = demoData();
  const restored = decodeData(legacy);
  assert.deepEqual(restored.categories, categories);
  assert.deepEqual(restored.transactions, legacy.transactions);
  assert.equal(getCategory("home", restored.categories).label, "Casa");
});

test("backup e totais preservam lançamentos em subcategorias de um grupo arquivado", () => {
  const data = demoData();
  data.categories.push({ ...parent, archived: true }, child);
  data.transactions = [{ ...data.transactions[2], category: child.id }];
  const restored = parseBackup(serializeBackup(data));
  assert.deepEqual(restored, data);
  const restoredChild = restored.categories.find((item) => item.id === child.id);
  assert.equal(isCategoryArchived(restoredChild, restored.categories), true);
  const catalog = restored.categories.map((item) => item.id === parent.id ? { ...item, archived: false } : item);
  assert.equal(isCategoryArchived(restoredChild, catalog), false);
  assert.equal(isCategoryArchived({ ...restoredChild, archived: true }, catalog), true);
  assert.deepEqual(categoryTotals(restored.transactions, restored.categories).map(({ label, total }) => ({ label, total })), [
    { label: "Viagens / Hospedagem", total: data.transactions[0].amountCents },
  ]);
});

test("restauração rejeita subcategorias inválidas, ícones desconhecidos e lançamentos com categoria incompatível", () => {
  for (const categories of [
    [child],
    [{ ...parent, type: "income" }, child],
    [{ ...parent, parentId: child.id }, child],
    [parent, { ...child, icon: "constructor" }],
  ]) {
    const data = emptyData();
    data.categories.push(...categories);
    assert.throws(() => decodeData(data));
  }
  const data = demoData();
  data.categories.push(parent, child);
  data.transactions[0].category = child.id;
  assert.throws(() => decodeData(data));
});
