import React from 'react';
import Checklist from '../components/Checklist.jsx';
import DriversChart from '../components/DriversChart.jsx';
import RiskBadge from '../components/RiskBadge.jsx';
import SharesChart from '../components/SharesChart.jsx';
import TrendCharts from '../components/TrendCharts.jsx';
import UnusualReadings from '../components/UnusualReadings.jsx';
import { ArrowLeft, Activity, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function SiteAnalytics({ detail, busy, onBack, meta, backLabel = 'Back to watchlist' }) {
  if (busy && !detail) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-gray-500 space-y-3">
        <div className="w-8 h-8 border-4 border-[#5E7C0A] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium font-body">Loading site…</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm text-center space-y-4 max-w-lg mx-auto my-12">
        <p className="text-sm font-semibold text-gray-600">No site selected.</p>
        <button 
          onClick={onBack}
          className="px-5 py-2.5 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl text-xs transition-colors"
        >
          {backLabel}
        </button>
      </div>
    );
  }

  const levelAction = (meta?.levels || []).find((item) => item.level === detail.risk_level)?.action || detail.action;

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto pb-12 w-full max-w-full overflow-x-hidden box-border">
      
      {/* Back Button */}
      <button 
        onClick={onBack}
        className="inline-flex items-center space-x-2 text-xs font-bold text-gray-600 hover:text-[#5E7C0A] bg-white px-4 py-2.5 rounded-2xl border border-gray-200/60 shadow-sm transition-all"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{backLabel}</span>
      </button>

      {/* Site Risk Heading Banner */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="flex items-center space-x-4 min-w-0">
          <RiskBadge level={detail.risk_level} meta={meta} />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-heading font-black text-[#111111] tracking-tight truncate">
              {detail.site}
            </h1>
            <p className="text-xs text-gray-500 font-body truncate">
              {detail.topo} · Data as of {detail.as_of}
            </p>
          </div>
        </div>
        <span className="self-start sm:self-center inline-flex items-center space-x-1.5 bg-[#E5CF00]/20 text-[#111111] px-3.5 py-1.5 rounded-full text-xs font-bold flex-shrink-0">
          <Activity className="w-3.5 h-3.5 text-[#5E7C0A]" />
          <span>{detail.obs_days} days of data</span>
        </span>
      </div>

      {/* Risk Prioritisation Score Card */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6 items-center min-w-0">
        <div className="space-y-1 min-w-0">
          <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Risk score</p>
          <div className="flex items-baseline space-x-2">
            <strong className="text-3xl sm:text-4xl font-heading font-black text-[#111111]">
              {Number(detail.risk_score_pct).toFixed(1)}%
            </strong>
          </div>
        </div>
        <div className="space-y-1 md:border-l md:border-gray-100 md:pl-6 min-w-0">
          <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Compared with past days</p>
          <p className="text-lg font-heading font-bold text-[#5E7C0A]">
            Higher than {detail.percentile}% of past scores
          </p>
        </div>
        <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs text-gray-600 font-body min-w-0">
          Use this score to decide which sites to visit first. It does not guarantee an outage.
        </div>
      </div>

      {/* Notes & Missing Inputs Box */}
      {(detail.notes?.length > 0 || detail.missing_inputs?.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 text-amber-900 shadow-sm space-y-3 min-w-0">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <h3 className="text-sm font-heading font-bold">Notes</h3>
          </div>
          {detail.notes?.length > 0 && (
            <ul className="list-disc list-inside text-xs space-y-1 text-amber-800">
              {detail.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}
          {detail.missing_inputs?.length > 0 && (
            <p className="text-xs font-semibold text-amber-900 pt-1">
              Missing data: {detail.missing_inputs.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Assessment Caption */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-2 min-w-0">
        <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Summary</p>
        <p className="text-sm sm:text-base text-gray-700 font-body leading-relaxed">{detail.caption}</p>
      </div>

      {/* Interactive Charts Section (Drivers & Shares) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 min-w-0">
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0 overflow-hidden">
          <div className="mb-4">
            <h3 className="text-lg font-heading font-bold text-[#111111]">What's driving the risk</h3>
          </div>
          <div className="min-w-0">
            <DriversChart drivers={detail.drivers} />
          </div>
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0 overflow-hidden">
          <div className="mb-4">
            <h3 className="text-lg font-heading font-bold text-[#111111]">Risk by area</h3>
          </div>
          <div className="min-w-0">
            <SharesChart shares={detail.shares} />
          </div>
        </div>
      </div>

      {/* Unusual Readings Component */}
      {detail.unusual_readings?.length > 0 && (
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0 overflow-hidden">
        <div className="mb-4">
          <h3 className="text-lg font-heading font-bold text-[#111111]">Unusual readings</h3>
          <p className="text-xs text-gray-500">Readings outside this site's normal range</p>
        </div>
        <UnusualReadings readings={detail.unusual_readings} />
      </div>
      )}

      {/* Historical Trend Charts */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0 overflow-hidden">
        <div className="mb-4">
          <h3 className="text-lg font-heading font-bold text-[#111111]">Recent trends</h3>
          <p className="text-xs text-gray-500">Hover over a point to see its value</p>
        </div>
        <TrendCharts history={detail.history} />
      </div>

      {/* Operational Checklist */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-w-0 overflow-hidden">
        <div className="mb-4">
          <h3 className="text-lg font-heading font-bold text-[#111111]">Field checklist</h3>
        </div>
        <Checklist items={meta?.checklists?.[detail.main_area] || detail.checklist} />
      </div>

      {/* Recommended Action Panel */}
      <section className="bg-[#111111] text-white p-6 sm:p-8 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6 min-w-0">
        <div className="space-y-1 min-w-0">
          <span className="text-xs uppercase tracking-wider font-semibold bg-[#E5CF00] text-black px-2.5 py-1 rounded-full">
            Next step · {detail.risk_level} risk
          </span>
          <h2 className="text-xl sm:text-2xl font-heading font-bold text-white pt-2">
            {levelAction}
          </h2>
        </div>
      </section>

      {/* Validation Context Banner */}
      {detail.validation_hit && (
        <section className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-start space-x-3 text-xs text-gray-600 min-w-0">
          <ShieldAlert className="w-5 h-5 text-[#5E7C0A] flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="uppercase tracking-wider font-semibold text-gray-400">How reliable is this?</p>
            <p className="font-body text-gray-700 leading-relaxed">
              In past testing, <strong className="text-[#111111]">{detail.validation_hit.level}</strong> risk days were followed by an outage <strong className="text-[#5E7C0A]">{(detail.validation_hit.outage_rate * 100).toFixed(1)}%</strong> of the time, compared with <strong className="text-gray-800">{(detail.validation_hit.base_rate_all * 100).toFixed(1)}%</strong> across all days.
            </p>
          </div>
        </section>
      )}

    </div>
  );
}