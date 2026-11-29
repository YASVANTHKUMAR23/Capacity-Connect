import React, { useState } from 'react';
import {
  Zap,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
} from 'lucide-react';

export interface TakeawayItem {
  id: string;
  heading?: string;
  content: string;
}

interface KeyTakeawaysEditorProps {
  cardHeading: string;
  onCardHeadingChange: (heading: string) => void;
  takeaways: TakeawayItem[];
  onChange: (items: TakeawayItem[]) => void;
  showToast: (msg: string) => void;
}

export const KeyTakeawaysEditor: React.FC<KeyTakeawaysEditorProps> = ({
  cardHeading,
  onCardHeadingChange,
  takeaways,
  onChange,
  showToast,
}) => {
  const [isEditingHeading, setIsEditingHeading] = useState(false);
  const [tempHeading, setTempHeading] = useState(cardHeading);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleAdd = () => {
    const newItem: TakeawayItem = {
      id: `tk-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      heading: 'Key Takeaway Point',
      content: 'Enter the operational takeaway or core lesson insight here.',
    };
    onChange([...takeaways, newItem]);
    setEditingId(newItem.id);
    showToast('New takeaway added.');
  };

  const handleRemove = (id: string) => {
    if (takeaways.length <= 1) {
      onChange([{ id: `tk-${Date.now()}`, heading: 'Key Takeaway', content: '' }]);
      return;
    }
    onChange(takeaways.filter((t) => t.id !== id));
    showToast('Takeaway removed.');
  };

  const updateItem = (id: string, updates: Partial<TakeawayItem>) => {
    onChange(takeaways.map((t) => (t.id === id ? { ...t, ...updates } : t)));
  };

  return (
    <div className="p-4 bg-blue-50/70 border border-blue-200/90 rounded-2xl space-y-3 font-sans">
      {/* Header Bar */}
      <div className="flex items-center justify-between text-blue-900 font-bold text-xs pb-1 border-b border-blue-200/60">
        <div className="flex items-center gap-1.5 flex-1 mr-2">
          <Zap className="w-4 h-4 text-blue-600 fill-blue-600 shrink-0" />
          {isEditingHeading ? (
            <div className="flex items-center gap-1.5 flex-1">
              <input
                type="text"
                autoFocus
                value={tempHeading}
                onChange={(e) => setTempHeading(e.target.value)}
                className="px-2 py-0.5 bg-white border border-blue-400 rounded text-xs text-blue-950 font-bold flex-1"
              />
              <button
                type="button"
                onClick={() => {
                  onCardHeadingChange(tempHeading.trim() || 'Key Takeaways');
                  setIsEditingHeading(false);
                  showToast('Heading updated.');
                }}
                className="p-1 text-emerald-600 hover:text-emerald-700 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 group cursor-pointer" onClick={() => setIsEditingHeading(true)}>
              <span>{cardHeading}</span>
              <Edit2 className="w-3 h-3 text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 bg-white/70 hover:bg-white border border-blue-200/80 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0"
        >
          <Plus className="w-3 h-3" />
          <span>Add Takeaway</span>
        </button>
      </div>

      {/* Takeaway Cards list */}
      <div className="space-y-2">
        {takeaways.map((item, idx) => {
          const isEditing = editingId === item.id;
          return (
            <div
              key={item.id}
              className="p-2.5 bg-white rounded-xl border border-blue-100/90 shadow-2xs space-y-1 relative group"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <input
                  type="text"
                  value={item.heading || `Point ${idx + 1}`}
                  onChange={(e) => updateItem(item.id, { heading: e.target.value })}
                  placeholder={`Point ${idx + 1} Heading...`}
                  className="font-bold text-xs text-blue-900 border-0 p-0 bg-transparent focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer transition-colors"
                  title="Remove takeaway"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <textarea
                rows={2}
                value={item.content}
                onChange={(e) => updateItem(item.id, { content: e.target.value })}
                placeholder="Enter key operational takeaway description..."
                className="w-full text-xs text-slate-700 border-0 p-0 bg-transparent focus:outline-hidden resize-none leading-relaxed"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
