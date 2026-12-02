import { Info } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold text-slate-700">
            WasteLense0.1 — Intelligent Waste-to-Value Analytics &amp; Circular Resource Recovery DSS
          </p>
          <p className="mt-0.5">
            BCA Final-Year Mini Project • Presidency University, Bengaluru
          </p>
        </div>
        <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-slate-600 ring-1 ring-slate-200/80 sm:max-w-md">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>
            All INR (&#8377;) figures are illustrative <strong>reference values</strong> derived from configurable
            material benchmarks for decision support, not guaranteed market prices.
          </span>
        </div>
      </div>
    </footer>
  );
}
