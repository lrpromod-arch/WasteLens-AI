import { Info } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold text-slate-800">
            WasteLens 0.1{' '}
            <span className="font-normal text-slate-500">
              — Intelligent Waste-to-Value Analytics &amp; Circular Resource Recovery DSS
            </span>
          </p>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-slate-600 sm:max-w-lg">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>
            INR (&#8377;) estimates are illustrative <strong>reference values</strong> derived from
            configurable material benchmarks for decision support, not guaranteed market prices.
          </span>
        </div>
      </div>
    </footer>
  );
}
