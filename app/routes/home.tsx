import { useMemo, useEffect, useState } from "react";
import type { Route } from "./+types/home";

const SITE_URL = "https://www.subscriptioncostcalculator.com/";

export const meta: Route.MetaFunction = () => [
  {
    title: "Subscription Cost Calculator (Monthly, Annual, 5-Year Totals)",
  },
  {
    name: "description",
    content:
      "Add your subscriptions, pick billing periods, and instantly see total monthly cost, total annual cost, and a 5-year estimate. Decimal-safe input with optional display rounding.",
  },

  // Open Graph
  { property: "og:type", content: "website" },
  {
    property: "og:title",
    content: "Subscription Cost Calculator (Monthly, Annual, 5-Year Totals)",
  },
  {
    property: "og:description",
    content:
      "Track your subscriptions and see monthly, annual, and 5-year totals with clear assumptions and decimal-safe math.",
  },
  { property: "og:url", content: SITE_URL },
  {
    property: "og:site_name",
    content: "SubscriptionCostCalculator.com",
  },
  { property: "og:image", content: `${SITE_URL}og-image.jpg` },

  // Twitter
  { name: "twitter:card", content: "summary_large_image" },
  {
    name: "twitter:title",
    content: "Subscription Cost Calculator",
  },
  {
    name: "twitter:description",
    content:
      "Add subscriptions and see monthly, annual, and 5-year totals with decimal-safe input and optional display rounding.",
  },
  { name: "twitter:image", content: `${SITE_URL}og-image.jpg` },

  // Canonical
  { tagName: "link", rel: "canonical", href: SITE_URL },
];

type BillingPeriod =
  | "hourly"
  | "weekly"
  | "monthly"
  | "biweekly"
  | "every_4_weeks"
  | "daily"
  | "annual";

const PERIOD_LABEL: Record<BillingPeriod, string> = {
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  every_4_weeks: "Every 4 weeks (28 days)",
  monthly: "Monthly",
  annual: "Annual",
};

const PERIOD_ORDER: BillingPeriod[] = [
  "hourly",
  "daily",
  "weekly",
  "biweekly",
  "every_4_weeks",
  "monthly",
  "annual",
];

const CURRENCY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "USD", label: "USD" },
  { code: "CAD", label: "CAD" },
  { code: "EUR", label: "EUR" },
  { code: "GBP", label: "GBP" },
  { code: "AUD", label: "AUD" },
  { code: "NZD", label: "NZD" },
  { code: "JPY", label: "JPY" },
  { code: "CNY", label: "CNY" },
  { code: "HKD", label: "HKD" },
  { code: "SGD", label: "SGD" },
  { code: "INR", label: "INR" },
  { code: "KRW", label: "KRW" },
  { code: "CHF", label: "CHF" },
  { code: "SEK", label: "SEK" },
  { code: "NOK", label: "NOK" },
  { code: "DKK", label: "DKK" },
  { code: "MXN", label: "MXN" },
  { code: "BRL", label: "BRL" },
];

/**
 * Internal link whitelist constraint: only render links that exist.
 * If a link is not in ROUTE_WHITELIST, it must not appear anywhere in the UI.
 */
const ROUTE_WHITELIST = new Set<string>([
  // Home
  "/",
]);

function SafeLink({
  href,
  className,
  children,
  id,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  id?: string;
}) {
  if (!ROUTE_WHITELIST.has(href)) return null;
  return (
    <a id={id} href={href} className={className}>
      {children}
    </a>
  );
}

function safeJsonParseBoolean(value: string | null, fallback: boolean) {
  if (value === null) return fallback;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "boolean" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeCurrency(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const v = value.toUpperCase();
  return CURRENCY_OPTIONS.some((c) => c.code === v) ? v : fallback;
}

function safeDisplayDecimals(value: string | null, fallback: 0 | 2 | 4 | 6) {
  if (value === null) return fallback;
  const n = Number(value);
  if (n === 0 || n === 2 || n === 4 || n === 6) return n as 0 | 2 | 4 | 6;
  return fallback;
}

/**
 * Decimal-safe math (no float drift in computation).
 * We parse user input to a scaled integer (micro-units) and keep all conversions as rational BigInt.
 */
const SCALE = 1_000_000n; // 6 decimal places preserved end-to-end

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

type Rational = { n: bigint; d: bigint }; // n/d

function normRational(r: Rational): Rational {
  if (r.d === 0n) return { n: 0n, d: 1n };
  let n = r.n;
  let d = r.d;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcdBigInt(n, d);
  return { n: n / g, d: d / g };
}

function addR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
}

function subR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
}

function mulR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.n, d: a.d * b.d });
}

function divR(a: Rational, b: Rational): Rational {
  if (b.n === 0n) return { n: 0n, d: 1n };
  return normRational({ n: a.n * b.d, d: a.d * b.n });
}

function fromScaledUnits(scaled: bigint): Rational {
  return { n: scaled, d: SCALE };
}

function toScaledUnits(r: Rational): bigint {
  const rr = normRational(r);
  return (rr.n * SCALE) / rr.d;
}

function absBigInt(x: bigint) {
  return x < 0n ? -x : x;
}

function roundScaledToDigits(scaled: bigint, digits: number): bigint {
  const d = Math.max(0, Math.min(6, digits));
  const drop = 6 - d;
  const factor = 10n ** BigInt(drop);
  const half = factor / 2n;

  const neg = scaled < 0n;
  const x = absBigInt(scaled);
  const rounded = (x + half) / factor;
  const back = rounded * factor;
  return neg ? -back : back;
}

function scaledToDecimalString(
  scaled: bigint,
  digits: number,
  opts?: { fixed?: boolean; trimTrailingZeros?: boolean },
): string {
  const d = Math.max(0, Math.min(6, digits));
  const neg = scaled < 0n;
  const x = absBigInt(scaled);

  const intPart = x / SCALE;
  const fracPart = x % SCALE;

  const fracStr6 = fracPart.toString().padStart(6, "0");
  const fracStr = d === 0 ? "" : fracStr6.slice(0, d);

  let out = d === 0 ? intPart.toString() : `${intPart.toString()}.${fracStr}`;

  if (opts?.trimTrailingZeros && d > 0) {
    out = out.replace(/(\.\d*?[1-9])0+$/u, "$1").replace(/\.0+$/u, "");
  }

  if (opts?.fixed && d > 0) {
    const m = out.match(/^(-?\d+)(?:\.(\d+))?$/u);
    if (m) {
      const a = m[1];
      const b = (m[2] ?? "").padEnd(d, "0").slice(0, d);
      out = `${a}.${b}`;
    }
  }

  return neg ? `-${out}` : out;
}

/**
 * Robust money/decimal parsing.
 * Rules:
 * - Keep the raw string until validated
 * - Accept: "$1,234.56", "1 234.56", "1250.50", ".5", "12."
 * - Accept comma-decimal ONLY when it is clearly a decimal (exactly 2 digits after comma), like "1250,50"
 * - Reject ambiguous comma usage like "1,2" or "1,234,56"
 * - Reject negatives
 */
function parseMoneyToScaled(input: string): {
  ok: boolean;
  scaled?: bigint;
  normalized?: string;
  error?: string;
} {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter a subscription price." };

  const sanitized = raw.replace(/[^\d.,+\-()\s$€£¥₹₩₽₫₴₱₦₲₵₡₺₸]/g, "");

  const isParenNeg =
    sanitized.includes("(") &&
    sanitized.includes(")") &&
    !sanitized.includes("-");
  const noParens = sanitized.replace(/[()]/g, "");

  const s0 = noParens.replace(/[$€£¥₹₩₽₫₴₱₦₲₵₡₺₸]/g, "").replace(/\s+/g, "");

  if (!s0) return { ok: false, error: "Enter a subscription price." };

  const signCount = (s0.match(/[+\-]/g) ?? []).length;
  if (signCount > 1) {
    return {
      ok: false,
      error: "That number format looks unclear. Remove extra + or - signs.",
    };
  }

  let s = s0;
  const hasMinus = s.includes("-");
  s = s.replace(/[+\-]/g, "");
  const isNegative = isParenNeg || hasMinus;

  if (isNegative) {
    return { ok: false, error: "Subscription price cannot be negative." };
  }

  if (!s) {
    return {
      ok: false,
      error: "That number format looks unclear. Try 12.99 or 1,250.50.",
    };
  }

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? "." : ",";
    const thousandsSep = decimalSep === "." ? "," : ".";
    s = s.split(thousandsSep).join("");
    if (decimalSep === ",") s = s.replace(",", ".");
    if ((s.match(/\./g) ?? []).length > 1) {
      return {
        ok: false,
        error:
          "That number format is ambiguous. Use only one decimal separator (like 12.99).",
      };
    }
  } else if (lastComma !== -1 && lastDot === -1) {
    const commaCount = (s.match(/,/g) ?? []).length;
    if (commaCount !== 1) {
      return {
        ok: false,
        error:
          "That comma format is ambiguous. Use a dot for decimals (example: 12.99).",
      };
    }
    const parts = s.split(",");
    const right = parts[1] ?? "";
    if (right.length !== 2) {
      return {
        ok: false,
        error:
          "That comma-decimal format is ambiguous. Use 2 digits after the comma (example: 12,99) or use a dot (12.99).",
      };
    }
    s = `${parts[0]}.${right}`;
  } else {
    if ((s.match(/\./g) ?? []).length > 1) {
      return {
        ok: false,
        error: "That number format looks unclear. Try 12.99 or 1,250.50.",
      };
    }
    s = s.replace(/,/g, "");
  }

  if (s.startsWith(".")) s = `0${s}`;
  if (s.endsWith(".")) s = `${s}0`;

  if (!/^\d+(\.\d+)?$/u.test(s)) {
    return {
      ok: false,
      error:
        "That number format looks unclear. Try 12.99, 1,250.50, or .5 (and avoid mixed separators).",
    };
  }

  const [intStr, fracStrRaw = ""] = s.split(".");
  const fracStr = fracStrRaw.slice(0, 6);
  const fracPadded = fracStr.padEnd(6, "0");

  const intPart = BigInt(intStr || "0");
  const fracPart = BigInt(fracPadded || "0");

  const scaled = intPart * SCALE + fracPart;

  const maxScaled = 1_000_000_000n * SCALE;
  if (scaled > maxScaled) {
    return {
      ok: false,
      error:
        "That value is extremely large. Please enter a smaller price (under 1,000,000,000).",
    };
  }

  return { ok: true, scaled, normalized: s };
}

function formatMoneyFromDecimalString(
  decimalStr: string,
  currency: string,
  opts: { minimumFractionDigits: number; maximumFractionDigits: number },
) {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: opts.minimumFractionDigits,
    maximumFractionDigits: opts.maximumFractionDigits,
  }).format(n);
}

function formatGroupedNumberFromDecimalString(
  decimalStr: string,
  opts: { minimumFractionDigits: number; maximumFractionDigits: number },
) {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat(undefined, {
    useGrouping: true,
    minimumFractionDigits: opts.minimumFractionDigits,
    maximumFractionDigits: opts.maximumFractionDigits,
  }).format(n);
}

const DAYS_PER_PERIOD: Record<Exclude<BillingPeriod, "hourly">, Rational> = {
  daily: { n: 1n, d: 1n },
  weekly: { n: 7n, d: 1n },
  biweekly: { n: 14n, d: 1n },
  every_4_weeks: { n: 28n, d: 1n },
  monthly: { n: 365n, d: 12n },
  annual: { n: 365n, d: 1n },
};

function toDailyRate(amount: Rational, from: BillingPeriod): Rational {
  if (from === "hourly") {
    return mulR(amount, { n: 24n, d: 1n });
  }
  const days = DAYS_PER_PERIOD[from as Exclude<BillingPeriod, "hourly">];
  return divR(amount, days);
}

function fromDailyRate(daily: Rational, to: BillingPeriod): Rational {
  if (to === "hourly") {
    return divR(daily, { n: 24n, d: 1n });
  }
  const days = DAYS_PER_PERIOD[to as Exclude<BillingPeriod, "hourly">];
  return mulR(daily, days);
}

function convertRational(
  amount: Rational,
  from: BillingPeriod,
  to: BillingPeriod,
): Rational {
  if (from === to) return amount;
  const daily = toDailyRate(amount, from);
  return fromDailyRate(daily, to);
}

function percentStringFromRatio(ratio: Rational, digits = 2) {
  const pct = mulR(ratio, { n: 100n, d: 1n });
  const scaled = toScaledUnits(pct);
  const rounded = roundScaledToDigits(scaled, Math.max(0, Math.min(6, digits)));
  return `${scaledToDecimalString(rounded, digits, { fixed: true })}%`;
}

function safeEnvIsDev(): boolean {
  try {
    const v = (import.meta as any)?.env?.DEV;
    return Boolean(v);
  } catch {
    return false;
  }
}

type SubscriptionRow = {
  id: string;
  name: string;
  price: string;
  period: BillingPeriod;
};

function makeId() {
  return `s_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function safeSubscriptions(value: string | null): SubscriptionRow[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SubscriptionRow[] = [];
    for (const item of parsed) {
      const x = item as any;
      if (!x || typeof x !== "object") continue;
      const id = typeof x.id === "string" && x.id ? x.id : makeId();
      const name = typeof x.name === "string" ? x.name : "";
      const price = typeof x.price === "string" ? x.price : "";
      const period = PERIOD_ORDER.includes(x.period)
        ? (x.period as BillingPeriod)
        : "monthly";
      out.push({ id, name, price, period });
    }
    return out;
  } catch {
    return [];
  }
}

export default function Home() {
  const [currency, setCurrency] = useState<string>(() => {
    if (typeof window === "undefined") return "USD";
    return safeCurrency(localStorage.getItem("scc_currency"), "USD");
  });

  const [roundForDisplay, setRoundForDisplay] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return safeJsonParseBoolean(localStorage.getItem("scc_rounding"), true);
  });

  const [displayDecimals, setDisplayDecimals] = useState<0 | 2 | 4 | 6>(() => {
    if (typeof window === "undefined") return 2;
    return safeDisplayDecimals(localStorage.getItem("scc_display_decimals"), 2);
  });

  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>(() => {
    if (typeof window === "undefined") {
      return [{ id: makeId(), name: "", price: "", period: "monthly" }];
    }
    const saved = safeSubscriptions(localStorage.getItem("scc_subscriptions"));
    if (saved.length > 0) return saved;
    return [{ id: makeId(), name: "", price: "", period: "monthly" }];
  });

  const [focusedPriceId, setFocusedPriceId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem("scc_currency", currency);
    localStorage.setItem("scc_rounding", JSON.stringify(roundForDisplay));
    localStorage.setItem("scc_display_decimals", String(displayDecimals));
    localStorage.setItem("scc_subscriptions", JSON.stringify(subscriptions));
  }, [currency, roundForDisplay, displayDecimals, subscriptions]);

  const parsedRows = useMemo(() => {
    return subscriptions.map((row) => {
      const hasAny = row.name.trim().length > 0 || row.price.trim().length > 0;

      if (!hasAny) {
        return {
          ...row,
          hasAny: false,
          ok: false,
          message: "",
          parsed: { ok: false } as ReturnType<typeof parseMoneyToScaled>,
          amountR: null as Rational | null,
        };
      }

      if (!row.price.trim()) {
        return {
          ...row,
          hasAny: true,
          ok: false,
          message: "Enter a subscription price.",
          parsed: { ok: false } as ReturnType<typeof parseMoneyToScaled>,
          amountR: null as Rational | null,
        };
      }

      const parsed = parseMoneyToScaled(row.price);
      if (!parsed.ok || parsed.scaled === undefined) {
        return {
          ...row,
          hasAny: true,
          ok: false,
          message: parsed.error ?? "Enter a valid subscription price.",
          parsed,
          amountR: null as Rational | null,
        };
      }

      const amountR = fromScaledUnits(parsed.scaled);

      return {
        ...row,
        hasAny: true,
        ok: true,
        message:
          parsed.scaled === 0n
            ? "A value of 0 adds 0 to totals. If that is not what you intend, enter your subscription price."
            : "",
        parsed,
        amountR,
      };
    });
  }, [subscriptions]);

  const roundingNote = roundForDisplay
    ? `Display rounded to ${displayDecimals} decimals (math stays exact in decimals up to 6 places).`
    : "No display rounding (shown with up to 12 decimals when available).";

  function formatRationalMoney(r: Rational | null) {
    if (!r) return "—";
    const scaled = toScaledUnits(r);

    const roundedScaled = roundForDisplay
      ? roundScaledToDigits(scaled, displayDecimals)
      : scaled;

    const dec = scaledToDecimalString(roundedScaled, 6, {
      fixed: roundForDisplay ? displayDecimals > 0 : false,
      trimTrailingZeros: !roundForDisplay,
    });

    return formatMoneyFromDecimalString(dec, currency, {
      minimumFractionDigits: roundForDisplay ? displayDecimals : 0,
      maximumFractionDigits: roundForDisplay ? displayDecimals : 12,
    });
  }

  const totals = useMemo(() => {
    let totalMonthly: Rational | null = null;
    let totalAnnual: Rational | null = null;

    for (const row of parsedRows) {
      if (!row.ok || !row.amountR) continue;

      const m = convertRational(row.amountR, row.period, "monthly");
      const a = convertRational(row.amountR, row.period, "annual");

      totalMonthly = totalMonthly ? addR(totalMonthly, m) : m;
      totalAnnual = totalAnnual ? addR(totalAnnual, a) : a;
    }

    const fiveYears = totalAnnual ? mulR(totalAnnual, { n: 5n, d: 1n }) : null;

    return { totalMonthly, totalAnnual, fiveYears };
  }, [parsedRows]);

  const hasAnyValid = useMemo(() => {
    return parsedRows.some((r) => r.ok && r.amountR);
  }, [parsedRows]);

  const totalMonthlyDisplay = useMemo(() => {
    if (!hasAnyValid) return "—";
    return formatRationalMoney(totals.totalMonthly);
  }, [
    hasAnyValid,
    totals.totalMonthly,
    currency,
    roundForDisplay,
    displayDecimals,
  ]);

  const totalAnnualDisplay = useMemo(() => {
    if (!hasAnyValid) return "—";
    return formatRationalMoney(totals.totalAnnual);
  }, [
    hasAnyValid,
    totals.totalAnnual,
    currency,
    roundForDisplay,
    displayDecimals,
  ]);

  const fiveYearDisplay = useMemo(() => {
    if (!hasAnyValid) return "—";
    return formatRationalMoney(totals.fiveYears);
  }, [
    hasAnyValid,
    totals.fiveYears,
    currency,
    roundForDisplay,
    displayDecimals,
  ]);

  const breakdown = useMemo(() => {
    if (!hasAnyValid || !totals.totalAnnual) {
      return {
        hourly: null as Rational | null,
        daily: null as Rational | null,
        weekly: null as Rational | null,
        biweekly: null as Rational | null,
        every_4_weeks: null as Rational | null,
        monthly: null as Rational | null,
      };
    }

    return {
      hourly: convertRational(totals.totalAnnual, "annual", "hourly"),
      daily: convertRational(totals.totalAnnual, "annual", "daily"),
      weekly: convertRational(totals.totalAnnual, "annual", "weekly"),
      biweekly: convertRational(totals.totalAnnual, "annual", "biweekly"),
      every_4_weeks: convertRational(
        totals.totalAnnual,
        "annual",
        "every_4_weeks",
      ),
      monthly: convertRational(totals.totalAnnual, "annual", "monthly"),
    };
  }, [hasAnyValid, totals.totalAnnual]);

  const totalMonthlyVsAnnualPct = useMemo(() => {
    if (!hasAnyValid || !totals.totalAnnual || totals.totalAnnual.n === 0n)
      return "—";
    const annualFromMonthly = totals.totalMonthly
      ? mulR(totals.totalMonthly, { n: 12n, d: 1n })
      : null;
    if (!annualFromMonthly) return "—";
    const diff = subR(totals.totalAnnual, annualFromMonthly);
    const pct = divR(diff, totals.totalAnnual);
    return percentStringFromRatio(pct, 2);
  }, [hasAnyValid, totals.totalAnnual, totals.totalMonthly]);

  const decimalsHelpId = "display-decimals-help";

  const faqData = [
    {
      q: "What counts as a subscription on this page?",
      a: "Anything you pay on a recurring schedule (streaming, software, memberships, storage, etc.). Add the amount you pay and the billing period that matches how you are charged.",
    },
    {
      q: "How do you calculate monthly and annual totals?",
      a: "Each subscription is converted using a consistent time-length model: we convert your chosen billing period into a daily rate, then convert to an average month (365 ÷ 12 days) and to a year (365 days). This keeps assumptions explicit and consistent across periods.",
    },
    {
      q: "Why can the monthly total differ from annual ÷ 12?",
      a: "If you mix billing periods (weekly, 4-week, annual, etc.), the monthly-equivalent values are derived from day lengths. An annual subscription is spread across an average month length (365 ÷ 12 days), which can differ from simple division when combined with other periods.",
    },
    {
      q: "Does the calculator preserve decimals?",
      a: "Yes. We parse and compute using decimal-safe math (not floating point). Optional rounding is display-only and clearly labeled.",
    },
    {
      q: "Can I save the results?",
      a: "Yes. Use Print / Save PDF to save a copy from your browser.",
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqData.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SubscriptionCostCalculator.com",
    url: SITE_URL,
  };

  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Subscription Cost Calculator: Monthly, Annual, 5-Year Totals",
    description:
      "Add subscriptions, choose billing periods, and see total monthly, annual, and 5-year costs with decimal-safe input and optional display rounding.",
    url: SITE_URL,
  };

  useEffect(() => {
    if (!safeEnvIsDev()) return;

    const cases = [
      ".5",
      "12.",
      "1,234.56",
      "$1,234.56",
      "1250,50",
      "0.1",
      "12.345",
      "999999999.999999",
    ];

    for (const c of cases) {
      const p = parseMoneyToScaled(c);
      if (!p.ok || p.scaled === undefined) {
        // eslint-disable-next-line no-console
        console.warn("[DEV] Parse failed unexpectedly:", c, p.error);
      }
    }

    const a = parseMoneyToScaled("0.1");
    const b = parseMoneyToScaled("0.2");
    if (a.ok && b.ok && a.scaled !== undefined && b.scaled !== undefined) {
      const sum = a.scaled + b.scaled;
      const expected = parseMoneyToScaled("0.3");
      if (
        expected.ok &&
        expected.scaled !== undefined &&
        sum !== expected.scaled
      ) {
        // eslint-disable-next-line no-console
        console.error("[DEV] Decimal drift detected in scaled math.");
      }
    }
  }, []);

  return (
    <main className="bg-white text-slate-700 scroll-smooth antialiased">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              a[href]:after { content: ""; }
              #top-links, #bottom-nav, #export-controls { display: none !important; }
              #calculator { padding-bottom: 0 !important; }
              .shadow-sm { box-shadow: none !important; }
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          `,
        }}
      />

      <section id="calculator" className="mx-auto max-w-6xl px-6 mt-4 sm:mt-6 ">
        <div className="pt-4 rounded-2xl bg-white sm:shadow-sm sm:border border-slate-200 sm:px-8">
          <div className=" flex justify-center   flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h1 className="text-center sm:text-left text-2xl sm:text-4xl capitalize font-bold text-sky-800 tracking-tight">
              Subscription cost calculator
            </h1>

            <div
              id="export-controls"
              className=" hidden sm:flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window === "undefined") return;
                    window.print();
                  }}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>

          <p id={decimalsHelpId} className="sr-only">
            Controls how many decimals to show when rounding is enabled.
          </p>

          <div className="mt-3 rounded-2xl border border-slate-200 bg-[#f7fbff] p-5 sm:p-6 shadow-sm relative">
            <div className="absolute inset-x-0 top-0 h-0.5 bg-sky-200 rounded-t-2xl" />

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <div
                  className="h-2 w-2 rounded-full bg-sky-600"
                  aria-hidden="true"
                />
                <div className="text-sm font-semibold text-slate-800">
                  Your Subscriptions
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-sm font-semibold text-slate-700">
                  Currency:
                </div>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-label="Currency"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 sm:hidden space-y-3">
              {parsedRows.map((row) => {
                const priceGroupedDisplay = (() => {
                  if (focusedPriceId === row.id) return row.price;
                  if (!row.price.trim()) return row.price;
                  const p = parseMoneyToScaled(row.price);
                  if (!p.ok || p.scaled === undefined) return row.price;

                  const dec = scaledToDecimalString(p.scaled, 6, {
                    trimTrailingZeros: true,
                  });

                  return formatGroupedNumberFromDecimalString(dec, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 6,
                  });
                })();

                return (
                  <div
                    key={row.id}
                    className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Subscription
                        </div>
                        <div className="mt-2">
                          <input
                            value={row.name}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSubscriptions((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: v } : r,
                                ),
                              );
                            }}
                            placeholder=""
                            className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                            aria-label="Subscription name"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSubscriptions((prev) =>
                            prev.length <= 1
                              ? [
                                  {
                                    id: makeId(),
                                    name: "",
                                    price: "",
                                    period: "monthly",
                                  },
                                ]
                              : prev.filter((r) => r.id !== row.id),
                          );
                        }}
                        className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-base font-semibold leading-none text-slate-900 hover:bg-rose-50 hover:border-rose-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
                        aria-label="Remove subscription"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5">
                      <div>
                        <div className="px-1 text-[11px] font-semibold text-slate-700">
                          Price
                        </div>
                        <input
                          inputMode="decimal"
                          value={priceGroupedDisplay}
                          onFocus={() => setFocusedPriceId(row.id)}
                          onBlur={() => setFocusedPriceId(null)}
                          onChange={(e) => {
                            const v = e.target.value;
                            setSubscriptions((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, price: v } : r,
                              ),
                            );
                          }}
                          placeholder="e.g. 12.99"
                          className="cursor-pointer mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                          aria-invalid={row.hasAny && !row.ok}
                          aria-label="Subscription price"
                        />

                        {row.hasAny && !row.ok ? (
                          <p
                            className="mt-2 text-sm text-rose-700"
                            role="alert"
                            aria-live="polite"
                          >
                            {row.message}
                          </p>
                        ) : row.message ? (
                          <p
                            className="mt-2 text-sm text-slate-600"
                            aria-live="polite"
                          >
                            {row.message}
                          </p>
                        ) : (
                          <></>
                        )}
                      </div>

                      <div>
                        <div className="px-1 text-[11px] font-semibold text-slate-700">
                          Billing period
                        </div>
                        <select
                          value={row.period}
                          onChange={(e) => {
                            const v = e.target.value as BillingPeriod;
                            setSubscriptions((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, period: v } : r,
                              ),
                            );
                          }}
                          className="cursor-pointer mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                          aria-label="Billing period"
                        >
                          {PERIOD_ORDER.map((p) => (
                            <option key={p} value={p}>
                              {PERIOD_LABEL[p]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 hidden sm:block overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-y-2">
                <thead>
                  <tr className="text-left">
                    <th className="text-xs font-semibold text-slate-700 px-3">
                      Subscription Name
                    </th>
                    <th className="text-xs font-semibold text-slate-700 px-3">
                      Price
                    </th>
                    <th className="text-xs font-semibold text-slate-700 px-3">
                      Billing period
                    </th>
                    <th className="text-xs font-semibold text-slate-700 px-3">
                      &nbsp;
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {parsedRows.map((row) => {
                    const priceGroupedDisplay = (() => {
                      if (focusedPriceId === row.id) return row.price;
                      if (!row.price.trim()) return row.price;
                      const p = parseMoneyToScaled(row.price);
                      if (!p.ok || p.scaled === undefined) return row.price;

                      const dec = scaledToDecimalString(p.scaled, 6, {
                        trimTrailingZeros: true,
                      });

                      return formatGroupedNumberFromDecimalString(dec, {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 6,
                      });
                    })();

                    return (
                      <tr key={row.id}>
                        <td className="px-3 align-top">
                          <input
                            value={row.name}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSubscriptions((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, name: v } : r,
                                ),
                              );
                            }}
                            placeholder=""
                            className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                            aria-label="Subscription name"
                          />
                        </td>

                        <td className="px-3 align-top">
                          <input
                            inputMode="decimal"
                            value={priceGroupedDisplay}
                            onFocus={() => setFocusedPriceId(row.id)}
                            onBlur={() => setFocusedPriceId(null)}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSubscriptions((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, price: v } : r,
                                ),
                              );
                            }}
                            placeholder="e.g. 12.99"
                            className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                            aria-invalid={row.hasAny && !row.ok}
                            aria-label="Subscription price"
                          />

                          {row.hasAny && !row.ok ? (
                            <p
                              className="mt-2 text-sm text-rose-700"
                              role="alert"
                              aria-live="polite"
                            >
                              {row.message}
                            </p>
                          ) : row.message ? (
                            <p
                              className="mt-2 text-sm text-slate-600"
                              aria-live="polite"
                            >
                              {row.message}
                            </p>
                          ) : (
                            <></>
                          )}
                        </td>

                        <td className="px-3 align-top">
                          <select
                            value={row.period}
                            onChange={(e) => {
                              const v = e.target.value as BillingPeriod;
                              setSubscriptions((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, period: v } : r,
                                ),
                              );
                            }}
                            className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                            aria-label="Billing period"
                          >
                            {PERIOD_ORDER.map((p) => (
                              <option key={p} value={p}>
                                {PERIOD_LABEL[p]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 align-top">
                          <button
                            type="button"
                            onClick={() => {
                              setSubscriptions((prev) =>
                                prev.length <= 1
                                  ? [
                                      {
                                        id: makeId(),
                                        name: "",
                                        price: "",
                                        period: "monthly",
                                      },
                                    ]
                                  : prev.filter((r) => r.id !== row.id),
                              );
                            }}
                            className="cursor-pointer hover:bg-red-50 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                            aria-label="Remove subscription"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubscriptions((prev) => [
                    ...prev,
                    { id: makeId(), name: "", price: "", period: "monthly" },
                  ]);
                }}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
              >
                ＋ Add Subscription
              </button>

              <div
                id="export-controls"
                className="sm:hidden flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window === "undefined") return;
                      window.print();
                    }}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
                  >
                    Print / Save PDF
                  </button>
                </div>
              </div>
            </div>

            <div
              className="mt-6 rounded-2xl border border-slate-200 bg-[#f7fbff] p-5 sm:p-6 shadow-sm relative"
              role="region"
              aria-label="Annual cost"
              aria-live="polite"
            >
              <div className="absolute inset-x-0 top-0 h-0.5 bg-sky-200 rounded-t-2xl" />
              <div className="flex items-center gap-2">
                <div
                  className="h-2 w-2 rounded-full bg-sky-600"
                  aria-hidden="true"
                />
                <div className="text-sm font-semibold text-slate-800">
                  Total annual cost
                </div>
              </div>

              <div className=" flex flex-col">
                <div className="text-3xl sm:text-5xl font-extrabold text-emerald-700 tabular-nums leading-none min-h-[3.25rem] sm:min-h-[4rem]">
                  {hasAnyValid ? totalAnnualDisplay : "—"}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["Hourly", breakdown.hourly, "hourly"],
                    ["Daily", breakdown.daily, "daily"],
                    ["Weekly", breakdown.weekly, "weekly"],
                    ["Every 2 weeks", breakdown.biweekly, "biweekly"],
                    [
                      "Every 4 weeks (28 days)",
                      breakdown.every_4_weeks,
                      "every_4_weeks",
                    ],
                    ["Monthly", breakdown.monthly, "monthly"],
                  ] as const
                ).map(([label, val, key]) => (
                  <div
                    key={key}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                  >
                    <div className="text-xs font-medium text-slate-600">
                      {label}
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
                      {hasAnyValid ? formatRationalMoney(val) : "—"}
                    </div>
                  </div>
                ))}

                <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-slate-200 bg-emerald-50 px-4 py-3 shadow-sm">
                  <div className="text-xs font-medium text-slate-600">
                    Long-term view
                  </div>
                  <div className="mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="text-sm text-slate-800 leading-relaxed">
                      5-year total ={" "}
                      <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                        {hasAnyValid ? fiveYearDisplay : "—"}
                      </strong>
                    </div>
                    <div className="text-sm text-slate-800 leading-relaxed">
                      Monthly average ={" "}
                      <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                        {hasAnyValid ? totalMonthlyDisplay : "—"}
                      </strong>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {roundingNote}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 mt-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={roundForDisplay}
                    onChange={(e) => setRoundForDisplay(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  />
                  Round results for display
                </label>

                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 select-none">
                  <span className="sr-only">Display decimals</span>
                  <select
                    value={displayDecimals}
                    onChange={(e) =>
                      setDisplayDecimals(safeDisplayDecimals(e.target.value, 2))
                    }
                    className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                    aria-describedby={decimalsHelpId}
                    aria-label="Display decimals"
                  >
                    <option value={0}>0 decimals</option>
                    <option value={2}>2 decimals</option>
                    <option value={4}>4 decimals</option>
                    <option value={6}>6 decimals</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          <div className="my-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-2 text-sm text-slate-700">
            <div className="font-semibold">Assumptions used on this page</div>
            <ul className="mt-1 list-disc pl-5 space-y-1 text-xs text-slate-600">
              <li>1 year = 365 days</li>
              <li>Biweekly = 14 days</li>
              <li>4-week billing = 28 days</li>
              <li>Month = 365 ÷ 12 days (average)</li>
              <li>
                Totals assume your entered amounts already include taxes and
                fees that apply to your subscription charges.
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section
        id="how-it-works"
        className="relative overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-sky-100/60 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-slate-100/70 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/60 to-transparent" />
        </div>

        <div className="relative p-6 sm:p-10">
          <div className="mx-auto max-w-4xl">
            <div className="flex flex-col gap-4 sm:gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-center sm:text-left text-3xl sm:text-4xl font-extrabold text-sky-800 tracking-tight leading-tight">
                    How the subscription cost calculator works
                  </h2>
                  <p className="text-center sm:text-left mt-2 text-slate-600 leading-7 max-w-2xl">
                    This tool converts recurring subscription prices into
                    consistent equivalents so you can compare costs across
                    billing cycles and see long-term impact without switching
                    calculators. You enter prices as written, select how each
                    subscription bills, and get normalized totals plus a full
                    breakdown.
                  </p>
                </div>

                <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
                  <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 px-3 py-1 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    Day-based model
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-50 text-slate-700 ring-1 ring-slate-200 px-3 py-1 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-full bg-slate-500" />
                    Decimals preserved
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    INPUT
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Subscription price + billing period
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    MODEL
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Period → per-day normalization
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    OUTPUT
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Comparable totals
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    DETAILS
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Long-term cost breakdown
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-10 space-y-6 text-base text-slate-700 leading-7">
              {/* SectionCard: What it does */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 7h16M4 12h12M4 17h14"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        What this subscription cost tool gives you
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      This calculator answers one practical question: what do
                      your subscriptions actually cost when you compare them on
                      equal terms. Subscription pricing is fragmented by billing
                      cycle. Monthly plans, annual plans, weekly charges, and
                      28-day cycles cannot be compared by looking at the sticker
                      price alone. The tool normalizes each subscription through
                      a consistent model so those differences disappear.
                    </p>

                    <p>
                      You add each subscription exactly as billed. The
                      calculator converts each amount to a per-day value
                      internally and then expresses that value across common
                      periods so totals can be summed without distortion. The
                      result is not a marketing number. It is a comparable cost
                      view designed for budgeting and pruning.
                    </p>

                    <ul className="list-disc pl-5 space-y-2">
                      <li>
                        All subscriptions are normalized through the same time
                        model before totals are calculated.
                      </li>
                      <li>
                        Small recurring charges remain visible when expressed as
                        monthly, annual, and multi-year cost.
                      </li>
                      <li>
                        Display rounding is optional and never alters the
                        underlying math.
                      </li>
                      <li>
                        The breakdown is designed to be printable and saved as a
                        PDF for reference.
                      </li>
                    </ul>

                    <p>
                      The goal is not to optimize spending automatically. It is
                      to make the cost of convenience explicit so decisions
                      about what to keep or cancel are based on real totals
                      instead of isolated prices.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Inputs */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 6h16M9 6v12m6-12v12"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Inputs and accepted formats
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      Enter subscription prices exactly as they appear on your
                      statement or plan page. The input accepts decimals,
                      commas, and currency symbols. The value is parsed into a
                      number before calculations are performed so formatting
                      does not affect the result.
                    </p>

                    <div className="mt-4 rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Examples of valid input
                      </div>
                      <ul className="mt-2 list-disc pl-5 space-y-2">
                        <li>12.99</li>
                        <li>1,250.50</li>
                        <li>$1,250.50</li>
                        <li>.5 (interpreted as 0.5)</li>
                      </ul>
                    </div>

                    <p>
                      After entering the price, select the billing period that
                      matches how the subscription is charged. Monthly means
                      once per month. Annual means once per year. If a plan
                      bills every four weeks or every 28 days, select that
                      option. The model depends on selecting the correct period
                      so the normalization step reflects how often you are
                      actually charged.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Assumptions */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 12h14M12 5v14"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Assumptions used in conversions
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      All conversions pass through a per-day rate so different
                      billing cycles can be compared using the same base unit.
                      Period lengths are fixed for consistency across the site.
                    </p>

                    <div className="mt-4 rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Period lengths
                      </div>
                      <ul className="mt-2 list-disc pl-5 space-y-2">
                        <li>
                          <span className="font-semibold text-slate-900">
                            Week:
                          </span>{" "}
                          7 days
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Every 4 weeks:
                          </span>{" "}
                          28 days
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Year:
                          </span>{" "}
                          365 days
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Average month:
                          </span>{" "}
                          365 ÷ 12 ≈ 30.42 days
                        </li>
                      </ul>
                    </div>

                    <p>
                      These assumptions exist to make values comparable. They
                      are not calendar promises. If a service bills on the 31st
                      or skips a month in shorter months, the model still
                      expresses coverage using the fixed period length so
                      comparisons remain stable.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Output + rounding */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M7 7h10v10H7z"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Output and how rounding is handled
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      The calculator shows totals across standard time frames
                      and a breakdown that lets you see how each subscription
                      contributes to the whole. The breakdown is intended for
                      comparison across services that bill on different cycles.
                    </p>

                    <p>
                      Rounding is display-only. The internal calculation
                      preserves decimals end-to-end. When you enable rounding,
                      only the final rendered numbers are formatted for
                      readability. This prevents small subscriptions from being
                      misrepresented when aggregated across long time spans.
                    </p>

                    <div className="mt-4 rounded-2xl bg-sky-50 ring-1 ring-sky-200/70 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Practical note on long-term totals
                      </div>
                      <p className="mt-2">
                        Multi-year totals are projections based on your current
                        set of subscriptions and current prices. They assume
                        nothing changes over that period. The value of the view
                        is in making the scale of recurring costs visible, not
                        in predicting price changes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dark callout block */}
              <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-6 sm:p-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                >
                  <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-sky-500 blur-3xl opacity-20" />
                  <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-slate-500 blur-3xl opacity-30" />
                </div>

                <div className="relative">
                  <div className="text-sm font-semibold text-sky-300">
                    Utility note
                  </div>
                  <h3 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight text-sky-800">
                    These are cost equivalents, not billing schedules
                  </h3>
                  <p className="mt-3 text-slate-200 leading-7">
                    This tool converts subscription prices into comparable cost
                    equivalents using fixed period lengths. It does not generate
                    billing dates, renewal reminders, or price change alerts.
                    Use it to understand what recurring services cost in
                    aggregate, then manage the subscriptions themselves in your
                    account dashboards.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="max-w-5xl mx-auto py-16 px-6">
        <h2 className="text-3xl font-bold text-center mb-10 text-sky-800 tracking-tight">
          Frequently Asked Questions
        </h2>

        <div className="divide-y divide-slate-200">
          {faqData.map((f, i) => (
            <details key={i} className="group py-4">
              <summary className="cursor-pointer list-none font-semibold text-lg text-sky-800 flex items-center justify-between hover:text-sky-900">
                <span>{f.q}</span>
                <span className="ml-4 text-slate-400 transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>

              <div className="mt-2 text-slate-700 leading-relaxed max-w-prose">
                {f.a}
              </div>
            </details>
          ))}
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }}
      />
    </main>
  );
}
