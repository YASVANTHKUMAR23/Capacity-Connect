import React, { useState } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { TraineeTab } from '../../types';
import { Bell, CheckCheck, Clock, BookOpen, AlertCircle, Calendar } from 'lucide-react';
import { TableSkeleton } from '../common/Skeleton';

interface TraineeNotificationsPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

export const TraineeNotificationsPage: React.FC<TraineeNotificationsPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const { notifications, domainErrors, refreshTraineeData, markAllNotificationsAsRead, markNotificationAsRead, isLoading } = useTraineeData();
  const [activeFilter, setActiveFilter] = useState<
    'All' | 'Announcements' | 'Assessments' | 'Deadlines' | 'Content' | 'Sessions'
  >('All');
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'All') return true;
    return n.category === activeFilter;
  });

  const handleMarkAll = async () => {
    if (isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await markAllNotificationsAsRead();
      showToast('All notifications marked as read');
    } catch (err: any) {
      showToast(err?.message || 'Unable to mark notifications as read.');
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notif: (typeof notifications)[number]) => {
    if (!notif.read) {
      try {
        await markNotificationAsRead(notif.id);
      } catch (err: any) {
        showToast(err?.message || 'Unable to update notification status.');
        return;
      }
    }
    if (notif.category === 'Assessments') {
      onSelectTab('assessments');
    } else if (notif.category === 'Content') {
      onSelectTab('my-courses');
    } else if (notif.category === 'Sessions') {
      onSelectTab('mentors');
    }
  };

  const getTagColor = (tag: string) => {
    switch (tag) {
      case 'Announcement':
      case 'Assessment':
        return 'bg-[#e8efff] text-[#1d4ed8]';
      case 'Deadline':
        return 'bg-[#fff1e0] text-[#b45309]';
      case 'New content':
      case 'Session':
        return 'bg-[#e7f7ee] text-[#15803d]';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-44 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-60 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <TableSkeleton rows={6} cols={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
            Notifications
          </h1>
          <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
            Announcements and alerts · {unreadCount} unread
          </p>
        </div>

        <button
          type="button"
          disabled={isMarkingAll || unreadCount === 0}
          onClick={() => void handleMarkAll()}
          className="h-10 px-4 rounded-xl bg-white border border-[#e6e9f2] text-xs font-semibold text-[#1c2333] hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
        >
          <CheckCheck className="w-3.5 h-3.5 text-blue-600" />
          <span>{isMarkingAll ? 'Updating...' : 'Mark all read'}</span>
        </button>
      </div>

      {domainErrors.notifications && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800">
          <span>{domainErrors.notifications}</span>
          <button
            type="button"
            onClick={() => void refreshTraineeData()}
            className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {(
          [
            { key: 'All', label: `All (${notifications.length})` },
            { key: 'Announcements', label: 'Announcements' },
            { key: 'Assessments', label: 'Assessments' },
            { key: 'Deadlines', label: 'Deadlines' },
            { key: 'Content', label: 'Content updates' },
            { key: 'Sessions', label: 'Sessions' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveFilter(tab.key)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              activeFilter === tab.key
                ? 'bg-[#1f5eff] text-white shadow-xs'
                : 'bg-white text-[#5b6478] hover:bg-slate-50 border border-[#e6e9f2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      <div className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs divide-y divide-slate-100">
        {filteredNotifications.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5b6478]">
            No notifications in this category.
          </div>
        ) : (
          filteredNotifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => void handleNotificationClick(notif)}
              className={`py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4 hover:bg-slate-50/50 px-2 rounded-xl transition-colors cursor-pointer group ${
                notif.read ? 'opacity-75' : ''
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#e8efff]/60 text-[#1f5eff] flex items-center justify-center shrink-0 border border-[#1f5eff]/15 relative">
                  <Bell className="w-5 h-5 opacity-70" />
                  {!notif.read && (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1f5eff] absolute -top-1 -right-1 border-2 border-white" />
                  )}
                </div>

                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#1c2333] group-hover:text-blue-600 transition-colors">
                    {notif.title}
                  </h3>
                  <p className="text-[11px] text-[#5b6478] mt-0.5">
                    {notif.meta} · {new Date(notif.timestamp).toLocaleString()}
                  </p>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${getTagColor(
                  notif.tag
                )}`}
              >
                {notif.tag}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
