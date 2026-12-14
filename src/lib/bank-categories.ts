// Maps bank transactions to Ledger categories. Pure and deterministic.
// Order matters: the first matching rule wins. Matching is on the cleaned
// description, the ANZSIC subClass title Basiq provides for payments, and the
// transaction class.
import { defaultGstFor } from "./constants";
import type { GstTreatment, TransactionType } from "./types";

interface Rule {
  category: string;
  words?: RegExp;
  subClass?: RegExp;
  classes?: string[];
}

const EXPENSE_RULES: Rule[] = [
  { category: "Bank fees", classes: ["bank-fee"] },
  { category: "Rent & mortgage", classes: ["loan-repayment"], words: /mortgage|home ?loan/i },
  { category: "Rent & mortgage", words: /\brent\b|real ?estate|ray white|lj hooker|harcourts|belle property|mcgrath|property management/i },
  { category: "Groceries", words: /woolworths|coles\b|aldi|\biga\b|foodworks|harris farm|costco|drakes|spar\b/i, subClass: /supermarket|grocery/i },
  { category: "Fuel", words: /ampol|\bbp\b|shell|caltex|7-?eleven|united petrol|puma energy|metro petroleum|liberty oil|\bfuel\b/i, subClass: /fuel/i },
  { category: "Transport", words: /translink|go ?card|opal|myki|uber(?! ?eats)|didi|ola cabs|13cabs|linkt|citylink|e-?toll|parking|wilson parking|secure parking|transurban|qld rail|transport for/i, subClass: /taxi|transport|parking|road/i },
  { category: "Dining out", words: /mcdonald|kfc|hungry jack|domino|pizza|guzman|grill'?d|nando|subway|sushi|cafe|café|coffee|restaurant|bar & grill|uber ?eats|doordash|menulog|betty'?s burgers|zambrero|oporto|red rooster|boost juice|starbucks|gloria jean/i, subClass: /cafe|restaurant|takeaway|food service|pubs|taverns|bars/i },
  { category: "Subscriptions", words: /netflix|spotify|disney|stan\b|binge|kayo|apple\.com\/bill|itunes|icloud|google (storage|one|play)|youtube premium|amazon prime|paramount|chatgpt|openai|anthropic|claude\.ai|microsoft|adobe|canva|dropbox|patreon/i },
  { category: "Phone & internet", words: /telstra|optus|vodafone|tpg|aussie broadband|belong|amaysim|boost mobile|iinet|superloop|dodo|felix mobile|lebara/i, subClass: /telecommunication/i },
  { category: "Utilities", words: /origin energy|agl\b|energy ?australia|alinta|red energy|powershop|urban utilities|sydney water|yarra valley water|unitywater|energex|ergon|council rates/i, subClass: /electricity|gas supply|water supply/i },
  { category: "Insurance", words: /insurance|racq|nrma|aami|budget direct|allianz|suncorp|youi|bingle|qbe|real insurance/i, subClass: /insurance/i },
  { category: "Health & medical", words: /chemist|pharmacy|priceline|medibank|bupa|\bhcf\b|nib\b|hbf|ahm\b|medical|doctor|dental|dentist|physio|pathology|hospital|optometrist|specsavers/i, subClass: /pharmac|medical|health|hospital|dental/i },
  { category: "Sport & fitness", words: /anytime fitness|fitness first|snap fitness|plus fitness|goodlife|jetts|\bgym\b|tennis|rebel sport|sport/i, subClass: /fitness|sport/i },
  { category: "Education", words: /university|tafe|griffith|\buq\b|qut|school|udemy|coursera|textbook/i, subClass: /education/i },
  { category: "Entertainment", words: /event cinemas|hoyts|reading cinemas|ticketek|ticketmaster|timezone|steam|playstation|xbox|nintendo|epic games|strike bowling|eventbrite/i, subClass: /cinema|amusement|recreation|gambling|performing arts/i },
  { category: "Travel", words: /qantas|virgin australia|jetstar|rex airlines|airbnb|booking\.com|expedia|hotel|motel|webjet/i, subClass: /air transport|accommodation|travel agency/i },
  { category: "Personal care", words: /barber|hair|salon|beauty|nail|mecca|sephora/i, subClass: /hairdress|beauty|personal care/i },
  { category: "Shopping", words: /kmart|target|big w|myer|david jones|jb ?hi-?fi|harvey norman|officeworks|bunnings|ikea|amazon|ebay|uniqlo|cotton on|h&m|zara|the good guys|catch\.com|temu|shein/i, subClass: /retail|store|department/i },
  { category: "Donations (DGR)", words: /donation|red cross|salvation army|unicef|world vision|oxfam|charity/i },
  { category: "Gifts", words: /gift/i },
];

const INCOME_RULES: Rule[] = [
  { category: "Salary & wages", words: /salary|wage|payroll|\bpay\b|pay ?run|tennis for kids/i },
  { category: "Interest", classes: ["interest"], words: /interest/i },
  { category: "Tax refund", words: /\bato\b|tax ?office|tax refund/i },
  { category: "Government payments", words: /centrelink|services australia|youth allowance|austudy|jobseeker|family tax|medicare benefit/i },
  { category: "Dividends", words: /dividend|distribution|\bdiv\b/i },
  { category: "Other income", classes: ["refund"] },
];

function matches(rule: Rule, text: string, subClass: string, cls: string) {
  if (rule.classes?.includes(cls)) return true;
  if (rule.words?.test(text)) return true;
  if (subClass && rule.subClass?.test(subClass)) return true;
  return false;
}

export function categoriseBankTransaction(input: {
  description: string;
  type: TransactionType;
  subClassTitle?: string | null;
  txClass?: string | null;
}): { category: string; gst: GstTreatment } {
  const text = input.description;
  const sub = input.subClassTitle ?? "";
  const cls = input.txClass ?? "";
  const rules = input.type === "income" ? INCOME_RULES : EXPENSE_RULES;
  const hit = rules.find((r) => matches(r, text, sub, cls));
  const category = hit?.category ?? (input.type === "income" ? "Other income" : cls === "transfer" ? "Other" : "Other");
  return { category, gst: defaultGstFor(category) };
}

/** Basiq account class -> Ledger net worth category. */
export function categoriseBankAccount(classType: string): { kind: "asset" | "liability"; category: string } {
  switch (classType) {
    case "credit-card":
      return { kind: "liability", category: "Credit cards" };
    case "mortgage":
      return { kind: "liability", category: "Mortgages" };
    case "loan":
      return { kind: "liability", category: "Personal loans" };
    case "investment":
    case "term-deposit":
      return { kind: "asset", category: "Investments (not in portfolio)" };
    default:
      return { kind: "asset", category: "Bank accounts" };
  }
}
