import type { TransactionType } from "../types";

export type CategoryType = Exclude<TransactionType, "transfer">;

export const categoryIcons = {
  "restaurant-outline": { label: "Talheres", color: "#B52D73" },
  "card-outline": { label: "Cartão", color: "#7049BB" },
  "wine-outline": { label: "Taça", color: "#5732BB" },
  "home-outline": { label: "Casa", color: "#256CAB" },
  "bag-handle-outline": { label: "Sacola", color: "#AB366D" },
  "person-outline": { label: "Pessoa", color: "#BD434B" },
  "receipt-outline": { label: "Recibo", color: "#AC473D" },
  "school-outline": { label: "Formatura", color: "#464FAA" },
  "ticket-outline": { label: "Ingresso", color: "#8F6418" },
  "medkit-outline": { label: "Kit médico", color: "#A04468" },
  "car-outline": { label: "Carro", color: "#2F648C" },
  "briefcase-outline": { label: "Maleta", color: "#1B775A" },
  "laptop-outline": { label: "Computador", color: "#3461A0" },
  "wallet-outline": { label: "Carteira", color: "#267360" },
  "gift-outline": { label: "Presente", color: "#9D4970" },
  "trending-up-outline": { label: "Gráfico", color: "#40743B" },
  "pricetag-outline": { label: "Etiqueta", color: "#576574" },
  "ellipsis-horizontal": { label: "Reticências", color: "#576574" },
} as const;

export type CategoryIcon = keyof typeof categoryIcons;

export interface Category {
  id: string;
  label: string;
  type: CategoryType;
  icon: CategoryIcon;
  parentId?: string;
  archived?: boolean;
}

export const defaultCategories: readonly Category[] = [
  { id: "food", label: "Alimentação", type: "expense", icon: "restaurant-outline" },
  { id: "subscriptions", label: "Assinaturas e serviços", type: "expense", icon: "card-outline" },
  { id: "dining", label: "Bares e restaurantes", type: "expense", icon: "wine-outline" },
  { id: "home", label: "Casa", type: "expense", icon: "home-outline" },
  { id: "shopping", label: "Compras", type: "expense", icon: "bag-handle-outline" },
  { id: "personal-care", label: "Cuidados pessoais", type: "expense", icon: "person-outline" },
  { id: "debts", label: "Dívidas e empréstimos", type: "expense", icon: "receipt-outline" },
  { id: "education", label: "Educação", type: "expense", icon: "school-outline" },
  { id: "fun", label: "Lazer", type: "expense", icon: "ticket-outline" },
  { id: "health", label: "Saúde", type: "expense", icon: "medkit-outline" },
  { id: "transport", label: "Transporte", type: "expense", icon: "car-outline" },
  { id: "other-expense", label: "Outros gastos", type: "expense", icon: "ellipsis-horizontal" },
  { id: "salary", label: "Salário", type: "income", icon: "briefcase-outline" },
  { id: "freelance", label: "Renda extra", type: "income", icon: "laptop-outline" },
  { id: "other-income", label: "Outras receitas", type: "income", icon: "wallet-outline" },
];

export function isCategoryIcon(value: unknown): value is CategoryIcon {
  return typeof value === "string" && Object.hasOwn(categoryIcons, value);
}

export function isCategoryArchived(category: Category, catalog: readonly Category[]) {
  return Boolean(category.archived || (category.parentId &&
    catalog.find((parent) => parent.id === category.parentId)?.archived));
}

export function categoryLabel(category: Pick<Category, "label" | "parentId">, catalog: readonly Category[]) {
  const parent = category.parentId && catalog.find((item) => item.id === category.parentId);
  return parent ? `${parent.label} / ${category.label}` : category.label;
}

export function getCategory(id: string, catalog: readonly Category[]) {
  if (id === "transfer") return {
    id, label: "Transferência", icon: "swap-horizontal-outline" as const, color: "#6254A3",
  };
  const category = catalog.find((item) => item.id === id);
  return category
    ? { ...category, label: categoryLabel(category, catalog), color: categoryIcons[category.icon].color }
    : { id, label: "Categoria", icon: "pricetag-outline" as const, color: categoryIcons["pricetag-outline"].color };
}
