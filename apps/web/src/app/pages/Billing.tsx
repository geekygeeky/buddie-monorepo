import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/Icon";
import { toast } from "../../components/Toast";
import { api } from "../../lib/api";
import { Card, Chip, PageHeader } from "../ui";

type Cycle = "monthly" | "yearly";
type Currency = "USD" | "NGN";

/** Temporary fixed exchange rate for credit purchases until payments are wired. */
const NGN_PER_USD = 1400;

function formatNgn(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `₦${amount.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function formatUsd(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/** Convert a USD amount (used for credit packs only). */
function convertCreditsPrice(usd: number, currency: Currency): string {
  return currency === "NGN" ? formatNgn(usd * NGN_PER_USD) : formatUsd(usd);
}

const plans = [
  {
    id: "free",
    name: "Free",
    price: {
      USD: { monthly: "$0", yearly: "$0" },
      NGN: { monthly: "₦0", yearly: "₦0" },
    },
    allowance: "5 credits daily allowance",
    blurb: "Everything you need to get organised, with a small daily AI allowance.",
    features: [
      "My Day, Tasks, Notes & People",
      "Inbox capture + AI breakdown",
      "5 AI credits of daily allowance",
      "Reminders and offline support",
    ],
    cta: "Current plan",
    current: true,
  },
  {
    id: "pro",
    name: "Buddie Pro",
    price: {
      USD: { monthly: "$4.99", yearly: "$49.99" },
      NGN: { monthly: "₦5,000", yearly: "₦50,000" },
    },
    allowance: "25 credits daily allowance",
    blurb: "For people who run their week on Buddie.",
    features: [
      "Everything in Free",
      "25 AI credits a day, 5× Free",
      "Priority AI processing",
      "Calendar & integrations",
    ],
    cta: "Upgrade to Pro",
    featured: true,
  },
  {
    id: "momentum",
    name: "Momentum",
    price: {
      USD: { monthly: "$9.99", yearly: "$99.99" },
      NGN: { monthly: "₦10,000", yearly: "₦100,000" },
    },
    allowance: "50 credits daily allowance",
    blurb: "For power users who want the whole system.",
    features: [
      "Everything in Pro",
      "50 AI credits a day, 2× Pro and 10× Free",
      "Early access to new modules",
      "Priority support",
    ],
    cta: "Upgrade to Momentum",
  },
] as const;

const packs = [
  { id: "small", credits: 50, priceUsd: 2.5 },
  { id: "medium", credits: 150, priceUsd: 6, popular: true },
  { id: "large", credits: 500, priceUsd: 15 },
] as const;

function detectCurrency(): Currency {
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Africa/Lagos")
      return "NGN";
    const languages = [...(navigator.languages ?? []), navigator.language]
      .filter(Boolean)
      .map((language) => language.toLowerCase());
    if (
      languages.some((language) =>
        ["en-ng", "ha", "ig", "yo"].includes(language),
      )
    )
      return "NGN";
  } catch {
    // fall through
  }
  return "USD";
}

export default function Billing() {
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [currency, setCurrency] = useState<Currency>(detectCurrency);

  useEffect(() => {
    let cancelled = false;
    api<{ country: string | null }>("/api/geo")
      .then(({ country }) => {
        if (!cancelled && country)
          setCurrency(country === "NG" ? "NGN" : "USD");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function comingSoon(label: string) {
    toast({
      title: `${label} is coming soon`,
      description:
        "Checkout and credit funding will be wired up in a later release.",
      variant: "success",
    });
  }

  return (
    <div>
      <PageHeader
        title="Plan & credits"
        subtitle="Upgrade your plan or top up AI credits. Checkout is coming soon."
        action={
          <Link
            to="/app/credits"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-[12.5px] font-medium text-ink active:scale-95"
          >
            <Icon name="chart" className="size-3.5" /> Usage
          </Link>
        }
      />

      <div className="mb-0 sm:mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <p className="text-[13px] font-semibold">Subscription</p>
          <div className="hidden sm:inline-flex items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
            {(["monthly", "yearly"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCycle(value)}
                className={`rounded-full px-3 py-1.5 capitalize transition-colors ${
                  cycle === value
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-fit">
          <div className="inline-flex sm:hidden items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
            {(["monthly", "yearly"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCycle(value)}
                className={`rounded-full px-3 py-1.5 capitalize transition-colors ${
                  cycle === value
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
            {(["USD", "NGN"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCurrency(value)}
                className={`rounded-full px-3 py-1.5 transition-colors ${
                  currency === value
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {value === "USD" ? "$ USD" : "₦ NGN"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const featured = "featured" in plan && plan.featured;
          const price = plan.price[currency][cycle];
          return (
            <div
              key={plan.id}
              className={`flex min-w-0 flex-col rounded-2xl border p-5 ${
                featured
                  ? "surface-dark border-transparent bg-ink text-paper"
                  : "border-line bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold">{plan.name}</p>
                {"current" in plan && plan.current && (
                  <Chip tone="green">Current</Chip>
                )}
                {featured && (
                  <span className="rounded-full bg-ember px-2.5 py-0.5 text-[10.5px] font-semibold text-paper">
                    Popular
                  </span>
                )}
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight">
                {price}
                <span className="text-[12px] font-normal opacity-60">
                  {" "}
                  / {cycle === "monthly" ? "mo" : "yr"}
                </span>
              </p>
              <p className="mt-1 text-[11.5px] opacity-70">{plan.allowance}</p>
              <p className="mt-3 text-[12px] leading-relaxed opacity-80">
                {plan.blurb}
              </p>
              <ul className="mt-4 space-y-2">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-[12px]"
                  >
                    <Icon
                      name="check"
                      className="mt-0.5 size-3.5 shrink-0 text-ember"
                    />
                    <span className="opacity-85">{feature}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={"current" in plan && plan.current}
                onClick={() => comingSoon(plan.name)}
                className={`mt-5 w-full rounded-full px-4 py-2.5 text-[12.5px] font-semibold transition-opacity active:scale-95 disabled:opacity-50 ${
                  featured
                    ? "bg-ember text-paper"
                    : "border border-line bg-white text-ink hover:bg-cream"
                }`}
              >
                {plan.cta}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold">Buy AI credits</p>
          <p className="text-[11.5px] text-muted">
            One-off top-ups. Used after your daily allowance runs out. Credits
            never expire.
          </p>
        </div>
        <Chip tone="ember">Coming soon</Chip>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {packs.map((pack) => (
          <Card
            key={pack.id}
            className={`flex min-w-0 flex-col p-5 ${"popular" in pack && pack.popular ? "border-ember/40" : ""}`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[13.5px] font-semibold">
                {pack.credits} credits
              </p>
              {"popular" in pack && pack.popular && (
                <Chip tone="ember">Best value</Chip>
              )}
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight">
              {convertCreditsPrice(pack.priceUsd, currency)}
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              {convertCreditsPrice(pack.priceUsd / pack.credits, currency)} /
              credit
            </p>
            <button
              type="button"
              onClick={() => comingSoon(`${pack.credits}-credit pack`)}
              className="mt-4 w-full rounded-full border border-line bg-white px-4 py-2.5 text-[12.5px] font-semibold text-ink hover:bg-cream active:scale-95"
            >
              Buy credits
            </button>
          </Card>
        ))}
      </div>

      <p className="mt-6 text-center text-[11.5px] text-muted">
        Payments aren&apos;t connected yet. This screen shows how plans and
        credit packs will work.
        {currency === "NGN" &&
          " Credit pack prices use a temporary ₦1,400 / $1 rate."}
      </p>
    </div>
  );
}
