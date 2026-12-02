import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Link,
  Code,
  Image as ImageIcon,
  Minus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Type,
  Heading1,
  Heading2,
  Heading3,
  Quote,
  CheckSquare,
  Plus,
  Trash2,
  Copy,
  ChevronDown,
  GripVertical,
  Undo2,
  Redo2,
  Sparkles,
} from 'lucide-react';

export interface EditorBlock {
  id: string;
  type:
    | 'paragraph'
    | 'h1'
    | 'h2'
    | 'h3'
    | 'bullet'
    | 'numbered'
    | 'todo'
    | 'quote'
    | 'code'
    | 'divider'
    | 'link'
    | 'image';
  content: string; // HTML rich text content (no literal markdown asterisks)
  language?: string;
  url?: string;
  linkText?: string;
  checked?: boolean;
  indent?: number; // 0, 1, 2, 3
  align?: 'left' | 'center' | 'right' | 'justify';
  fontSize?: string; // e.g. '14px', '16px', '18px', '24px'
  color?: string;
}

interface BlockRichEditorProps {
  blocks: EditorBlock[];
  onChange: (blocks: EditorBlock[]) => void;
  showToast: (msg: string) => void;
  placeholder?: string;
}

// Convert legacy markdown-styled string to clean HTML (e.g., removing literal **word** into <strong>word</strong>)
export const sanitizeLegacyContent = (str: string): string => {
  if (!str) return '';
  // Check if string contains raw markdown asterisks or tags
  let res = str;
  // **bold** -> <strong>bold</strong>
  res = res.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  // *italic* -> <em>$1</em>
  res = res.replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');
  // ~~strike~~ -> <strike>$1</strike>
  res = res.replace(/~~(.*?)~~/g, '<strike>$1</strike>');
  return res;
};

export const BlockRichEditor: React.FC<BlockRichEditorProps> = ({
  blocks,
  onChange,
  showToast,
  placeholder = 'Type lesson content, press Enter for new line...',
}) => {
  // Ensure blocks are not empty
  const initialBlocks = blocks && blocks.length > 0 ? blocks : [
    {
      id: `blk-${Date.now()}`,
      type: 'paragraph' as const,
      content: '',
      indent: 0,
      align: 'left' as const,
      fontSize: '14px',
    },
  ];

  const [activeBlockId, setActiveBlockId] = useState<string>(initialBlocks[0]?.id || '');
  const [fontSize, setFontSize] = useState<string>('14px');
  const [fontFamily, setFontFamily] = useState<string>('Inter');
  const [textColor, setTextColor] = useState<string>('#1e293b');
  const [isBlockMenuOpen, setIsBlockMenuOpen] = useState<boolean>(false);

  // Drag and drop state
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dropTargetBlockId, setDropTargetBlockId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<'above' | 'below'>('below');

  // History for Undo / Redo
  const [history, setHistory] = useState<EditorBlock[][]>([initialBlocks]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const isHistoryUpdate = useRef(false);

  // References to contentEditable elements by block id
  const editableRefs = useRef<Map<string, HTMLDivElement | HTMLInputElement | HTMLTextAreaElement>>(new Map());

  // Push new state to history
  const commitChange = useCallback(
    (newBlocks: EditorBlock[]) => {
      onChange(newBlocks);
      if (!isHistoryUpdate.current) {
        setHistory((prev) => {
          const next = prev.slice(0, historyIndex + 1);
          next.push(JSON.parse(JSON.stringify(newBlocks)));
          // Cap history at 50 states
          if (next.length > 50) next.shift();
          return next;
        });
        setHistoryIndex((prev) => Math.min(prev + 1, 49));
      }
      isHistoryUpdate.current = false;
    },
    [historyIndex, onChange]
  );

  // Undo implementation
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      isHistoryUpdate.current = true;
      const prevIndex = historyIndex - 1;
      const targetState = JSON.parse(JSON.stringify(history[prevIndex]));
      setHistoryIndex(prevIndex);
      onChange(targetState);
      showToast('Undo');
    }
  }, [history, historyIndex, onChange, showToast]);

  // Redo implementation
  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      isHistoryUpdate.current = true;
      const nextIndex = historyIndex + 1;
      const targetState = JSON.parse(JSON.stringify(history[nextIndex]));
      setHistoryIndex(nextIndex);
      onChange(targetState);
      showToast('Redo');
    }
  }, [history, historyIndex, onChange, showToast]);

  // Keep active block valid
  useEffect(() => {
    if (!blocks.some((b) => b.id === activeBlockId) && blocks.length > 0) {
      setActiveBlockId(blocks[0].id);
    }
  }, [blocks, activeBlockId]);

  // Update a block
  const updateBlock = (id: string, updates: Partial<EditorBlock>) => {
    const updated = blocks.map((b) => (b.id === id ? { ...b, ...updates } : b));
    commitChange(updated);
  };

  // Add block: inherits current block type or accepts type, and inserts right after current block
  const addBlock = (
    type: EditorBlock['type'] = 'paragraph',
    afterId?: string,
    initialContent: string = ''
  ) => {
    const newId = `blk-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const newBlock: EditorBlock = {
      id: newId,
      type,
      content: initialContent,
      indent: 0,
      align: 'left',
      fontSize,
      language: type === 'code' ? 'python' : undefined,
    };

    let nextBlocks: EditorBlock[];
    if (!afterId) {
      nextBlocks = [...blocks, newBlock];
    } else {
      const idx = blocks.findIndex((b) => b.id === afterId);
      if (idx === -1) {
        nextBlocks = [...blocks, newBlock];
      } else {
        const copy = [...blocks];
        copy.splice(idx + 1, 0, newBlock);
        nextBlocks = copy;
      }
    }

    commitChange(nextBlocks);
    setActiveBlockId(newId);
    setIsBlockMenuOpen(false);

    // Auto focus new block
    setTimeout(() => {
      const el = editableRefs.current.get(newId);
      if (el) {
        el.focus();
      }
    }, 50);
  };

  // Plus button click on a specific block: MUST insert the SAME block type directly below
  const handleBlockSpecificPlus = (currentBlock: EditorBlock) => {
    addBlock(currentBlock.type, currentBlock.id, '');
  };

  // Remove block
  const removeBlock = (id: string) => {
    if (blocks.length <= 1) {
      updateBlock(id, { content: '', type: 'paragraph', indent: 0 });
      return;
    }
    const idx = blocks.findIndex((b) => b.id === id);
    const updated = blocks.filter((b) => b.id !== id);
    commitChange(updated);
    if (activeBlockId === id) {
      const nextActive = updated[Math.max(0, idx - 1)] || updated[0];
      if (nextActive) {
        setActiveBlockId(nextActive.id);
        setTimeout(() => {
          const el = editableRefs.current.get(nextActive.id);
          if (el) el.focus();
        }, 50);
      }
    }
  };

  // Duplicate block
  const duplicateBlock = (id: string) => {
    const target = blocks.find((b) => b.id === id);
    if (!target) return;
    const duplicated: EditorBlock = {
      ...target,
      id: `blk-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    };
    const idx = blocks.findIndex((b) => b.id === id);
    const next = [...blocks];
    next.splice(idx + 1, 0, duplicated);
    commitChange(next);
    setActiveBlockId(duplicated.id);
    showToast('Block duplicated.');
  };

  // Indent
  const handleIndent = (increase: boolean) => {
    const target = blocks.find((b) => b.id === activeBlockId);
    if (!target) return;
    const current = target.indent || 0;
    const next = increase ? Math.min(current + 3, 3) : Math.max(current - 1, 0);
    updateBlock(target.id, { indent: next });
  };

  // Align
  const handleAlign = (alignment: 'left' | 'center' | 'right' | 'justify') => {
    const target = blocks.find((b) => b.id === activeBlockId);
    if (!target) return;
    updateBlock(target.id, { align: alignment });
  };

  // True Rich-Text document formatting using document.execCommand on active selection
  // This produces genuine <b>, <i>, <u> elements without visible Markdown asterisks!
  const executeFormattingCommand = (cmd: string, val: string = '') => {
    const activeEl = editableRefs.current.get(activeBlockId);
    if (activeEl) {
      activeEl.focus();
    }
    document.execCommand(cmd, false, val);

    if (activeEl && 'innerHTML' in activeEl) {
      updateBlock(activeBlockId, { content: (activeEl as HTMLDivElement).innerHTML });
    }
  };

  // Insert or edit hyperlink
  const handleInsertLink = () => {
    const url = prompt('Enter URL for hyperlink:', 'https://');
    if (url) {
      executeFormattingCommand('createLink', url);
    }
  };

  // Paste plain text (Ctrl+Shift+V or standard sanitize)
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>, blockId: string) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
    const activeEl = editableRefs.current.get(blockId);
    if (activeEl && 'innerHTML' in activeEl) {
      updateBlock(blockId, { content: (activeEl as HTMLDivElement).innerHTML });
    }
  };

  // Keyboard shortcut listener on editor container
  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const modifier = isMac ? e.metaKey : e.ctrlKey;

    if (modifier) {
      const key = e.key.toLowerCase();

      // Undo: Ctrl+Z
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Redo: Ctrl+Y or Ctrl+Shift+Z
      if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Bold: Ctrl+B
      if (key === 'b') {
        e.preventDefault();
        executeFormattingCommand('bold');
        return;
      }

      // Italic: Ctrl+I
      if (key === 'i') {
        e.preventDefault();
        executeFormattingCommand('italic');
        return;
      }

      // Underline: Ctrl+U
      if (key === 'u') {
        e.preventDefault();
        executeFormattingCommand('underline');
        return;
      }

      // Strikethrough: Ctrl+Shift+X
      if (key === 'x' && e.shiftKey) {
        e.preventDefault();
        executeFormattingCommand('strikeThrough');
        return;
      }

      // Hyperlink: Ctrl+K
      if (key === 'k') {
        e.preventDefault();
        handleInsertLink();
        return;
      }

      // Numbered list: Ctrl+Shift+7
      if (e.key === '7' && e.shiftKey) {
        e.preventDefault();
        if (activeBlockId) updateBlock(activeBlockId, { type: 'numbered' });
        return;
      }

      // Bullet list: Ctrl+Shift+8
      if (e.key === '8' && e.shiftKey) {
        e.preventDefault();
        if (activeBlockId) updateBlock(activeBlockId, { type: 'bullet' });
        return;
      }

      // Headings: Ctrl+Alt+1, 2, 3
      if (e.altKey && e.key === '1') {
        e.preventDefault();
        if (activeBlockId) updateBlock(activeBlockId, { type: 'h1' });
        return;
      }
      if (e.altKey && e.key === '2') {
        e.preventDefault();
        if (activeBlockId) updateBlock(activeBlockId, { type: 'h2' });
        return;
      }
      if (e.altKey && e.key === '3') {
        e.preventDefault();
        if (activeBlockId) updateBlock(activeBlockId, { type: 'h3' });
        return;
      }
    }
  };

  // Keyboard navigation on individual blocks (Enter, Backspace, Tab)
  const handleBlockKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    block: EditorBlock,
    index: number
  ) => {
    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'code') {
      e.preventDefault();
      const nextType =
        block.type === 'bullet' || block.type === 'numbered' || block.type === 'todo'
          ? block.type
          : 'paragraph';
      addBlock(nextType, block.id, '');
    } else if (
      e.key === 'Backspace' &&
      (block.content === '' || block.content === '<br>') &&
      blocks.length > 1
    ) {
      e.preventDefault();
      removeBlock(block.id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        handleIndent(false);
      } else {
        handleIndent(true);
      }
    }
  };

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedBlockId(id);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (id !== draggedBlockId) {
      setDropTargetBlockId(id);
      const rect = e.currentTarget.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      setDropPosition(e.clientY < midY ? 'above' : 'below');
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedBlockId || draggedBlockId === targetId) {
      setDraggedBlockId(null);
      setDropTargetBlockId(null);
      return;
    }

    const fromIdx = blocks.findIndex((b) => b.id === draggedBlockId);
    let toIdx = blocks.findIndex((b) => b.id === targetId);

    if (fromIdx === -1 || toIdx === -1) return;

    const updated = [...blocks];
    const [moved] = updated.splice(fromIdx, 1);

    toIdx = updated.findIndex((b) => b.id === targetId);
    if (dropPosition === 'below') {
      updated.splice(toIdx + 1, 0, moved);
    } else {
      updated.splice(toIdx, 0, moved);
    }

    commitChange(updated);
    setActiveBlockId(moved.id);
    setDraggedBlockId(null);
    setDropTargetBlockId(null);
    showToast('Block reordered.');
  };

  return (
    <div
      onKeyDown={handleContainerKeyDown}
      className="w-full border border-slate-200/90 rounded-2xl bg-white shadow-2xs overflow-hidden flex flex-col font-sans transition-all"
    >
      {/* 1. MS Word-like Formatting Toolbar */}
      <div className="p-2 bg-slate-50 border-b border-slate-200/80 flex items-center gap-1.5 flex-wrap text-slate-700 text-xs select-none">
        {/* Undo / Redo */}
        <button
          type="button"
          onClick={handleUndo}
          disabled={historyIndex <= 0}
          className={`p-1.5 rounded transition-colors ${
            historyIndex > 0
              ? 'hover:bg-white text-slate-700 hover:text-slate-900 cursor-pointer'
              : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={historyIndex >= history.length - 1}
          className={`p-1.5 rounded transition-colors ${
            historyIndex < history.length - 1
              ? 'hover:bg-white text-slate-700 hover:text-slate-900 cursor-pointer'
              : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Font Family selector */}
        <select
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-medium focus:outline-hidden"
          title="Font Family"
        >
          <option value="Inter">Inter</option>
          <option value="Segoe UI">Segoe UI</option>
          <option value="Arial">Arial</option>
          <option value="Times New Roman">Times New Roman</option>
          <option value="Courier New">Monospace</option>
        </select>

        {/* Font Size selector */}
        <div className="flex items-center gap-0.5 bg-white border border-slate-200 rounded-lg px-1">
          <select
            value={fontSize}
            onChange={(e) => {
              setFontSize(e.target.value);
              if (activeBlockId) updateBlock(activeBlockId, { fontSize: e.target.value });
            }}
            className="py-1 bg-transparent text-xs text-slate-800 font-medium focus:outline-hidden pr-1"
            title="Font Size"
          >
            <option value="12px">12</option>
            <option value="14px">14</option>
            <option value="16px">16</option>
            <option value="18px">18</option>
            <option value="20px">20</option>
            <option value="24px">24</option>
            <option value="28px">28</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const currentNum = parseInt(fontSize) || 14;
              const next = `${Math.min(36, currentNum + 2)}px`;
              setFontSize(next);
              if (activeBlockId) updateBlock(activeBlockId, { fontSize: next });
            }}
            className="px-1 text-[11px] font-bold hover:bg-slate-100 rounded text-slate-600 cursor-pointer"
            title="Increase Font Size"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => {
              const currentNum = parseInt(fontSize) || 14;
              const next = `${Math.max(10, currentNum - 2)}px`;
              setFontSize(next);
              if (activeBlockId) updateBlock(activeBlockId, { fontSize: next });
            }}
            className="px-1 text-[11px] font-bold hover:bg-slate-100 rounded text-slate-600 cursor-pointer"
            title="Decrease Font Size"
          >
            A-
          </button>
        </div>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* True Rich-Text Formatting Buttons (No literal markdown asterisks) */}
        <button
          type="button"
          onClick={() => executeFormattingCommand('bold')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 font-bold transition-colors cursor-pointer"
          title="Bold (Ctrl+B)"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => executeFormattingCommand('italic')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 italic transition-colors cursor-pointer"
          title="Italic (Ctrl+I)"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => executeFormattingCommand('underline')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 underline transition-colors cursor-pointer"
          title="Underline (Ctrl+U)"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => executeFormattingCommand('strikeThrough')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 line-through transition-colors cursor-pointer"
          title="Strikethrough (Ctrl+Shift+X)"
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>

        {/* Text Color */}
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
          <label className="text-[10px] font-bold text-slate-500 cursor-pointer flex items-center gap-1">
            <span>A</span>
            <input
              type="color"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                executeFormattingCommand('foreColor', e.target.value);
                if (activeBlockId) updateBlock(activeBlockId, { color: e.target.value });
              }}
              className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
              title="Text Color"
            />
          </label>
        </div>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Alignment */}
        <button
          type="button"
          onClick={() => handleAlign('left')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Align Left"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleAlign('center')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Align Center"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleAlign('right')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Align Right"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleAlign('justify')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Justify"
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Lists & Indentation */}
        <button
          type="button"
          onClick={() => {
            const target = blocks.find((b) => b.id === activeBlockId);
            if (!target) return;
            updateBlock(target.id, {
              type: target.type === 'bullet' ? 'paragraph' : 'bullet',
            });
          }}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Bullet List (Ctrl+Shift+8)"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            const target = blocks.find((b) => b.id === activeBlockId);
            if (!target) return;
            updateBlock(target.id, {
              type: target.type === 'numbered' ? 'paragraph' : 'numbered',
            });
          }}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Numbered List (Ctrl+Shift+7)"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleIndent(false)}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Decrease Indent (Shift+Tab)"
        >
          <Outdent className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleIndent(true)}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Increase Indent (Tab)"
        >
          <Indent className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Insert Hyperlink, Code, Image, Divider */}
        <button
          type="button"
          onClick={handleInsertLink}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Link (Ctrl+K)"
        >
          <Link className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => addBlock('code', activeBlockId, '# Meteorological calculation script\n')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Code Block"
        >
          <Code className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            const url = prompt('Enter image / diagram URL:');
            if (url) addBlock('image', activeBlockId, url);
          }}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Image"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => addBlock('divider', activeBlockId, '')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Divider"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        {/* Top Notion Add Block dropdown */}
        <div className="relative ml-auto">
          <button
            type="button"
            onClick={() => setIsBlockMenuOpen(!isBlockMenuOpen)}
            className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
          >
            <Plus className="w-3 h-3" />
            <span>Add Block</span>
            <ChevronDown className="w-3 h-3" />
          </button>

          {isBlockMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50 text-xs animate-in fade-in zoom-in-95">
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Basic Blocks
              </div>
              <button
                type="button"
                onClick={() => addBlock('paragraph', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Type className="w-3.5 h-3.5 text-slate-500" />
                <span>Text Paragraph</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h1', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Heading1 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 1 (Ctrl+Alt+1)</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h2', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Heading2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 2 (Ctrl+Alt+2)</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h3', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Heading3 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 3 (Ctrl+Alt+3)</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('bullet', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <List className="w-3.5 h-3.5 text-slate-500" />
                <span>Bulleted List</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('numbered', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5 text-slate-500" />
                <span>Numbered List</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('todo', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>To-do Task</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('quote', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Quote className="w-3.5 h-3.5 text-amber-600" />
                <span>Callout Quote</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('code', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Code className="w-3.5 h-3.5 text-indigo-600" />
                <span>Code Block</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('divider', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5 text-slate-400" />
                <span>Divider</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Notion-style Row-Based Draggable Editable Content Area */}
      <div
        className="p-5 space-y-2 min-h-[340px] max-h-[640px] overflow-y-auto bg-white"
        style={{ fontFamily }}
      >
        {blocks.map((block, idx) => {
          const isActive = block.id === activeBlockId;
          const isDragging = block.id === draggedBlockId;
          const isDropTarget = block.id === dropTargetBlockId;

          const indentClass =
            block.indent === 1
              ? 'ml-6'
              : block.indent === 2
              ? 'ml-12'
              : block.indent === 3
              ? 'ml-18'
              : 'ml-0';

          return (
            <div
              key={block.id}
              onClick={() => setActiveBlockId(block.id)}
              onDragOver={(e) => handleDragOver(e, block.id)}
              onDrop={(e) => handleDrop(e, block.id)}
              className={`group relative flex items-start gap-2 p-1.5 rounded-xl transition-all ${
                isActive ? 'bg-blue-50/30 ring-1 ring-blue-300/50' : 'hover:bg-slate-50/80'
              } ${isDragging ? 'opacity-40 border border-dashed border-blue-400' : ''} ${
                isDropTarget && dropPosition === 'above' ? 'border-t-2 border-blue-600' : ''
              } ${
                isDropTarget && dropPosition === 'below' ? 'border-b-2 border-blue-600' : ''
              } ${indentClass}`}
            >
              {/* Left Notion Action & Drag Handle */}
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 pt-1 text-slate-400 select-none transition-opacity">
                {/* Drag Handle */}
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, block.id)}
                  className="p-0.5 hover:text-slate-700 cursor-grab active:cursor-grabbing rounded hover:bg-slate-200/60"
                  title="Drag to reorder block"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </div>

                {/* Block-specific Plus Button: MUST insert the SAME block type directly below */}
                <button
                  type="button"
                  onClick={() => handleBlockSpecificPlus(block)}
                  className="hover:text-blue-600 p-0.5 rounded hover:bg-blue-50 cursor-pointer"
                  title={`Add new ${block.type} below`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>

                {/* Duplicate Block */}
                <button
                  type="button"
                  onClick={() => duplicateBlock(block.id)}
                  className="hover:text-slate-700 p-0.5 rounded hover:bg-slate-100 cursor-pointer"
                  title="Duplicate block"
                >
                  <Copy className="w-3 h-3" />
                </button>

                {/* Delete Block */}
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  className="hover:text-rose-600 p-0.5 rounded hover:bg-rose-50 cursor-pointer"
                  title="Delete block"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* Block Content Area: Real contentEditable element without markdown markers */}
              <div className="flex-1 min-w-0">
                {block.type === 'h1' && (
                  <div
                    ref={(el) => {
                      if (el) editableRefs.current.set(block.id, el);
                    }}
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                    onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                    onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                    onPaste={(e) => handlePaste(e, block.id)}
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#0f172a',
                    }}
                    className="w-full font-bold text-2xl text-slate-900 border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['Heading_1...'] empty:before:text-slate-300 leading-tight"
                  />
                )}

                {block.type === 'h2' && (
                  <div
                    ref={(el) => {
                      if (el) editableRefs.current.set(block.id, el);
                    }}
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                    onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                    onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                    onPaste={(e) => handlePaste(e, block.id)}
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#1e293b',
                    }}
                    className="w-full font-bold text-xl text-slate-900 border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['Heading_2...'] empty:before:text-slate-300 leading-tight"
                  />
                )}

                {block.type === 'h3' && (
                  <div
                    ref={(el) => {
                      if (el) editableRefs.current.set(block.id, el);
                    }}
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                    onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                    onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                    onPaste={(e) => handlePaste(e, block.id)}
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#334155',
                    }}
                    className="w-full font-semibold text-lg text-slate-800 border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['Heading_3...'] empty:before:text-slate-300 leading-snug"
                  />
                )}

                {block.type === 'paragraph' && (
                  <div
                    ref={(el) => {
                      if (el) editableRefs.current.set(block.id, el);
                    }}
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                    onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                    onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                    onPaste={(e) => handlePaste(e, block.id)}
                    style={{
                      fontSize: block.fontSize || fontSize,
                      textAlign: block.align || 'left',
                      color: block.color || '#334155',
                    }}
                    className="w-full text-slate-700 leading-relaxed border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-300"
                    data-placeholder={placeholder}
                  />
                )}

                {block.type === 'bullet' && (
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-bold select-none">•</span>
                    <div
                      ref={(el) => {
                        if (el) editableRefs.current.set(block.id, el);
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                      onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                      onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                      onPaste={(e) => handlePaste(e, block.id)}
                      style={{
                        fontSize: block.fontSize || fontSize,
                        textAlign: block.align || 'left',
                        color: block.color || '#334155',
                      }}
                      className="w-full border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['List_item...'] empty:before:text-slate-300 text-slate-700"
                    />
                  </div>
                )}

                {block.type === 'numbered' && (
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-semibold select-none text-xs pt-0.5">
                      {idx + 1}.
                    </span>
                    <div
                      ref={(el) => {
                        if (el) editableRefs.current.set(block.id, el);
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                      onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                      onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                      onPaste={(e) => handlePaste(e, block.id)}
                      style={{
                        fontSize: block.fontSize || fontSize,
                        textAlign: block.align || 'left',
                        color: block.color || '#334155',
                      }}
                      className="w-full border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['Numbered_item...'] empty:before:text-slate-300 text-slate-700"
                    />
                  </div>
                )}

                {block.type === 'todo' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={block.checked || false}
                      onChange={(e) => updateBlock(block.id, { checked: e.target.checked })}
                      className="rounded text-blue-600 focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                    />
                    <div
                      ref={(el) => {
                        if (el) editableRefs.current.set(block.id, el);
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                      onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                      onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                      onPaste={(e) => handlePaste(e, block.id)}
                      className={`w-full border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['To-do_task...'] empty:before:text-slate-300 ${
                        block.checked ? 'line-through text-slate-400' : 'text-slate-700'
                      }`}
                    />
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="border-l-4 border-amber-400 pl-3 py-1 bg-amber-50/50 rounded-r-lg">
                    <div
                      ref={(el) => {
                        if (el) editableRefs.current.set(block.id, el);
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      dangerouslySetInnerHTML={{ __html: sanitizeLegacyContent(block.content) }}
                      onBlur={(e) => updateBlock(block.id, { content: e.currentTarget.innerHTML })}
                      onKeyDown={(e) => handleBlockKeyDown(e, block, idx)}
                      onPaste={(e) => handlePaste(e, block.id)}
                      className="w-full text-slate-700 italic border-0 p-0 focus:outline-hidden focus:ring-0 empty:before:content-['Key_quote_or_operational_caution...'] empty:before:text-slate-300 text-xs"
                    />
                  </div>
                )}

                {block.type === 'code' && (
                  <div className="rounded-xl bg-slate-900 text-slate-100 p-3.5 font-mono text-xs space-y-2 shadow-inner">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5 select-none">
                      <span className="flex items-center gap-1.5 font-sans">
                        <Code className="w-3.5 h-3.5 text-blue-400" />
                        <span>Code Script</span>
                      </span>
                      <select
                        value={block.language || 'python'}
                        onChange={(e) => updateBlock(block.id, { language: e.target.value })}
                        className="bg-slate-800 border-0 rounded text-[10px] text-slate-200 px-2 py-0.5"
                      >
                        <option value="python">Python</option>
                        <option value="bash">Bash / Shell</option>
                        <option value="r">R Script</option>
                        <option value="javascript">JavaScript</option>
                      </select>
                    </div>
                    <textarea
                      ref={(el) => {
                        if (el) editableRefs.current.set(block.id, el);
                      }}
                      rows={4}
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      placeholder="# Write or paste code snippet here..."
                      className="w-full bg-transparent text-emerald-300 font-mono text-xs focus:outline-hidden resize-y leading-relaxed border-0 p-0"
                    />
                  </div>
                )}

                {block.type === 'link' && (
                  <div className="p-2.5 bg-blue-50/70 border border-blue-200/90 rounded-xl flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link className="w-4 h-4 text-blue-600 shrink-0" />
                      <a
                        href={block.url || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 font-semibold hover:underline truncate"
                      >
                        {block.linkText || block.content || block.url || 'Reference Link'}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newUrl = prompt('Update URL:', block.url || '');
                        if (newUrl) updateBlock(block.id, { url: newUrl });
                      }}
                      className="text-blue-600 hover:text-blue-800 text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      Edit URL
                    </button>
                  </div>
                )}

                {block.type === 'image' && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1.5 font-medium">
                        <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                        <span>Embedded Figure / Satellite Diagram</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const url = prompt('Update Image URL:', block.content);
                          if (url) updateBlock(block.id, { content: url });
                        }}
                        className="text-blue-600 hover:underline text-[11px] cursor-pointer"
                      >
                        Change Image
                      </button>
                    </div>
                    {block.content ? (
                      <img
                        src={block.content}
                        alt="Lesson Diagram"
                        className="max-h-64 rounded-lg object-contain bg-slate-100 border border-slate-200"
                        onError={(e) => {
                          (e.target as any).src =
                            'https://images.unsplash.com/photo-1527482797697-8795b05a13fe?w=800&auto=format&fit=crop&q=80';
                        }}
                      />
                    ) : (
                      <div className="h-32 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 text-xs">
                        No image URL provided
                      </div>
                    )}
                  </div>
                )}

                {block.type === 'divider' && (
                  <div className="py-2">
                    <hr className="border-t border-slate-200" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
