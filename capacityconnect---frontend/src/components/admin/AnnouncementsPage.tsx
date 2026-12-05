import React, { useState } from 'react';
import {
  Calendar,
  Edit2,
  MoreHorizontal,
  Plus,
  Trash2,
  Check,
  Megaphone,
  Pin,
  Copy,
  Globe,
  Eye,
  Image as ImageIcon,
  Upload,
  X,
  Loader2,
} from 'lucide-react';
import { AnnouncementItem } from '../../types';
import { useAdminData } from '../../context/AdminDataContext';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { TableSkeleton } from '../common/Skeleton';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';

interface AnnouncementsPageProps {
  showToast: (msg: string) => void;
}

export const AnnouncementsPage: React.FC<AnnouncementsPageProps> = ({ showToast }) => {
  const {
    announcements,
    divisions,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    selectedAnnouncementId,
    setSelectedAnnouncementId,
    isLoading,
  } = useAdminData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();

  const PAGE_SIZE = 5;
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [audienceFilter, setAudienceFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'priority'>('newest');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [openActionDropdownId, setOpenActionDropdownId] = useState<string | null>(null);

  // Find currently selected announcement or default to first
  const currentAnn =
    announcements.find((a) => a.id === selectedAnnouncementId) || announcements[0];

  // Form states for the right-hand editing panel
  const [formType, setFormType] = useState<AnnouncementItem['type']>(currentAnn?.type || 'Announcement');
  const [formTitle, setFormTitle] = useState(currentAnn?.title || '');
  const [formShortDescription, setFormShortDescription] = useState(currentAnn?.shortDescription || '');
  const [formMessage, setFormMessage] = useState(currentAnn?.message || '');
  const [formPriority, setFormPriority] = useState<'Normal' | 'Important' | 'Urgent'>(currentAnn?.priority || 'Normal');
  const [formPublishOn, setFormPublishOn] = useState(currentAnn?.publishOn || '25 Oct 2026, 09:00');
  const [formExpiresAt, setFormExpiresAt] = useState(currentAnn?.expiresAt ? currentAnn.expiresAt.slice(0, 16) : '');
  const [formExternalUrl, setFormExternalUrl] = useState(currentAnn?.externalUrl || '');
  const [formIsPinned, setFormIsPinned] = useState(currentAnn?.isPinned || false);
  const [formBannerOrder, setFormBannerOrder] = useState<number>(currentAnn?.bannerOrder ?? 0);
  const [formImageUrl, setFormImageUrl] = useState<string>(currentAnn?.imageUrl || '');
  const [formAudienceType, setFormAudienceType] = useState<'EVERYONE' | 'TRAINERS' | 'TRAINEES' | 'ADMINS' | 'DIVISION'>(
    currentAnn?.audiences?.[0]?.audienceType || 'EVERYONE'
  );
  const [formDivisionName, setFormDivisionName] = useState<string>(
    currentAnn?.audiences?.[0]?.divisionName || ''
  );

  // Sync form when selected announcement changes
  const handleSelectAnnouncement = (item: AnnouncementItem) => {
    setSelectedAnnouncementId(item.id);
    setFormType(item.type);
    setFormTitle(item.title);
    setFormShortDescription(item.shortDescription || '');
    setFormMessage(item.message);
    setFormPriority(item.priority || 'Normal');
    setFormPublishOn(item.publishOn);
    setFormExpiresAt(item.expiresAt ? item.expiresAt.slice(0, 16) : '');
    setFormExternalUrl(item.externalUrl || '');
    setFormIsPinned(item.isPinned);
    setFormBannerOrder(item.bannerOrder ?? 0);
    setFormImageUrl(item.imageUrl || '');
    setFormAudienceType(item.audiences?.[0]?.audienceType || 'EVERYONE');
    setFormDivisionName(item.audiences?.[0]?.divisionName || '');
  };

  const handleCreateNew = () => {
    const newItem: Omit<AnnouncementItem, 'id'> = {
      title: 'New IMD Advisory Bulletin',
      type: 'Announcement',
      status: 'Draft',
      date: 'Today',
      message: 'Draft bulletin details regarding upcoming training curriculum.',
      publishOn: '28 Oct 2026, 10:00',
      isPinned: false,
      imageUrl: 'https://images.unsplash.com/photo-1527482797697-8795b05a13fe?w=800&auto=format&fit=crop&q=80',
    };
    addAnnouncement(newItem);
    showToast('New announcement draft created.');
  };

  const buildPayload = (status: 'Published' | 'Draft') => {
    const audiences =
      formAudienceType === 'DIVISION' && formDivisionName
        ? [{ audienceType: 'DIVISION' as const, divisionName: formDivisionName }]
        : [{ audienceType: formAudienceType }];
    return {
      title: formTitle,
      shortDescription: formShortDescription,
      type: formType,
      message: formMessage,
      priority: formPriority,
      publishOn: formPublishOn,
      expiresAt: formExpiresAt ? new Date(formExpiresAt).toISOString() : undefined,
      externalUrl: formExternalUrl.trim() || undefined,
      isPinned: formIsPinned,
      bannerOrder: formBannerOrder,
      imageUrl: formImageUrl,
      audiences,
      status,
    };
  };

  const handleSavePublish = async () => {
    if (!currentAnn) return;
    if (formShortDescription.length > 200) {
      showToast('Short description must not exceed 200 characters.');
      return;
    }
    if (formExternalUrl.trim() && !/^https?:\/\//i.test(formExternalUrl.trim())) {
      showToast('External URL must start with http:// or https://.');
      return;
    }
    try {
      await executeRowAction(currentAnn.id, 'publish', async () => {
        await updateAnnouncement(currentAnn.id, {
          ...buildPayload('Published'),
          date: 'Today',
        });
      });
      showToast(`Published "${formTitle}" to homepage.`);
    } catch {
      showToast('Failed to publish announcement.');
    }
  };

  const handleSaveDraft = async () => {
    if (!currentAnn) return;
    try {
      await executeRowAction(currentAnn.id, 'save-draft', async () => {
        await updateAnnouncement(currentAnn.id, buildPayload('Draft'));
      });
      showToast('Saved announcement as draft.');
    } catch {
      showToast('Failed to save draft announcement.');
    }
  };

  const handleDelete = async () => {
    if (!currentAnn) return;
    try {
      await executeRowAction(currentAnn.id, 'delete', async () => {
        await deleteAnnouncement(currentAnn.id);
      });
      showToast('Announcement removed.');
    } catch {
      showToast('Failed to delete announcement.');
    }
  };

  // Filter list
  const filteredAnnouncements = announcements.filter((a) => {
    if (activeFilter === 'Notifications' && a.type !== 'Notification') return false;
    if (activeFilter === 'Announcements' && a.type !== 'Announcement') return false;
    if (activeFilter === 'Achievements' && a.type !== 'Achievement') return false;
    if (activeFilter === 'New content' && a.type !== 'New content') return false;
    if (statusFilter !== 'All' && a.status !== statusFilter) return false;
    if (priorityFilter !== 'All' && (a.priority || 'Normal') !== priorityFilter) return false;
    if (audienceFilter !== 'All') {
      const hasAudience = (a.audiences || []).some((aud) => aud.audienceType === audienceFilter);
      if (!hasAudience && !(audienceFilter === 'EVERYONE' && (!a.audiences || a.audiences.length === 0))) {
        return false;
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = a.title.toLowerCase().includes(q);
      const matchShort = (a.shortDescription || '').toLowerCase().includes(q);
      if (!matchTitle && !matchShort) return false;
    }
    return true;
  });

  const priorityRank: Record<string, number> = { Urgent: 3, Important: 2, Normal: 1 };
  const sortedAnnouncements = [...filteredAnnouncements].sort((a, b) => {
    if (sortBy === 'priority') {
      return (priorityRank[b.priority || 'Normal'] || 1) - (priorityRank[a.priority || 'Normal'] || 1);
    }
    if (sortBy === 'oldest') {
      return a.id.localeCompare(b.id);
    }
    return 0;
  });

  const totalPages = Math.max(Math.ceil(sortedAnnouncements.length / PAGE_SIZE), 1);
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAnnouncements = sortedAnnouncements.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  if (isLoading) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
        <div className="flex justify-between items-center">
          <div className="h-7 w-48 bg-slate-200/80 rounded-xl animate-pulse" />
          <div className="h-9 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <div className="flex flex-col gap-6 w-full">
          <div className="w-full">
            <TableSkeleton rows={6} cols={4} />
          </div>
          <div className="w-full bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-4">
            <div className="h-5 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-32 w-full bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-3/4 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-20 w-full bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Top action row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Filter Pills matching 07-announcements.png */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveFilter('All')}
            className={`px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeFilter === 'All'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            All <span className="opacity-80 ml-0.5">{announcements.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('Notifications')}
            className={`px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeFilter === 'Notifications'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            Notifications
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('Announcements')}
            className={`px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeFilter === 'Announcements'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            Announcements
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('Achievements')}
            className={`px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeFilter === 'Achievements'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            Achievements
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('New content')}
            className={`px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
              activeFilter === 'New content'
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
            }`}
          >
            New content
          </button>
        </div>

        {/* Create announcement button */}
        <button
          type="button"
          onClick={handleCreateNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create announcement</span>
        </button>
      </div>

      {/* Main 2-column split */}
      <div className="flex flex-col gap-6 w-full">
        {/* Left Column: Announcements Table (8 cols) */}
        <div className="w-full w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden">
          {/* Search, Filters & Sort bar */}
          <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-wrap items-center gap-2.5 bg-slate-50/50">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search title or description..."
              className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by status"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="All">Status: All</option>
              <option value="Published">Published</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Draft">Draft</option>
              <option value="Expired">Expired</option>
              <option value="Archived">Archived</option>
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by priority"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="All">Priority: All</option>
              <option value="Normal">Normal</option>
              <option value="Important">Important</option>
              <option value="Urgent">Urgent</option>
            </select>
            <select
              value={audienceFilter}
              onChange={(e) => {
                setAudienceFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by audience"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="All">Audience: All</option>
              <option value="EVERYONE">Everyone</option>
              <option value="TRAINERS">Trainers</option>
              <option value="TRAINEES">Trainees</option>
              <option value="ADMINS">Admins</option>
              <option value="DIVISION">Division</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort announcements"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="priority">Sort: Priority</option>
            </select>
          </div>
          <ScrollDrivenTable minWidth="min-w-[680px]">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[240px]">Title</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[140px]">Type</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Status</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Date</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedAnnouncements.map((item) => {
                  const isSelected = item.id === currentAnn?.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => handleSelectAnnouncement(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {item.isPinned && (
                            <span className="w-2 h-2 rounded-full bg-blue-600" title="Pinned to homepage banner" />
                          )}
                          <span className="font-semibold text-slate-900 line-clamp-1">
                            {item.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                          {item.type}
                        </span>
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        {item.status === 'Published' && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Published
                          </span>
                        )}
                        {item.status === 'Scheduled' && (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold text-[11px] bg-amber-50 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Scheduled
                          </span>
                        )}
                        {item.status === 'Draft' && (
                          <span className="inline-flex items-center gap-1.5 text-slate-500 font-semibold text-[11px] bg-slate-100 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            Draft
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-500">{item.date}</td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-right relative">
                        <div className="flex items-center justify-end gap-1.5 text-slate-400">
                          {(() => {
                            const isPinning = isRowProcessing(item.id, 'pin');
                            const isDeleting = isRowProcessing(item.id, 'delete');
                            return (
                              <>
                                {/* Quick Pin Action */}
                                <button
                                  type="button"
                                  disabled={isPinning}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    const newPinned = !item.isPinned;
                                    try {
                                      await executeRowAction(item.id, 'pin', async () => {
                                        await updateAnnouncement(item.id, { isPinned: newPinned });
                                      });
                                      if (item.id === currentAnn?.id) setFormIsPinned(newPinned);
                                      showToast(newPinned ? `Pinned "${item.title}" to homepage banner.` : `Unpinned "${item.title}".`);
                                    } catch {
                                      showToast('Failed to update pin status.');
                                    }
                                  }}
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                    isPinning
                                      ? 'bg-blue-50 text-blue-400 cursor-wait'
                                      : item.isPinned
                                      ? 'text-blue-600 bg-blue-50 hover:bg-blue-100'
                                      : 'hover:text-blue-600 hover:bg-slate-100'
                                  }`}
                                  title={item.isPinned ? 'Unpin from homepage banner' : 'Pin to homepage banner'}
                                >
                                  {isPinning ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" /> : <Pin className="w-3.5 h-3.5" />}
                                </button>

                                {/* Quick Edit in Panel Action */}
                                

                                {/* More Options Dropdown Toggle */}
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionDropdownId(openActionDropdownId === item.id ? null : item.id);
                                    }}
                                    className="p-1.5 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                    title="More actions"
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Dropdown Menu */}
                                  {openActionDropdownId === item.id && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute right-0 mt-1 w-48 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 text-xs text-left animate-in fade-in zoom-in-95 duration-100"
                                    >
                                      

                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const nextStatus = item.status === 'Published' ? 'Draft' : 'Published';
                                          setOpenActionDropdownId(null);
                                          try {
                                            await executeRowAction(item.id, 'status', async () => {
                                              await updateAnnouncement(item.id, { status: nextStatus });
                                            });
                                            showToast(`Status updated: "${item.title}" is now ${nextStatus}.`);
                                          } catch {
                                            showToast('Failed to change announcement status.');
                                          }
                                        }}
                                        className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-slate-700 font-medium"
                                      >
                                        <Globe className="w-3.5 h-3.5 text-slate-400" />
                                        <span>{item.status === 'Published' ? 'Revert to Draft' : 'Publish to Homepage'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const duplicatedItem: Omit<AnnouncementItem, 'id'> = {
                                            title: `${item.title} (Copy)`,
                                            type: item.type,
                                            status: 'Draft',
                                            date: 'Today',
                                            message: item.message,
                                            publishOn: item.publishOn,
                                            isPinned: false,
                                          };
                                          setOpenActionDropdownId(null);
                                          try {
                                            await addAnnouncement(duplicatedItem);
                                            showToast(`Duplicated announcement as draft.`);
                                          } catch {
                                            showToast('Failed to duplicate announcement.');
                                          }
                                        }}
                                        className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-slate-700 font-medium"
                                      >
                                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                                        <span>Duplicate announcement</span>
                                      </button>

                                      <div className="my-1 border-t border-slate-100" />

                                      <button
                                        type="button"
                                        disabled={isDeleting}
                                        onClick={async () => {
                                          setOpenActionDropdownId(null);
                                          try {
                                            await executeRowAction(item.id, 'delete', async () => {
                                              await deleteAnnouncement(item.id);
                                            });
                                            showToast(`Removed "${item.title}".`);
                                          } catch {
                                            showToast('Failed to delete announcement.');
                                          }
                                        }}
                                        className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-rose-50 text-rose-600 font-medium"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                        <span>{isDeleting ? 'Deleting...' : 'Delete announcement'}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollDrivenTable>
          {/* 5-per-page Pagination Controls */}
          <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/40">
            <span>
              {sortedAnnouncements.length === 0
                ? 'Showing 0 announcements'
                : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                    safePage * PAGE_SIZE,
                    sortedAnnouncements.length
                  )} of ${sortedAnnouncements.length} announcements`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="font-medium text-slate-700">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Edit Announcement Panel (4 cols) matching 07-announcements.png */}
        <div className="w-full w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base">Edit announcement</h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                currentAnn?.status === 'Published'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              • {currentAnn?.status || 'Draft'}
            </span>
          </div>

          {/* Form */}
          <div className="space-y-4 text-xs">
            {/* Type */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Type
              </label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as AnnouncementItem['type'])}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
              >
                <option value="Announcement">Announcement</option>
                <option value="New content">New content</option>
                <option value="Achievement">Achievement</option>
                <option value="Notification">Notification</option>
              </select>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Title
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            {/* Short Description */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Short description <span className="text-slate-400 font-normal">({formShortDescription.length}/200)</span>
              </label>
              <textarea
                rows={2}
                maxLength={200}
                value={formShortDescription}
                onChange={(e) => setFormShortDescription(e.target.value)}
                placeholder="Brief summary for homepage cards..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 resize-none"
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Message
              </label>
              <textarea
                rows={4}
                value={formMessage}
                onChange={(e) => setFormMessage(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            {/* Publish on */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Publish on
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={formPublishOn}
                  onChange={(e) => setFormPublishOn(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
                />
                <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Media Attachment / Image Upload Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                  <span>Announcement Cover Image</span>
                </label>
                {formImageUrl && (
                  <button
                    type="button"
                    onClick={() => setFormImageUrl('')}
                    className="text-[10px] text-rose-500 hover:text-rose-700 font-medium cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* Hidden file input */}
              <input
                id="announcement-file-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.size > 5 * 1024 * 1024) {
                      showToast('File size exceeds 5MB limit.');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const result = event.target?.result as string;
                      if (result) {
                        setFormImageUrl(result);
                        showToast(`Uploaded image "${file.name}".`);
                      }
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />

              {/* Upload Dropzone or Preview */}
              {formImageUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 mb-2 group aspect-[16/9] max-h-36 bg-slate-900">
                  <img
                    src={formImageUrl}
                    alt="Announcement banner"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end justify-between p-2.5">
                    <span className="text-[10px] text-white/90 font-medium truncate">
                      Image attached
                    </span>
                    <label
                      htmlFor="announcement-file-upload"
                      className="px-2 py-1 bg-white/20 hover:bg-white/30 backdrop-blur-xs text-white rounded-md text-[10px] font-semibold cursor-pointer transition-colors"
                    >
                      Change image
                    </label>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="announcement-file-upload"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file && file.type.startsWith('image/')) {
                      const reader = new FileReader();
                      reader.onload = (event) => {
                        const result = event.target?.result as string;
                        if (result) {
                          setFormImageUrl(result);
                          showToast(`Uploaded image "${file.name}".`);
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="border-2 border-dashed border-blue-200 hover:border-blue-500 rounded-xl p-4 text-center bg-blue-50/30 hover:bg-blue-50/60 transition-colors cursor-pointer block mb-2"
                >
                  <Upload className="w-6 h-6 text-blue-600 mx-auto mb-1.5" />
                  <p className="text-xs text-slate-800 font-semibold">
                    Click to upload image
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    PNG, JPG, WebP or SVG up to 5MB (Drag & drop supported)
                  </p>
                </label>
              )}

              {/* Quick Meteorological Presets */}
              <div className="mt-2">
                <span className="text-[10px] text-slate-400 font-medium block mb-1">
                  Or select official IMD sample banner:
                </span>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: 'Cyclone Radar', url: 'https://images.unsplash.com/photo-1527482797697-8795b05a13fe?w=800&auto=format&fit=crop&q=80' },
                    { label: 'Doppler Tower', url: 'https://images.unsplash.com/photo-1504608524841-42fe6f032b4b?w=800&auto=format&fit=crop&q=80' },
                    { label: 'INSAT Satellite', url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&auto=format&fit=crop&q=80' },
                    { label: 'AWS Weather Station', url: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800&auto=format&fit=crop&q=80' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setFormImageUrl(preset.url)}
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-600 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Audience & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Audience
                </label>
                <select
                  value={formAudienceType}
                  onChange={(e) => setFormAudienceType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                >
                  <option value="EVERYONE">Everyone</option>
                  <option value="TRAINERS">Trainers only</option>
                  <option value="TRAINEES">Trainees only</option>
                  <option value="ADMINS">Admins only</option>
                  <option value="DIVISION">Specific division</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Priority
                </label>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>

            {formAudienceType === 'DIVISION' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Target Division
                </label>
                <select
                  value={formDivisionName}
                  onChange={(e) => setFormDivisionName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                >
                  <option value="">Select division...</option>
                  {divisions.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Expiry Date & Banner Order */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Expiry Date (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={formExpiresAt}
                  onChange={(e) => setFormExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Banner Order
                </label>
                <input
                  type="number"
                  min={0}
                  value={formBannerOrder}
                  onChange={(e) => setFormBannerOrder(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                />
              </div>
            </div>

            {/* External URL */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                External URL (Optional)
              </label>
              <input
                type="url"
                value={formExternalUrl}
                onChange={(e) => setFormExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
              />
            </div>

            {/* Pin to homepage banner switch */}
            <div className="flex items-center justify-between pt-2 pb-1">
              <div>
                <span className="block text-xs font-semibold text-slate-800">
                  Pin to homepage banner
                </span>
                <span className="text-[11px] text-slate-400">
                  Featured on dashboard announcement card
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFormIsPinned(!formIsPinned)}
                className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                  formIsPinned ? 'bg-blue-600' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    formIsPinned ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-2 pt-2">
              {(() => {
                const targetId = currentAnn?.id || '';
                const isPublishing = isRowProcessing(targetId, 'publish');
                const isSavingDraft = isRowProcessing(targetId, 'save-draft');
                const isDeleting = isRowProcessing(targetId, 'delete');
                const isBusy = isPublishing || isSavingDraft || isDeleting;

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(true)}
                      className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !currentAnn}
                      onClick={handleSavePublish}
                      className={`flex-1 font-semibold py-2.5 rounded-xl transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                        isPublishing
                          ? 'bg-blue-400 text-white cursor-wait'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {isPublishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isPublishing ? 'Publishing...' : 'Publish'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !currentAnn}
                      onClick={handleSaveDraft}
                      className={`flex-1 border border-slate-200 font-medium py-2.5 rounded-xl transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                        isSavingDraft
                          ? 'bg-slate-100 text-slate-500 cursor-wait'
                          : 'bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      {isSavingDraft && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
                      <span>{isSavingDraft ? 'Saving...' : 'Save draft'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !currentAnn}
                      onClick={handleDelete}
                      className={`p-2.5 border rounded-xl transition-colors cursor-pointer flex items-center justify-center ${
                        isDeleting
                          ? 'bg-rose-100 text-rose-500 border-rose-300 cursor-wait'
                          : 'text-rose-600 hover:bg-rose-50 border-rose-200'
                      }`}
                      title="Delete announcement"
                    >
                      {isDeleting ? <Loader2 className="w-4 h-4 animate-spin text-rose-600" /> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
      {showPreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowPreviewModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                {formType} • {formPriority}
              </span>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                aria-label="Close preview"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {formImageUrl && (
              <img
                src={formImageUrl}
                alt={formTitle || 'Announcement preview'}
                className="w-full h-44 object-cover rounded-xl border border-slate-100"
              />
            )}
            <h3 className="text-lg font-bold text-slate-900">
              {formTitle || 'Untitled Announcement'}
            </h3>
            {formShortDescription && (
              <p className="text-sm font-medium text-slate-600">{formShortDescription}</p>
            )}
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {formMessage || 'No message content.'}
            </p>
            <div className="text-xs text-slate-500 space-y-1 pt-3 border-t border-slate-100">
              <div>
                <strong>Audience:</strong> {formAudienceType}
                {formAudienceType === 'DIVISION' && formDivisionName
                  ? ` (${formDivisionName})`
                  : ''}
              </div>
              <div>
                <strong>Publish On:</strong> {formPublishOn || 'Immediately'}
              </div>
              {formExpiresAt && (
                <div>
                  <strong>Expires At:</strong> {formExpiresAt}
                </div>
              )}
              {formExternalUrl && (
                <div>
                  <strong>External Link:</strong>{' '}
                  <a
                    href={formExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 underline break-all"
                  >
                    {formExternalUrl}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
