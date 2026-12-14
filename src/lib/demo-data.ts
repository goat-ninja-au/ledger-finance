// Realistic Australian demo data, generated relative to today with a seeded
// PRNG so it's stable between reloads. Clearly flagged via settings.isDemo.
import { DEFAULT_SETTINGS } from "./constants";
import { addDays, addMonths, round2, toISO, uid } from "./format";
import type {
  BalanceItem,
  Budget,
  FinanceData,
  Goal,
  Holding,
  NetWorthSnapshot,
  PricePoint,
  Subscription,
  Transaction,
} from "./types";

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MONTHS_OF_HISTORY = 18;

export function createDemoData(now = new Date()): FinanceData {
  const rand = mulberry32(20260701);
  const between = (min: number, max: number) => round2(min + rand() * (max - min));
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

  const start = new Date(now.getFullYear(), now.getMonth() - (MONTHS_OF_HISTORY - 1), 1);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tx: Transaction[] = [];
  const add = (
    date: Date,
    description: string,
    amount: number,
    type: "income" | "expense",
    category: string,
    account = "Everyday account",
    gst: Transaction["gst"] = "gst",
    notes = "",
  ) => {
    if (date > today) return;
    tx.push({ id: uid(), date: toISO(date), description, amount: round2(amount), type, category, account, notes, gst });
  };

  // Fortnightly salary (net) + rent, starting on a Thursday-ish anchor.
  for (let d = new Date(start.getFullYear(), start.getMonth(), 3); d <= today; d = addDays(d, 14)) {
    const yearsIn = (d.getTime() - start.getTime()) / (365 * 86_400_000);
    add(d, "Salary — Brightline Engineering Pty Ltd", 3260 * (1 + 0.035 * Math.floor(yearsIn)), "income", "Salary & wages", "Everyday account", "none");
    add(addDays(d, 1), "Rent — Ray White Springfield", 1080, "expense", "Rent & mortgage", "Everyday account", "input_taxed");
  }

  const grocers = ["Woolworths", "Coles", "ALDI", "IGA"];
  const dining = ["Grill'd", "Guzman y Gomez", "Local café", "Sushi Train", "Betty's Burgers", "Thai Antique"];
  const shops = ["Kmart", "JB Hi-Fi", "Bunnings Warehouse", "Uniqlo", "Rebel Sport", "Amazon AU"];

  for (let m = 0; m < MONTHS_OF_HISTORY; m++) {
    const base = addMonths(start, m);
    const y = base.getFullYear();
    const mo = base.getMonth();
    const day = (n: number) => new Date(y, mo, n);

    // Weekly groceries
    for (const d of [2, 9, 16, 23]) add(day(d), pick(grocers), between(95, 185), "expense", "Groceries", "Everyday account", "gst_free");
    // Fuel x3
    for (const d of [5, 14, 25]) add(day(d), pick(["Ampol", "BP", "7-Eleven Fuel", "Shell"]), between(62, 88), "expense", "Fuel");
    // Public transport
    add(day(12), "Translink go card top-up", 50, "expense", "Transport");
    // Dining out
    const meals = 3 + Math.floor(rand() * 4);
    for (let i = 0; i < meals; i++) add(day(1 + Math.floor(rand() * 27)), pick(dining), between(18, 72), "expense", "Dining out");
    // Shopping
    const buys = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < buys; i++) add(day(1 + Math.floor(rand() * 27)), pick(shops), between(25, 210), "expense", "Shopping");
    // Bills
    add(day(8), "Telstra — mobile", 65, "expense", "Phone & internet");
    add(day(10), "Aussie Broadband NBN", 89, "expense", "Phone & internet");
    if (mo % 3 === 1) add(day(18), "Origin Energy — electricity", between(240, 380), "expense", "Utilities");
    if (mo % 3 === 2) add(day(20), "Urban Utilities — water", between(110, 160), "expense", "Utilities");
    add(day(15), "RACQ Insurance — car", 96, "expense", "Insurance");
    add(day(4), "Medibank — health cover", 142, "expense", "Health & medical", "Everyday account", "gst_free");
    add(day(6), "Anytime Fitness", 58, "expense", "Sport & fitness");
    // Subscriptions (match subscription manager)
    add(day(11), "Netflix", 18.99, "expense", "Subscriptions");
    add(day(17), "Spotify Premium", 13.99, "expense", "Subscriptions");
    add(day(21), "iCloud+ 200GB", 4.49, "expense", "Subscriptions");
    // Entertainment & personal care
    if (rand() > 0.35) add(day(1 + Math.floor(rand() * 27)), pick(["Event Cinemas", "Ticketek", "Timezone", "Bowling — Strike"]), between(22, 95), "expense", "Entertainment");
    if (rand() > 0.5) add(day(1 + Math.floor(rand() * 27)), pick(["Barber — Springfield Central", "Priceline", "Chemist Warehouse"]), between(25, 60), "expense", "Personal care");
    // Health
    if (rand() > 0.7) add(day(1 + Math.floor(rand() * 27)), "GP visit — gap fee", between(35, 55), "expense", "Health & medical", "Everyday account", "gst_free");
    // Interest on savings
    add(day(28), "ING Savings Maximiser — interest", between(38, 64) * (1 + m * 0.04), "income", "Interest", "Savings account", "input_taxed");
    // Side income (some months)
    if (rand() > 0.55) add(day(1 + Math.floor(rand() * 27)), "Freelance website project", between(350, 1200), "income", "Freelance / ABN income", "Everyday account", "gst");
    // Tax-related expenses (occasional)
    if (rand() > 0.75) add(day(1 + Math.floor(rand() * 27)), pick(["Officeworks — work supplies", "Udemy — professional course", "Laptop stand (work)"]), between(30, 160), "expense", pick(["Work-related expenses", "Self-education (work-related)"]));
    if (mo === 5) add(day(26), "Red Cross — donation", 100, "expense", "Donations (DGR)", "Everyday account", "none");
    // Dividends (quarterly)
    if (mo % 3 === 0) add(day(22), "VAS distribution", between(120, 180), "income", "Dividends", "Everyday account", "none");
    // Travel (twice a year)
    if (mo === 3 || mo === 9) add(day(9), pick(["Virgin Australia — SYD", "Qantas — MEL", "Jetstar — CNS"]), between(280, 520), "expense", "Travel");
    // Gifts in December
    if (mo === 11) {
      add(day(15), "Christmas gifts — Myer", between(180, 320), "expense", "Gifts");
      add(day(19), "Christmas gifts — Kmart", between(60, 140), "expense", "Gifts");
    }
  }

  // Tax refund in August of each FY
  for (let y = start.getFullYear(); y <= now.getFullYear(); y++) {
    const d = new Date(y, 7, 14);
    if (d >= start) add(d, "ATO — tax refund", between(650, 1400), "income", "Tax refund", "Everyday account", "none");
  }

  tx.sort((a, b) => b.date.localeCompare(a.date));

  // Budgets for the current and previous 5 months
  const budgetPlan: [string, number][] = [
    ["Groceries", 650],
    ["Dining out", 220],
    ["Fuel", 240],
    ["Shopping", 250],
    ["Entertainment", 120],
    ["Subscriptions", 45],
    ["Phone & internet", 160],
    ["Personal care", 60],
  ];
  const budgets: Budget[] = [];
  for (let i = 5; i >= 0; i--) {
    const mk = toISO(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -i)).slice(0, 7);
    for (const [category, limit] of budgetPlan) budgets.push({ id: uid(), month: mk, category, limit });
  }

  const goalDate = (months: number) => toISO(addMonths(now, months));
  const goals: Goal[] = [
    { id: uid(), name: "Emergency fund", kind: "emergency", target: 15000, current: 11200, targetDate: goalDate(8), monthlyContribution: 500 },
    { id: uid(), name: "House deposit — Ipswich corridor", kind: "house", target: 60000, current: 18400, targetDate: goalDate(48), monthlyContribution: 800 },
    { id: uid(), name: "Japan trip", kind: "holiday", target: 5500, current: 2350, targetDate: goalDate(7), monthlyContribution: 400 },
    { id: uid(), name: "Car upgrade", kind: "car", target: 12000, current: 1800, targetDate: goalDate(18), monthlyContribution: 250 },
  ];

  // Investments — manual prices only (illustrative, NOT live market data).
  const holdingStart = toISO(start);
  const holdings: Holding[] = [
    { id: uid(), name: "Vanguard Australian Shares ETF", symbol: "VAS", type: "etf", units: 120, costBase: 11160, price: 0, priceDate: holdingStart, notes: "" },
    { id: uid(), name: "BetaShares NASDAQ 100 ETF", symbol: "NDQ", type: "etf", units: 85, costBase: 3740, price: 0, priceDate: holdingStart, notes: "" },
    { id: uid(), name: "Commonwealth Bank", symbol: "CBA", type: "shares", units: 12, costBase: 1450, price: 0, priceDate: holdingStart, notes: "" },
    { id: uid(), name: "Bitcoin", symbol: "BTC", type: "crypto", units: 0.045, costBase: 3600, price: 0, priceDate: holdingStart, notes: "Held on exchange" },
    { id: uid(), name: "Term deposit — 12 months", symbol: "TD", type: "cash", units: 1, costBase: 5000, price: 0, priceDate: holdingStart, notes: "4.6% p.a." },
  ];
  // Illustrative manual price paths (start → end, with gentle noise).
  const paths: Record<string, [number, number, number]> = {
    VAS: [93, 104.5, 0.025],
    NDQ: [44, 53.2, 0.04],
    CBA: [121, 158.4, 0.03],
    BTC: [80000, 132000, 0.09],
    TD: [5000, 5190, 0],
  };
  const pricePoints: PricePoint[] = [];
  for (const h of holdings) {
    const [p0, p1, vol] = paths[h.symbol];
    let last = p0;
    for (let m = 0; m < MONTHS_OF_HISTORY; m++) {
      const d = addMonths(start, m);
      const date = m === MONTHS_OF_HISTORY - 1 ? today : new Date(d.getFullYear(), d.getMonth() + 1, 0);
      const trend = p0 + ((p1 - p0) * m) / (MONTHS_OF_HISTORY - 1);
      const price = round2(m === MONTHS_OF_HISTORY - 1 ? p1 : trend * (1 + (rand() - 0.5) * 2 * vol));
      pricePoints.push({ id: uid(), holdingId: h.id, date: toISO(date), price });
      last = price;
    }
    h.price = last;
    h.priceDate = toISO(today);
  }

  const balances: BalanceItem[] = [
    { id: uid(), name: "CommBank Everyday", kind: "asset", category: "Bank accounts", balance: 4180.55, notes: "" },
    { id: uid(), name: "ING Savings Maximiser", kind: "asset", category: "Bank accounts", balance: 33750, notes: "Holds goal savings" },
    { id: uid(), name: "Cash on hand", kind: "asset", category: "Cash", balance: 220, notes: "" },
    { id: uid(), name: "AustralianSuper — Balanced", kind: "asset", category: "Superannuation", balance: 28640, notes: "Preservation age applies" },
    { id: uid(), name: "2019 Toyota Corolla", kind: "asset", category: "Vehicles", balance: 17500, notes: "Estimated resale value" },
    { id: uid(), name: "CommBank Low Rate Mastercard", kind: "liability", category: "Credit cards", balance: 1240.3, notes: "" },
    { id: uid(), name: "HECS-HELP — Bachelor of Engineering", kind: "liability", category: "HECS-HELP", balance: 31450, notes: "Indexed each 1 June — check myGov for the official balance" },
    { id: uid(), name: "Car loan — Plenti", kind: "liability", category: "Car loans", balance: 6900, notes: "" },
  ];

  // Monthly net worth snapshots trending up to roughly today's totals.
  const portfolioNow = holdings.reduce((s, h) => s + h.units * h.price, 0);
  const assetsNow = balances.filter((b) => b.kind === "asset").reduce((s, b) => s + b.balance, 0) + portfolioNow;
  const liabNow = balances.filter((b) => b.kind === "liability").reduce((s, b) => s + b.balance, 0);
  const snapshots: NetWorthSnapshot[] = [];
  for (let m = 0; m < MONTHS_OF_HISTORY - 1; m++) {
    const d = addMonths(start, m);
    const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const back = MONTHS_OF_HISTORY - 1 - m;
    snapshots.push({
      id: uid(),
      date: toISO(endOfMonth),
      assets: round2(assetsNow * (1 - back * 0.021) * (1 + (rand() - 0.5) * 0.012)),
      liabilities: round2(liabNow * (1 + back * 0.018)),
    });
  }

  const subscriptions: Subscription[] = [
    { id: uid(), name: "Netflix Standard", amount: 18.99, frequency: "monthly", nextRenewal: toISO(new Date(now.getFullYear(), now.getMonth(), 11)), category: "Streaming", active: true },
    { id: uid(), name: "Spotify Premium", amount: 13.99, frequency: "monthly", nextRenewal: toISO(new Date(now.getFullYear(), now.getMonth(), 17)), category: "Music", active: true },
    { id: uid(), name: "iCloud+ 200GB", amount: 4.49, frequency: "monthly", nextRenewal: toISO(new Date(now.getFullYear(), now.getMonth(), 21)), category: "Cloud storage", active: true },
    { id: uid(), name: "Anytime Fitness", amount: 58, frequency: "monthly", nextRenewal: toISO(new Date(now.getFullYear(), now.getMonth(), 6)), category: "Fitness", active: true },
    { id: uid(), name: "Microsoft 365 Personal", amount: 139, frequency: "yearly", nextRenewal: toISO(addDays(now, 24)), category: "Software", active: true },
    { id: uid(), name: "Amazon Prime", amount: 9.99, frequency: "monthly", nextRenewal: toISO(addDays(now, 9)), category: "Streaming", active: true },
    { id: uid(), name: "The Australian Financial Review", amount: 99, frequency: "quarterly", nextRenewal: toISO(addDays(now, 52)), category: "News", active: false },
  ];

  return {
    transactions: tx,
    budgets,
    goals,
    holdings,
    pricePoints,
    balances,
    snapshots,
    subscriptions,
    settings: { ...DEFAULT_SETTINGS, monthlyIncomeAssumption: 7060, isDemo: true },
  };
}

export function createEmptyData(): FinanceData {
  return {
    transactions: [],
    budgets: [],
    goals: [],
    holdings: [],
    pricePoints: [],
    balances: [],
    snapshots: [],
    subscriptions: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
