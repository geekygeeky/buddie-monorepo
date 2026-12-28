import { useEffect, useState } from "react";
import Icon from "./Icon";
import { api } from "../lib/api";

type Currency = "USD" | "NGN";
type Billing = "monthly" | "annual";

type Plan = {
  name: string;
  price: Record<Currency, string>;
  period: string;
  blurb: string;
  features: string[];
  cta: string;
  featured: boolean;
  billing: Billing | "forever";
};

const plans: Plan[] = [
  {
    name: "Free",
    price: { USD: "$0", NGN: "₦0" },
    period: "",
    blurb: "Get organised today.",
    features: [
      "Basic task management",
      "Basic notes",
      "Daily dashboard",
      "5 daily AI credits",
      // "Limited AI Inbox credits",
      "Basic reminders",
    ],
    cta: "Start free",
    featured: false,
    billing: "forever",
  },
  {
    name: "Buddie Pro",
    price: { USD: "$4.99", NGN: "₦5,000" },
    period: "/ month",
    blurb: "The full everyday system.",
    features: [
      "Advanced AI Inbox",
      "AI task management",
      "Unlimited notes",
      "Calendar integration",
      "Follow-up management",
      "Document summaries",
      "Weekly reports",
      "Advanced reminders",
    ],
    cta: "Get Pro",
    featured: true,
    billing: "monthly",
  },
  {
    name: "Momentum",
    price: { USD: "$9.99", NGN: "₦10,000" },
    period: "/ month",
    blurb: "For people running on full speed.",
    features: [
      "Everything in Pro",
      "Higher AI credit limits",
      "Priority AI processing",
      "Early access to new features",
      "Priority support",
    ],
    cta: "Get Momentum",
    featured: false,
    billing: "monthly",
  },
  {
    name: "Buddie Pro",
    price: { USD: "$49.99", NGN: "₦50,000" },
    period: "/ year",
    blurb: "Pro, paid once a year.",
    features: [
      "Everything in Pro",
      "2 months free (~17% off)",
      "Priority support",
      "One simple yearly payment",
    ],
    cta: "Go annual",
    featured: true,
    billing: "annual",
  },
  {
    name: "Momentum",
    price: { USD: "$99.99", NGN: "₦100,000" },
    period: "/ year",
    blurb: "Momentum, locked in for the year.",
    features: [
      "Everything in Momentum",
      "2 months free (~17% off)",
      "Priority support",
      "One simple yearly payment",
    ],
    cta: "Go annual",
    featured: false,
    billing: "annual",
  },
];

/** Default to NGN for Nigerian users, based on locale/timezone until geo says otherwise. */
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

export default function Pricing() {
  const [currency, setCurrency] = useState<Currency>(detectCurrency);
  const [billing, setBilling] = useState<Billing>("monthly");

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

  const visiblePlans = plans.filter(
    (plan) => plan.billing === "forever" || plan.billing === billing,
  );

  return (
    <section
      id="pricing"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 md:px-8 md:py-28"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ember">
          Pricing
        </p>
        <h2 className="mt-4 text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
          Start free. Upgrade when it earns it.
        </h2>
        <p className="mt-4 text-muted">
          Sensible AI limits, even on Pro. No surprise usage charges.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
            {(["monthly", "annual"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setBilling(option)}
                className={`rounded-full px-3.5 py-1.5 transition-colors ${
                  billing === option
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {option === "monthly" ? "Monthly" : "Yearly"}
                {option === "annual" && (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${billing === "annual" ? "bg-ember text-paper" : "bg-ember-soft text-ember-deep"}`}
                  >
                    Save ~17%
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
            {(["USD", "NGN"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setCurrency(option)}
                className={`rounded-full px-3 py-1.5 transition-colors ${
                  currency === option
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {option === "USD" ? "$ USD" : "₦ NGN"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className={`mt-10 grid gap-5 ${visiblePlans.length === 2 ? "md:grid-cols-2 max-w-3xl mx-auto" : "md:grid-cols-3"}`}
      >
        {visiblePlans.map((plan) => (
          <div
            key={`${plan.name}-${plan.billing}`}
            className={`relative flex flex-col rounded-[22px] border p-7 ${
              plan.featured
                ? "surface-dark border-transparent bg-ink text-paper shadow-[0_28px_60px_-28px_rgb(25_23_18/0.55)]"
                : "border-line bg-white"
            }`}
          >
            {plan.featured && (
              <span className="absolute -top-3 left-7 rounded-full bg-ember px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-paper">
                Most popular
              </span>
            )}

            <h3
              className={`text-[15px] font-semibold ${plan.featured ? "text-paper" : "text-ink"}`}
            >
              {plan.name}
            </h3>
            <p
              className={`mt-1 text-[13px] ${plan.featured ? "text-paper/55" : "text-muted"}`}
            >
              {plan.blurb}
            </p>

            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold tracking-tight">
                {plan.price[currency]}
              </span>
              <span
                className={`text-[13px] ${plan.featured ? "text-paper/50" : "text-muted"}`}
              >
                {plan.period}
              </span>
            </div>

            <ul className="mt-6 flex-1 space-y-2.5">
              {plan.features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2.5 text-[13.5px]"
                >
                  <span
                    className={`mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full ${
                      plan.featured
                        ? "bg-ember text-paper"
                        : "bg-ember-soft text-ember-deep"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m5 12 4.5 4.5L19 7" />
                    </svg>
                  </span>
                  <span
                    className={plan.featured ? "text-paper/85" : "text-ink/80"}
                  >
                    {feature}
                  </span>
                </li>
              ))}
            </ul>

            <a
              href="/login"
              className={`mt-7 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${
                plan.featured
                  ? "bg-ember text-paper hover:bg-ember-deep"
                  : "border border-line bg-paper text-ink hover:border-ink/20 hover:bg-cream"
              }`}
            >
              {plan.cta}
              <Icon name="arrow" className="size-4" />
            </a>
          </div>
        ))}
      </div>

      <p className="mt-6 text-center text-[12.5px] text-muted">
        {currency === "NGN"
          ? "Prices in Nigerian naira."
          : "Prices in US dollars."}{" "}
        Cancel anytime · AI credits are prepaid.
      </p>
    </section>
  );
}
