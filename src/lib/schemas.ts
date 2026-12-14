import { z } from "zod";

const money = (label = "Amount") =>
  z.number({ error: `Enter a valid ${label.toLowerCase()}` }).finite().max(1_000_000_000, "That's too large");

const positiveMoney = (label = "Amount") => money(label).gt(0, `${label} must be more than $0`);
const nonNegMoney = (label = "Amount") => money(label).min(0, `${label} can't be negative`);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const transactionSchema = z.object({
  description: z.string().trim().min(1, "Add a description").max(200, "Keep it under 200 characters"),
  amount: positiveMoney(),
  type: z.enum(["income", "expense"]),
  category: z.string().min(1, "Choose a category"),
  date: isoDate,
  account: z.string().min(1, "Choose an account"),
  notes: z.string().max(1000, "Keep notes under 1000 characters"),
  gst: z.enum(["gst", "gst_free", "input_taxed", "none"]),
});
export type TransactionInput = z.infer<typeof transactionSchema>;

export const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Choose a month"),
  category: z.string().min(1, "Choose a category"),
  limit: positiveMoney("Limit"),
});
export type BudgetInput = z.infer<typeof budgetSchema>;

export const goalSchema = z
  .object({
    name: z.string().trim().min(1, "Name your goal").max(80),
    kind: z.enum(["emergency", "car", "holiday", "house", "general", "other"]),
    target: positiveMoney("Target"),
    current: nonNegMoney("Current amount"),
    targetDate: z.string(),
    monthlyContribution: nonNegMoney("Monthly contribution"),
  })
  .refine((g) => !g.targetDate || /^\d{4}-\d{2}-\d{2}$/.test(g.targetDate), {
    path: ["targetDate"],
    message: "Invalid date",
  });
export type GoalInput = z.infer<typeof goalSchema>;

export const holdingSchema = z.object({
  name: z.string().trim().min(1, "Add a name").max(100),
  symbol: z.string().trim().max(20),
  type: z.enum(["shares", "etf", "crypto", "cash", "other"]),
  units: z.number({ error: "Enter units" }).finite().gt(0, "Units must be more than 0"),
  costBase: nonNegMoney("Total invested"),
  price: nonNegMoney("Price"),
  priceDate: isoDate,
  notes: z.string().max(500),
});
export type HoldingInput = z.infer<typeof holdingSchema>;

export const priceUpdateSchema = z.object({
  price: nonNegMoney("Price"),
  date: isoDate,
});
export type PriceUpdateInput = z.infer<typeof priceUpdateSchema>;

export const balanceSchema = z.object({
  name: z.string().trim().min(1, "Add a name").max(100),
  kind: z.enum(["asset", "liability"]),
  category: z.string().min(1, "Choose a category"),
  balance: nonNegMoney("Balance"),
  notes: z.string().max(500),
});
export type BalanceInput = z.infer<typeof balanceSchema>;

export const subscriptionSchema = z.object({
  name: z.string().trim().min(1, "Add a name").max(100),
  amount: positiveMoney(),
  frequency: z.enum(["weekly", "fortnightly", "monthly", "quarterly", "yearly"]),
  nextRenewal: isoDate,
  category: z.string().min(1, "Choose a category"),
  active: z.boolean(),
});
export type SubscriptionInput = z.infer<typeof subscriptionSchema>;

export const settingsSchema = z.object({
  bank: z.object({ basiqUserId: z.string().nullable(), connectedAt: z.string().nullable(), lastSync: z.string().nullable() }).optional(),
  currency: z.string().length(3),
  dateFormat: z.enum(["dd/MM/yyyy", "d MMM yyyy", "yyyy-MM-dd"]),
  theme: z.enum(["dark", "light"]),
  fyStartMonth: z.number().int().min(1).max(12),
  monthlyIncomeAssumption: nonNegMoney("Monthly income"),
  includePortfolioInNetWorth: z.boolean(),
  dashboard: z.object({
    defaultRange: z.enum(["3m", "6m", "12m", "fy", "all"]),
    showNetWorth: z.boolean(),
    showIncomeExpense: z.boolean(),
    showSpending: z.boolean(),
    showSavings: z.boolean(),
    showAllocation: z.boolean(),
    showRecent: z.boolean(),
  }),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export const emailSchema = z.object({ email: z.email("Enter a valid email") });
export const loginSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
export const signupSchema = z
  .object({
    email: z.email("Enter a valid email"),
    password: z.string().min(8, "Use at least 8 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });
export const newPasswordSchema = z
  .object({ password: z.string().min(8, "Use at least 8 characters"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });
