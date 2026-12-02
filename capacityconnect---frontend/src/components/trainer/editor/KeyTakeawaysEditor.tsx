import React from 'react';
import {
  Zap,
  Trash2,
  X,
  Sparkles,
} from 'lucide-react';
import { BlockRichEditor, EditorBlock } from './BlockRichEditor';

export interface TakeawayCard {
  id: string;
  heading: string;
  blocks: EditorBlock[];
}

interface KeyTakeawaysContainerProps {
  cards: TakeawayCard[];
  onChange: (cards: TakeawayCard[]) => void;
  showToast: (msg: string) => void;
}

export const KeyTakeawaysContainer: React.FC<KeyTakeawaysContainerProps> = ({
  cards,
  onChange,
  showToast,
}) => {
  const updateCardHeading = (id: string, newHeading: string) => {
    onChange(cards.map((c) => (c.id === id ? { ...c, heading: newHeading } : c)));
  };

  const updateCardBlocks = (id: string, newBlocks: EditorBlock[]) => {
    onChange(cards.map((c) => (c.id === id ? { ...c, blocks: newBlocks } : c)));
  };

  const removeCard = (id: string) => {
    const updated = cards.filter((c) => c.id !== id);
    onChange(updated);
    showToast('Key Takeaways card removed.');
  };

  if (!cards || cards.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {cards.map((card, idx) => (
        <div
          key={card.id}
          className="p-5 bg-gradient-to-br from-blue-50/80 via-blue-50/40 to-indigo-50/40 border border-blue-200/90 rounded-2xl space-y-4 shadow-2xs font-sans relative group transition-all"
        >
          {/* Card Top Bar with Editable Heading and Remove/Close Button */}
          <div className="flex items-center justify-between pb-3 border-b border-blue-200/70">
            <div className="flex items-center gap-2 flex-1 mr-3">
              <span className="p-1 rounded-lg bg-blue-100 text-blue-700">
                <Sparkles className="w-4 h-4 text-blue-600" />
              </span>
              <input
                type="text"
                value={card.heading}
                onChange={(e) => updateCardHeading(card.id, e.target.value)}
                placeholder="Key Takeaways Heading..."
                className="font-bold text-sm text-blue-950 bg-white/80 border border-blue-200/80 rounded-lg px-2.5 py-1 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 flex-1 transition-all"
              />
            </div>

            {/* Remove Complete Key Takeaways Box Button */}
            <button
              type="button"
              onClick={() => removeCard(card.id)}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Remove Key Takeaways card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Full Rich Text Block Editor for Takeaway Content */}
          <div className="bg-white rounded-xl shadow-xs overflow-hidden border border-blue-100">
            <BlockRichEditor
              blocks={card.blocks && card.blocks.length > 0 ? card.blocks : [
                {
                  id: `tk-blk-${Date.now()}`,
                  type: 'paragraph',
                  content: 'Key takeaway operational summary point...',
                  indent: 0,
                  align: 'left',
                  fontSize: '14px',
                },
              ]}
              onChange={(newBlocks) => updateCardBlocks(card.id, newBlocks)}
              showToast={showToast}
              placeholder="Enter comprehensive takeaway guidance or points..."
            />
          </div>
        </div>
      ))}
    </div>
  );
};
