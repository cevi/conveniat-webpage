'use client';

import type { PicassoPlan } from '@/features/picasso/types';
import { computeMaterialSummaries, formatShortDate } from '@/features/picasso/utils/time-and-stats';
import { Package, Search } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';

interface MaterialListProperties {
  plan: PicassoPlan;
}

export const MaterialList: React.FC<MaterialListProperties> = ({ plan }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const allMaterials = useMemo(() => computeMaterialSummaries(plan), [plan]);

  const filteredMaterials = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allMaterials;
    return allMaterials.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.unit.toLowerCase().includes(query) ||
        item.occurrences.some(
          (occurrence) =>
            occurrence.blockTitle.toLowerCase().includes(query) ||
            occurrence.dayLabel.toLowerCase().includes(query),
        ),
    );
  }, [allMaterials, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Package className="text-conveniat-green h-4 w-4" />
          <span>Aggregierte Materialliste ({filteredMaterials.length} Positionen)</span>
        </div>
        <div className="relative min-w-[240px]">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Material, Block oder Tag suchen…"
            className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pr-3 pl-8 text-xs text-gray-900"
          />
        </div>
      </div>

      {filteredMaterials.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          Kein Material gefunden. Du kannst Material direkt in jedem Picasso-Block hinterlegen.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="px-4 py-2.5 font-semibold">Material / Artikel</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Gesamtmenge</th>
                  <th className="px-4 py-2.5 font-semibold">Einheit</th>
                  <th className="px-4 py-2.5 font-semibold">Verwendung in Blöcken</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredMaterials.map((item) => (
                  <tr key={item.key} className="align-top hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-semibold text-gray-900">{item.name}</td>
                    <td className="text-conveniat-green px-4 py-2.5 text-right font-bold">
                      {item.totalQuantity}
                    </td>
                    <td className="px-4 py-2.5 text-gray-700">{item.unit}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {item.occurrences.map((occurrence, index) => (
                          <span
                            key={`${occurrence.blockId}-${index}`}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] text-gray-700"
                          >
                            <strong>
                              {occurrence.dayLabel}
                              {occurrence.dayDate
                                ? ` (${formatShortDate(occurrence.dayDate)})`
                                : ''}
                              :
                            </strong>{' '}
                            {occurrence.blockTitle} ({occurrence.quantity} {item.unit})
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
