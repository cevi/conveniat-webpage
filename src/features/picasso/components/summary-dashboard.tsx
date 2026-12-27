'use client';

import { CATEGORY_META, PHASE_META } from '@/features/picasso/constants';
import type { BlockCategory, CampPhase, PicassoPlan } from '@/features/picasso/types';
import { computeProjectSummary, formatDateGerman } from '@/features/picasso/utils/time-and-stats';
import { Calendar, Clock, Layers, Package, Users } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';

interface SummaryDashboardProperties {
  plan: PicassoPlan;
}

export const SummaryDashboard: React.FC<SummaryDashboardProperties> = ({ plan }) => {
  const summary = useMemo(() => computeProjectSummary(plan), [plan]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Lagertage gesamt</span>
            <Calendar className="text-conveniat-green h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{summary.totalDays}</div>
          <div className="mt-1 text-xs text-gray-600">
            Aufbau: {summary.aufbauDays} · Lager: {summary.lagerDays} · Abbau: {summary.abbauDays}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Peak-Personalbedarf</span>
            <Users className="text-cevi-red h-4 w-4" />
          </div>
          <div className="text-cevi-red mt-2 text-2xl font-bold">
            {summary.overallPeakStaff} Pers.
          </div>
          <div className="mt-1 truncate text-xs text-gray-600">
            Spitze an: {summary.peakStaffDayLabel}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Personen-Stunden</span>
            <Clock className="text-cevi-blue h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {summary.totalPersonHours.toFixed(1)} h
          </div>
          <div className="mt-1 text-xs text-gray-600">
            {summary.totalBlocks} Blöcke ({summary.totalBlockHours.toFixed(1)} Block-Std.)
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Material-Positionen</span>
            <Package className="text-conveniat-green h-4 w-4" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {summary.materialSummaries.length}
          </div>
          <div className="mt-1 text-xs text-gray-600">
            {summary.totalMaterialLines} Einträge · {summary.uniqueResponsiblePersons.length}{' '}
            Verantwortliche
          </div>
        </div>
      </div>

      {/* Per-Day Breakdown */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
          <h3 className="m-0 text-sm font-bold text-gray-900">
            Tagesübersicht &amp; Personalbedarf
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70 text-gray-600">
                <th className="px-4 py-2.5 font-semibold">Tag</th>
                <th className="px-4 py-2.5 font-semibold">Phase</th>
                <th className="px-4 py-2.5 text-right font-semibold">Blöcke</th>
                <th className="px-4 py-2.5 text-right font-semibold">Peak-Personal</th>
                <th className="px-4 py-2.5 text-right font-semibold">Personen-Std.</th>
                <th className="px-4 py-2.5 font-semibold">Verantwortliche</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {summary.daySummaries.map((daySummary) => {
                const phaseMeta = PHASE_META[daySummary.day.phase];
                return (
                  <tr key={daySummary.day.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-gray-900">{daySummary.day.label}</div>
                      <div className="text-[11px] text-gray-500">
                        {formatDateGerman(daySummary.day.date)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: phaseMeta.badgeBg, color: phaseMeta.badgeText }}
                      >
                        {phaseMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-gray-800">
                      {daySummary.blockCount}
                    </td>
                    <td className="text-cevi-red px-4 py-2.5 text-right font-bold">
                      {daySummary.peakStaff} Pers.
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-gray-800">
                      {daySummary.totalPersonHours.toFixed(1)} h
                    </td>
                    <td className="px-4 py-2.5 text-gray-600">
                      {daySummary.responsiblePersons.join(', ') || '–'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phase + Category + Responsible Person Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <Layers className="text-conveniat-green h-4 w-4" />
            <h3 className="m-0 text-sm font-bold text-gray-900">Nach Phase</h3>
          </div>
          <div className="space-y-2.5">
            {(['aufbau', 'lager', 'abbau'] as CampPhase[]).map((phase) => {
              const phaseStats = summary.byPhase[phase];
              const meta = PHASE_META[phase];
              return (
                <div
                  key={phase}
                  className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold" style={{ color: meta.color }}>
                      {meta.label}
                    </div>
                    <div className="text-gray-500">
                      {phaseStats.days} Tage · {phaseStats.blocks} Blöcke
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-gray-900">Peak {phaseStats.peakStaff}</div>
                    <div className="text-gray-500">{phaseStats.personHours.toFixed(1)} P-Std.</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="m-0 mb-3 text-sm font-bold text-gray-900">Nach Kategorie</h3>
          <div className="space-y-2">
            {(Object.keys(CATEGORY_META) as BlockCategory[])
              .filter((category) => summary.byCategory[category].blocks > 0)
              .map((category) => {
                const stats = summary.byCategory[category];
                const meta = CATEGORY_META[category];
                return (
                  <div key={category} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: meta.defaultColor }}
                      />
                      <span className="font-medium text-gray-800">{meta.label}</span>
                    </div>
                    <span className="text-gray-600">
                      {stats.blocks} Blöcke · {stats.personHours.toFixed(1)} h
                    </span>
                  </div>
                );
              })}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="m-0 mb-3 text-sm font-bold text-gray-900">Nach verantwortlicher Person</h3>
          <div className="space-y-2">
            {summary.byPerson.length === 0 ? (
              <p className="text-xs text-gray-500">Noch keine Blöcke vorhanden.</p>
            ) : (
              summary.byPerson.map((entry) => (
                <div
                  key={entry.person}
                  className="flex items-center justify-between rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-gray-900">{entry.person}</span>
                  <span className="shrink-0 text-gray-600">
                    {entry.blocks} Blöcke · {entry.personHours.toFixed(1)} P-Std.
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
