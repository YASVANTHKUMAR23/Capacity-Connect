import React, { useState, useRef, useEffect } from 'react';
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
  Table as TableIcon,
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
  content: string;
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
}

export const BlockRichEditor: React.FC<BlockRichEditorProps> = ({
  blocks,
  onChange,
  showToast,
}) => {
  const [activeBlockId, setActiveBlockId] = useState<string>(blocks[0]?.id || '');
  const [fontSize, setFontSize] = useState<string>('14px');
  const [fontFamily, setFontFamily] = useState<string>('Inter');
  const [textColor, setTextColor] = useState<string>('#1e293b');
  const [highlightColor, setHighlightColor] = useState<string>('transparent');
  const [isBlockMenuOpen, setIsBlockMenuOpen] = useState<boolean>(false);
  const activeInputRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

  // Sync active block fallback
  useEffect(() => {
    if (!blocks.some((b) => b.id === activeBlockId) && blocks.length > 0) {
      setActiveBlockId(blocks[0].id);
    }
  }, [blocks, activeBlockId]);

  const updateBlock = (id: string, updates: Partial<EditorBlock>) => {
    const updated = blocks.map((b) => (b.id === id ? { ...b, ...updates } : b));
    onChange(updated);
  };

  const addBlock = (
    type: EditorBlock['type'] = 'paragraph',
    afterId?: string,
    initialContent: string = ''
  ) => {
    const newBlock: EditorBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      content: initialContent,
      indent: 0,
      align: 'left',
      fontSize,
      language: type === 'code' ? 'python' : undefined,
    };

    if (!afterId) {
      onChange([...blocks, newBlock]);
    } else {
      const idx = blocks.findIndex((b) => b.id === afterId);
      if (idx === -1) {
        onChange([...blocks, newBlock]);
      } else {
        const next = [...blocks];
        next.splice(idx + 1, 0, newBlock);
        onChange(next);
      }
    }
    setActiveBlockId(newBlock.id);
    setIsBlockMenuOpen(false);
  };

  const removeBlock = (id: string) => {
    if (blocks.length <= 1) {
      // keep at least one block
      updateBlock(id, { content: '', type: 'paragraph', indent: 0 });
      return;
    }
    const idx = blocks.findIndex((b) => b.id === id);
    const updated = blocks.filter((b) => b.id !== id);
    onChange(updated);
    if (activeBlockId === id) {
      const nextActive = updated[Math.max(0, idx - 1)] || updated[0];
      if (nextActive) setActiveBlockId(nextActive.id);
    }
  };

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
    onChange(next);
    setActiveBlockId(duplicated.id);
    showToast('Block duplicated.');
  };

  // Keyboard navigation & Enter/Backspace block flow
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>,
    block: EditorBlock,
    index: number
  ) => {
    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'code') {
      e.preventDefault();
      addBlock('paragraph', block.id);
    } else if (e.key === 'Backspace' && block.content === '' && blocks.length > 1) {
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

  // Text formatting on active text range or block
  const applyInlineFormat = (tagStart: string, tagEnd: string) => {
    const target = blocks.find((b) => b.id === activeBlockId);
    if (!target) return;

    if (activeInputRef.current) {
      const el = activeInputRef.current;
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      const selected = target.content.substring(start, end);
      if (selected) {
        const replacement = `${tagStart}${selected}${tagEnd}`;
        const newContent =
          target.content.substring(0, start) + replacement + target.content.substring(end);
        updateBlock(target.id, { content: newContent });
        return;
      }
    }

    // fallback: apply to block content
    if (target.content) {
      updateBlock(target.id, { content: `${tagStart}${target.content}${tagEnd}` });
    }
  };

  const handleIndent = (increase: boolean) => {
    const target = blocks.find((b) => b.id === activeBlockId);
    if (!target) return;
    const current = target.indent || 0;
    const next = increase ? Math.min(current + 1, 3) : Math.max(current - 1, 0);
    updateBlock(target.id, { indent: next });
  };

  const handleAlign = (alignment: 'left' | 'center' | 'right' | 'justify') => {
    const target = blocks.find((b) => b.id === activeBlockId);
    if (!target) return;
    updateBlock(target.id, { align: alignment });
  };

  return (
    <div className="w-full border border-slate-200/90 rounded-xl bg-white shadow-2xs overflow-hidden flex flex-col font-sans">
      {/* 1. MS Word-like Formatting Toolbar */}
      <div className="p-2 bg-slate-50 border-b border-slate-200/80 flex items-center gap-1.5 flex-wrap text-slate-700 text-xs select-none">
        {/* Font Family selector */}
        <select
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          className="px-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-800 font-medium focus:outline-hidden"
          title="Font Family"
        >
          <option value="Inter">Inter</option>
          <option value="Segoe UI">Segoe UI</option>
          <option value="Arial">Arial</option>
          <option value="Times New Roman">Times New Roman</option>
          <option value="Courier New">Monospace</option>
        </select>

        {/* Font Size selector */}
        <div className="flex items-center gap-0.5 bg-white border border-slate-200 rounded px-1">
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
            className="px-1 text-[11px] font-bold hover:bg-slate-100 rounded text-slate-600"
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
            className="px-1 text-[11px] font-bold hover:bg-slate-100 rounded text-slate-600"
            title="Decrease Font Size"
          >
            A-
          </button>
        </div>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Basic Text Formatting */}
        <button
          type="button"
          onClick={() => applyInlineFormat('**', '**')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 font-bold transition-colors cursor-pointer"
          title="Bold (Ctrl+B)"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyInlineFormat('*', '*')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 italic transition-colors cursor-pointer"
          title="Italic (Ctrl+I)"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyInlineFormat('<u>', '</u>')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 underline transition-colors cursor-pointer"
          title="Underline (Ctrl+U)"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyInlineFormat('~~', '~~')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 line-through transition-colors cursor-pointer"
          title="Strikethrough"
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>

        {/* Text Color & Highlight */}
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded px-1.5 py-0.5">
          <label className="text-[10px] font-bold text-slate-500 cursor-pointer flex items-center gap-1">
            <span>A</span>
            <input
              type="color"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                if (activeBlockId) updateBlock(activeBlockId, { color: e.target.value });
              }}
              className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
              title="Text Color"
            />
          </label>
        </div>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Paragraph Alignment */}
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
          title="Bullet List"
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
          title="Numbered List"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleIndent(false)}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Decrease Indent"
        >
          <Outdent className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleIndent(true)}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Increase Indent"
        >
          <Indent className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-300 mx-0.5" />

        {/* Insert Elements */}
        <button
          type="button"
          onClick={() => {
            const url = prompt('Enter URL to insert hyperlink:');
            if (url) {
              const text = prompt('Enter link text:', 'Operational Link') || url;
              addBlock('link', activeBlockId, text);
              const last = blocks[blocks.length - 1];
              if (last) updateBlock(last.id, { url, linkText: text });
            }
          }}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Link"
        >
          <Link className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => addBlock('code', activeBlockId, '# Python Meteorological Script\n')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Code Block"
        >
          <Code className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            const url = prompt('Enter diagram/image URL:');
            if (url) addBlock('image', activeBlockId, url);
          }}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Image"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => addBlock('divider', activeBlockId, '---')}
          className="p-1.5 hover:bg-white rounded hover:text-slate-900 transition-colors cursor-pointer"
          title="Insert Divider"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        {/* Notion Block Adder dropdown */}
        <div className="relative ml-auto">
          <button
            type="button"
            onClick={() => setIsBlockMenuOpen(!isBlockMenuOpen)}
            className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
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
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Type className="w-3.5 h-3.5 text-slate-500" />
                <span>Text Paragraph</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h1', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Heading1 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 1</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h2', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Heading2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 2</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('h3', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Heading3 className="w-3.5 h-3.5 text-blue-600" />
                <span>Heading 3</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('bullet', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <List className="w-3.5 h-3.5 text-slate-500" />
                <span>Bulleted List</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('numbered', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <ListOrdered className="w-3.5 h-3.5 text-slate-500" />
                <span>Numbered List</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('todo', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>To-do Task</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('quote', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Quote className="w-3.5 h-3.5 text-amber-600" />
                <span>Callout Quote</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('code', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Code className="w-3.5 h-3.5 text-indigo-600" />
                <span>Code Block</span>
              </button>
              <button
                type="button"
                onClick={() => addBlock('divider', activeBlockId)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
              >
                <Minus className="w-3.5 h-3.5 text-slate-400" />
                <span>Divider</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Notion-style Row-Based Editable Content Area */}
      <div
        className="p-5 space-y-2.5 min-h-[360px] max-h-[640px] overflow-y-auto bg-white"
        style={{ fontFamily }}
      >
        {blocks.map((block, idx) => {
          const isActive = block.id === activeBlockId;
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
              className={`group relative flex items-start gap-2.5 p-1 rounded-lg transition-colors ${
                isActive ? 'bg-blue-50/40 ring-1 ring-blue-400/40' : 'hover:bg-slate-50/80'
              } ${indentClass}`}
            >
              {/* Left Action Handle */}
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 pt-1 text-slate-400">
                <button
                  type="button"
                  onClick={() => addBlock('paragraph', block.id)}
                  className="hover:text-blue-600 p-0.5 rounded cursor-pointer"
                  title="Add block below"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateBlock(block.id)}
                  className="hover:text-slate-700 p-0.5 rounded cursor-pointer"
                  title="Duplicate block"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  className="hover:text-rose-600 p-0.5 rounded cursor-pointer"
                  title="Delete block"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* Block Content by Type */}
              <div className="flex-1 min-w-0">
                {block.type === 'h1' && (
                  <input
                    ref={isActive ? (activeInputRef as any) : undefined}
                    type="text"
                    value={block.content}
                    onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                    onKeyDown={(e) => handleKeyDown(e, block, idx)}
                    placeholder="Heading 1..."
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#0f172a',
                    }}
                    className="w-full font-bold text-2xl text-slate-900 border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent"
                  />
                )}

                {block.type === 'h2' && (
                  <input
                    ref={isActive ? (activeInputRef as any) : undefined}
                    type="text"
                    value={block.content}
                    onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                    onKeyDown={(e) => handleKeyDown(e, block, idx)}
                    placeholder="Heading 2..."
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#1e293b',
                    }}
                    className="w-full font-bold text-xl text-slate-900 border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent"
                  />
                )}

                {block.type === 'h3' && (
                  <input
                    ref={isActive ? (activeInputRef as any) : undefined}
                    type="text"
                    value={block.content}
                    onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                    onKeyDown={(e) => handleKeyDown(e, block, idx)}
                    placeholder="Heading 3..."
                    style={{
                      textAlign: block.align || 'left',
                      color: block.color || '#334155',
                    }}
                    className="w-full font-semibold text-lg text-slate-800 border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent"
                  />
                )}

                {block.type === 'paragraph' && (
                  <textarea
                    ref={isActive ? (activeInputRef as any) : undefined}
                    rows={Math.max(1, Math.ceil(block.content.length / 85))}
                    value={block.content}
                    onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                    onKeyDown={(e) => handleKeyDown(e, block, idx)}
                    placeholder="Type lesson content, press Enter for new line..."
                    style={{
                      fontSize: block.fontSize || fontSize,
                      textAlign: block.align || 'left',
                      color: block.color || '#334155',
                    }}
                    className="w-full text-slate-700 leading-relaxed border-0 p-0 focus:outline-hidden focus:ring-0 resize-none bg-transparent"
                  />
                )}

                {block.type === 'bullet' && (
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-bold select-none">•</span>
                    <input
                      ref={isActive ? (activeInputRef as any) : undefined}
                      type="text"
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      onKeyDown={(e) => handleKeyDown(e, block, idx)}
                      placeholder="List item..."
                      style={{
                        fontSize: block.fontSize || fontSize,
                        textAlign: block.align || 'left',
                        color: block.color || '#334155',
                      }}
                      className="w-full border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent"
                    />
                  </div>
                )}

                {block.type === 'numbered' && (
                  <div className="flex items-start gap-2">
                    <span className="text-slate-400 font-semibold select-none text-xs pt-0.5">
                      {idx + 1}.
                    </span>
                    <input
                      ref={isActive ? (activeInputRef as any) : undefined}
                      type="text"
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      onKeyDown={(e) => handleKeyDown(e, block, idx)}
                      placeholder="Numbered item..."
                      style={{
                        fontSize: block.fontSize || fontSize,
                        textAlign: block.align || 'left',
                        color: block.color || '#334155',
                      }}
                      className="w-full border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent"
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
                    <input
                      ref={isActive ? (activeInputRef as any) : undefined}
                      type="text"
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      onKeyDown={(e) => handleKeyDown(e, block, idx)}
                      placeholder="To-do task..."
                      className={`w-full border-0 p-0 focus:outline-hidden focus:ring-0 bg-transparent ${
                        block.checked ? 'line-through text-slate-400' : 'text-slate-700'
                      }`}
                    />
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="border-l-4 border-amber-400 pl-3 py-1 bg-amber-50/50 rounded-r-lg">
                    <textarea
                      ref={isActive ? (activeInputRef as any) : undefined}
                      rows={2}
                      value={block.content}
                      onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                      onKeyDown={(e) => handleKeyDown(e, block, idx)}
                      placeholder="Key quote or operational caution..."
                      className="w-full text-slate-700 italic border-0 p-0 focus:outline-hidden focus:ring-0 resize-none bg-transparent text-xs"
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
                      ref={isActive ? (activeInputRef as any) : undefined}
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
                        className="text-blue-600 hover:underline text-[11px]"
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
