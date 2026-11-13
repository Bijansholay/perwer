import React from 'react';
import { Cpu, Calendar, ShieldCheck, AlertTriangle, Layers, BarChart3, CheckCircle2, FileText, Info } from 'lucide-react';

export default function ModelCard({ card, meta }) {
  if (!card) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-gray-500 space-y-3">
        <div className="w-8 h-8 border-4 border-[#5E7C0A] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium font-body">Loading model card details...</p>
      </div>
    );
  }

  const metrics = card.metrics || {};
  const leaderboard = Array.isArray(card.leaderboard) ? card.leaderboard : [];
  const levels = Object.entries(card.level_hits || {});
  const readinessSource = card.readiness || card.input_readiness || [];
  const readiness = Array.isArray(readinessSource) 
    ? readinessSource 
    : Object.entries(readinessSource).map(([column, status]) => ({ column, status }));
  const warnings = Array.isArray(card.warnings) ? card.warnings : [];
  const importanceList = card.importance || [];
  const limits = meta?.limits || [];

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto pb-12">
      
      {/* Page Title & Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#E5CF00]/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
        <div className="space-y-1 z-10">
          <div className="flex items-center space-x-2">
            <span className="text-xs uppercase tracking-wider font-semibold bg-[#5E7C0A]/10 text-[#5E7C0A] px-2.5 py-1 rounded-full">
              Model Transparency & Auditing
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black text-[#111111] tracking-tight">
            AI Model Card
          </h1>
          <p className="text-sm text-gray-500 font-body">
            Technical specifications, training performance, and validation summaries loaded directly from the serving artifact.
          </p>
        </div>

        <div className="flex items-center space-x-3 z-10 bg-gray-50 px-4 py-3 rounded-2xl border border-gray-200/60 flex-shrink-0">
          <Calendar className="w-5 h-5 text-[#5E7C0A]" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">Trained Date</p>
            <p className="text-sm font-heading font-bold text-[#111111]">{card.trained_at || 'Date unavailable'}</p>
          </div>
        </div>
      </div>

      {/* Warnings Banner if present */}
      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start space-x-3 text-amber-900 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-heading font-bold">Operational Model Warnings</h3>
            <ul className="list-disc list-inside text-xs space-y-1 text-amber-800">
              {warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          </div>
        </div>
      )}

      {/* Selected Model Overview Card */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 gap-2">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#111111] text-[#E5CF00] flex items-center justify-center shadow-md">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Active Algorithm</p>
              <h2 className="text-xl font-heading font-bold text-[#111111]">{card.selected_model || 'Unavailable'}</h2>
            </div>
          </div>
          <span className="inline-flex items-center space-x-1.5 bg-[#E5CF00]/20 text-[#111111] px-3 py-1 rounded-full text-xs font-semibold">
            <span>Training Window: {formatWindow(card)}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-gray-600 pt-2">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Why This Model Was Chosen</p>
            <p className="font-body text-gray-700 bg-gray-50 p-4 rounded-2xl border border-gray-100">
              {card.selection_reason || 'No model selection reason was provided.'}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Outage Target Definition</p>
            <p className="font-body text-gray-700 bg-gray-50 p-4 rounded-2xl border border-gray-100">
              {card.outage_definition || 'Outage definition unavailable.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-gray-500 font-medium">
          <span className="bg-gray-100 px-3 py-1.5 rounded-lg">📊 {card.sites ?? card.n_sites ?? '—'} Monitored Sites</span>
          <span className="bg-gray-100 px-3 py-1.5 rounded-lg">📅 {card.site_days ?? card.n_site_days ?? '—'} Total Site-Days Analyzed</span>
          {card.data_file && <span className="bg-gray-100 px-3 py-1.5 rounded-lg truncate max-w-md">📁 Source File: {card.data_file}</span>}
        </div>
      </div>

      {/* Metrics Grid*/}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard 
          label="PR-AUC Score" 
          value={format(metrics.pr_auc_model)} 
          icon={BarChart3} 
          description="Precision-Recall accuracy measuring reliability for rare outage events." 
        />
        <MetricCard 
          label="ROC-AUC Score" 
          value={format(metrics.roc_auc_model)} 
          icon={ShieldCheck} 
          iconColor="text-blue-600" 
          description="Overall classification separation strength across prediction thresholds." 
        />
        <MetricCard 
          label="Base Outage Rate" 
          value={formatPercent(card.base_rate_all)} 
          icon={Layers} 
          iconColor="text-amber-600" 
          description="Historical baseline frequency of recorded downtime across the dataset." 
        />
        <MetricCard 
          label="Validation Status" 
          value={card.validated ? 'Verified' : 'Unverified'} 
          icon={CheckCircle2} 
          iconColor="text-[#5E7C0A]" 
          highlight={card.validated} 
          description="Confirms whether out-of-sample backtesting passed acceptance thresholds." 
        />
      </div>

      {/* Two Column Layout: Leaderboard & Level Hits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Leaderboard Table */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-heading font-bold text-[#111111]">Algorithm Bake-off Leaderboard</h3>
            <p className="text-xs text-gray-500">Performance comparison against alternative ML models</p>
          </div>
          {leaderboard.length ? (
            <div className="overflow-x-auto rounded-2xl border border-gray-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                    {Object.keys(leaderboard[0]).map((col) => (
                      <th key={col} className="p-3">{col.replaceAll('_', ' ')}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-body">
                  {leaderboard.map((row, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                      {Object.keys(leaderboard[0]).map((col) => (
                        <td key={col} className="p-3 text-gray-700 font-medium">{formatCell(row[col])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-gray-400 italic py-4">Leaderboard data is not provided by this model card.</p>
          )}
        </div>

        {/* Level Hits Validation Table */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-heading font-bold text-[#111111]">Risk Tier Hit Rates</h3>
            <p className="text-xs text-gray-500">Historical accuracy: how often risk tiers led to actual outages</p>
          </div>
          {levels.length ? (
            <div className="overflow-x-auto rounded-2xl border border-gray-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100">
                    <th className="p-3">Risk Level</th>
                    <th className="p-3">Days Flagged</th>
                    <th className="p-3">Followed by Outage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-body">
                  {levels.map(([level, item]) => (
                    <tr key={level} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-3 font-bold text-[#111111]">{level}</td>
                      <td className="p-3 text-gray-600">{item.days ?? '—'}</td>
                      <td className="p-3 font-semibold text-[#5E7C0A]">
                        {item.outage_rate == null ? '—' : `${(item.outage_rate * 100).toFixed(1)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-gray-400 italic py-4">Risk level validation data is not provided.</p>
          )}
        </div>

      </div>

      {/* Feature Importance Bar List */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-heading font-bold text-[#111111]">Global Feature Importance</h3>
            <p className="text-xs text-gray-500">Top telemetry signals driving overall model predictions across historical site data</p>
          </div>
          <span className="text-xs bg-[#E5CF00]/20 text-[#111111] px-3 py-1 rounded-full font-semibold">Top 15 Drivers</span>
        </div>

        {importanceList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {importanceList.slice(0, 15).map((item) => {
              const effectVal = Number(item.effect) || 0;
              const barWidth = Math.max(4, Math.min(100, effectVal * 100));
              return (
                <div key={item.signal} className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-800 font-body truncate pr-2">{item.signal}</span>
                    <span className="font-mono text-gray-600 font-bold">{format(effectVal)}</span>
                  </div>
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-[#5E7C0A] h-full rounded-full transition-all duration-500" 
                      style={{ width: `${barWidth}%` }} 
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic py-4">Feature importance list unavailable.</p>
        )}
      </div>

      {/* Input Readiness & Limits Footer Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Required Columns / Readiness */}
        <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-heading font-bold text-[#111111]">Input Column Readiness</h3>
            <p className="text-xs text-gray-500">Required daily operational columns checked by the scoring engine</p>
          </div>
          {readiness.length ? (
            <div className="max-h-64 overflow-y-auto rounded-2xl border border-gray-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 uppercase tracking-wider font-semibold border-b border-gray-100 sticky top-0">
                    <th className="p-3">Input Column Name</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-body">
                  {readiness.map((item, idx) => (
                    <tr key={item.column || item.name || idx} className="hover:bg-gray-50/50">
                      <td className="p-3 font-medium text-gray-800">
                        {typeof item === 'string' ? item : (
                          item.check ? (
                            <span>
                              <strong className="text-[#111111]">{item.check}</strong>: {item.value} 
                              <span className="text-gray-400 ml-1">(Needs {item.needs})</span>
                              </span>
                            ) : (
                              item.column || item.name || item.input || item.field || item.col || JSON.stringify(item)
                            )
                          )}
                        </td>
                      <td className="p-3 font-semibold text-[#5E7C0A]">{item.status ?? item.ready ?? 'Active'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-gray-400 italic">Input readiness details unavailable.</p>
          )}
        </div>

        {/* Operational Limits & Versions */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-heading font-bold text-[#111111]">Model Limits & Guidance</h3>
              <p className="text-xs text-gray-500">Operational boundary conditions</p>
            </div>
            {limits.length > 0 ? (
              <ul className="space-y-2.5">
                {limits.map((limit, idx) => (
                  <li key={idx} className="flex items-start space-x-2 text-xs text-gray-600 font-body">
                    <Info className="w-4 h-4 text-[#5E7C0A] flex-shrink-0 mt-0.5" />
                    <span>{limit}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-gray-400 italic">No operational limitations specified.</p>
            )}
          </div>

          <div className="pt-4 border-t border-gray-100">
            <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold mb-1">Runtime Version Pins</p>
            <p className="text-xs font-mono text-gray-700 bg-gray-50 p-3 rounded-xl border border-gray-100 truncate">
              {Object.entries(card.versions || {}).map(([name, ver]) => `${name} ${ver}`).join(' · ') || 'Versions unavailable'}
            </p>
          </div>
        </div>

      </div>

    </div>
  );
}

// Updated MetricCard with a visible description paragraph
function MetricCard({ label, value, icon: Icon, iconColor = "text-gray-700", highlight, description }) {
  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between space-y-4">
      <div className="flex items-center space-x-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 ${highlight ? 'bg-[#5E7C0A]/10 text-[#5E7C0A]' : 'bg-gray-100 ' + iconColor}`}>
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">{label}</p>
          <p className="text-xl font-heading font-bold text-[#111111]">{value ?? '—'}</p>
        </div>
      </div>
      {description && (
        <p className="text-xs text-gray-500 font-body leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
}

function formatCell(value) { return value == null ? '—' : typeof value === 'number' ? value.toFixed(3) : String(value); }
function formatWindow(card) {
  if (Array.isArray(card.window) && card.window.length >= 2) return `${card.window[0]} to ${card.window[1]}`;
  const window = card.data_window || card.data_range;
  if (typeof window === 'string') return window;
  if (window && typeof window === 'object') return `${window.start || window.min || '—'} to ${window.end || window.max || '—'}`;
  const start = card.data_start || card.data_min || card.training_start;
  const end = card.data_end || card.data_max || card.training_end;
  return start || end ? `${start || '—'} to ${end || '—'}` : 'Unavailable';
}
function format(value) { return value != null && Number.isFinite(Number(value)) ? Number(value).toFixed(3) : '—'; }
function formatPercent(value) { return value != null && Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(1)}%` : '—'; }