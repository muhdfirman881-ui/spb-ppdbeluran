'use client';

import React from 'react';
import {
  FileSpreadsheet,
  GraduationCap,
  Award,
  ChevronRight,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  BookOpen,
  Users,
} from 'lucide-react';
import { DocumentRecord, SectorStatCard } from '@/types';
import { initialSectorStats } from '@/lib/mock-data';
import { extractGoogleDriveFileId } from '@/lib/config';

interface SectorStatsSectionProps {
  stats?: SectorStatCard[];
  onPreviewDocument?: (doc: DocumentRecord) => void;
}

const getStatIconComponent = (iconName: string) => {
  switch ((iconName || '').toLowerCase()) {
    case 'graduation-cap':
      return GraduationCap;
    case 'award':
      return Award;
    case 'trending-up':
      return TrendingUp;
    case 'bar-chart':
    case 'bar-chart-3':
      return BarChart3;
    case 'check-circle':
    case 'check-circle-2':
      return CheckCircle2;
    case 'book-open':
      return BookOpen;
    case 'users':
      return Users;
    case 'file-spreadsheet':
    default:
      return FileSpreadsheet;
  }
};

export const SectorStatsSection: React.FC<SectorStatsSectionProps> = ({
  stats,
  onPreviewDocument,
}) => {
  const cards = (stats && stats.length > 0 ? stats : initialSectorStats)
    .slice()
    .sort((a, b) => a.order - b.order);

  const handleCardClick = (card: SectorStatCard) => {
    const rawTarget = (card.documentFileId || '').trim();
    if (!rawTarget) return;

    const driveId = extractGoogleDriveFileId(rawTarget);
    if (driveId) {
      const doc: DocumentRecord = {
        documentId: driveId,
        fileId: driveId,
        unitId: 'sektor',
        title: card.documentTitle || card.title,
        fileName: `${(card.title || 'Dokumen').replace(/\s+/g, '_')}.pdf`,
        fileType: 'pdf',
        fileSize: 'PDF',
        category: card.documentCategory || 'Data & Laporan Sektor',
        description: card.description,
        displayOrder: card.order,
        status: 'active',
        uploadedAt: new Date().toISOString(),
      };

      if (onPreviewDocument) {
        onPreviewDocument(doc);
      } else {
        window.open(
          `https://drive.google.com/file/d/${driveId}/view?usp=drive_link`,
          '_blank',
          'noopener,noreferrer'
        );
      }
      return;
    }

    if (/^https?:\/\//i.test(rawTarget)) {
      window.open(rawTarget, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <section className="relative z-20 py-5 sm:py-8 lg:py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Horizontal snap-scroll strip on mobile (<640px) so cards take 1 compact row instead of stacking tall blocks; 3-col grid on sm+ */}
      <div className="flex sm:grid sm:grid-cols-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3.5 sm:gap-5 lg:gap-6 pb-2 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
        {cards.map((card) => {
          const IconComponent = getStatIconComponent(card.icon);
          const hasTarget = Boolean((card.documentFileId || '').trim());

          return (
            <div
              key={card.id}
              onClick={() => handleCardClick(card)}
              className={`min-w-[260px] max-w-[285px] sm:min-w-0 sm:max-w-none shrink-0 snap-center group relative bg-white dark:bg-gov-navy-900 rounded-2xl p-4 sm:p-6 lg:p-7 border border-slate-200/90 dark:border-slate-800 shadow-md sm:shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 overflow-hidden flex flex-col justify-between ${
                hasTarget ? 'cursor-pointer' : ''
              }`}
            >
              {/* Top accent line */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-gov-gold-500/20 via-gov-gold-500 to-gov-gold-500/20 opacity-70 group-hover:opacity-100 transition-opacity" />

              {/* Background subtle watermark */}
              <div className="absolute -right-3 -bottom-3 opacity-5 dark:opacity-10 pointer-events-none group-hover:scale-110 transition-transform duration-500">
                <IconComponent className="w-20 h-20 sm:w-28 sm:h-28 text-gov-gold-500" />
              </div>

              <div>
                <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gov-gold-500/10 dark:bg-gov-navy-950 border border-gov-gold-500/20 flex items-center justify-center shrink-0">
                    <IconComponent className="w-5 h-5 sm:w-6 sm:h-6 text-gov-gold-500" />
                  </div>
                  {card.badge && (
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 sm:py-1 rounded-full truncate ${
                        card.badgeHighlight
                          ? 'bg-gov-gold-500/15 text-gov-gold-600 dark:text-gov-gold-400 border border-gov-gold-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {card.badge}
                    </span>
                  )}
                </div>

                {(card.value || card.unit) && (
                  <div className="flex items-baseline space-x-1.5">
                    {card.value && (
                      <span className="font-serif text-2xl sm:text-3xl lg:text-4xl font-extrabold text-gov-navy-900 dark:text-white tracking-tight">
                        {card.value}
                      </span>
                    )}
                    {card.unit && (
                      <span className="text-xs font-semibold text-gov-gold-600 dark:text-gov-gold-400">
                        {card.unit}
                      </span>
                    )}
                  </div>
                )}

                <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white mt-1 sm:mt-1.5 leading-snug group-hover:text-gov-gold-600 dark:group-hover:text-gov-gold-400 transition-colors">
                  {card.title}
                </h4>

                {card.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {card.description}
                  </p>
                )}
              </div>

              {hasTarget && (
                <div className="mt-4 sm:mt-5 pt-2.5 sm:pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-bold text-gov-gold-600 dark:text-gov-gold-400">
                  <span>{card.linkLabel || 'Lihat Dokumen'}</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
