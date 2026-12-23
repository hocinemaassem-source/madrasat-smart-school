import React from 'react';
import { BookOpen, Brain, Home, ShieldCheck } from 'lucide-react';
import { voiceGuide } from '../../services/voiceGuide';

/**
 * Persistent Mobile-First Bottom Navigation Bar (RTL, min 52px touch targets)
 * Tabs: القرية (Courtyard) • المراجعة (Smart Review Bag) • المكتبة PDF • فضاء الأولياء
 */
export default function BottomNavBar({
  activeTab,
  dueReviewCount = 0,
  onSelectTab,
}) {
  const tabs = [
    { id: 'g3_courtyard', label: 'القرية', icon: Home },
    { id: 'smart_review', label: 'المراجعة', icon: Brain, badge: dueReviewCount },
    { id: 'pdf_library', label: 'المكتبة PDF', icon: BookOpen },
    { id: 'parent_portal', label: 'الأولياء', icon: ShieldCheck },
  ];

  return (
    <nav
      dir="rtl"
      aria-label="شريط التنقل السفلي"
      data-testid="bottom-nav-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`nav-tab-${tab.id}`}
              onClick={() => {
                voiceGuide.playSfx('tap');
                onSelectTab(tab.id);
              }}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 transition active:scale-95 ${
                active
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                {tab.badge > 0 && (
                  <span
                    data-testid="review-due-badge"
                    className="absolute -left-2.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white shadow-sm"
                  >
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-black leading-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
