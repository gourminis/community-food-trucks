import React from 'react';
import { motion } from 'motion/react';
import { GripVertical, ArrowUp, ArrowDown, EyeOff, Sliders } from 'lucide-react';
import { MobileBlockConfig, MobilePageKey } from '../../services/mobileBuilderService';
import { useMobileLayout } from '../../context/MobileLayoutContext';

interface MobileDraggableBlockWrapperProps {
  pageKey: MobilePageKey;
  block: MobileBlockConfig;
  index: number;
  totalBlocks: number;
  interactiveStudioMode?: boolean;
  onDragStartIndex?: (idx: number) => void;
  onDragEnterIndex?: (idx: number) => void;
  onDragEndBlock?: () => void;
  children: React.ReactNode;
}

export const MobileDraggableBlockWrapper: React.FC<MobileDraggableBlockWrapperProps> = ({
  pageKey,
  block,
  index,
  totalBlocks,
  interactiveStudioMode = false,
  onDragStartIndex,
  onDragEnterIndex,
  onDragEndBlock,
  children,
}) => {
  const {
    config,
    selectedBlockId,
    setSelectedBlockId,
    reorderPageBlocks,
    updateBlock,
  } = useMobileLayout();

  if (!block.enabled && !interactiveStudioMode) {
    return null;
  }

  const isSelected = interactiveStudioMode && selectedBlockId === block.id;
  const radius = config.globalPhysics.cardRadiusPx;

  return (
    <motion.section
      layout
      transition={{
        type: 'spring',
        stiffness: config.globalPhysics.springStiffness || 320,
        damping: config.globalPhysics.springDamping || 28,
      }}
      draggable={interactiveStudioMode}
      onDragStart={() => interactiveStudioMode && onDragStartIndex?.(index)}
      onDragOver={(e) => {
        if (interactiveStudioMode) {
          e.preventDefault();
          onDragEnterIndex?.(index);
        }
      }}
      onDragEnd={() => interactiveStudioMode && onDragEndBlock?.()}
      onClick={(e) => {
        if (interactiveStudioMode) {
          e.stopPropagation();
          setSelectedBlockId(block.id);
        }
      }}
      style={{
        borderRadius: `${radius}px`,
        paddingTop: `${block.paddingY}px`,
        paddingBottom: `${block.paddingY}px`,
        fontSize: `${Math.round((block.scaleMultiplier || 1) * 100)}%`,
      }}
      className={`relative transition-shadow ${
        !block.enabled ? 'opacity-40 grayscale border border-dashed border-slate-400' : ''
      } ${
        interactiveStudioMode
          ? isSelected
            ? 'ring-2 ring-amber-500 shadow-lg shadow-amber-500/10 cursor-grab active:cursor-grabbing'
            : 'hover:ring-2 hover:ring-indigo-500/60 cursor-grab active:cursor-grabbing'
          : ''
      }`}
    >
      {/* Interactive Builder Floating Handle Bar */}
      {interactiveStudioMode && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedBlockId(block.id);
          }}
          className={`flex items-center justify-between px-2.5 py-1 mb-2 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider select-none ${
            isSelected
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-900/90 text-slate-200 border border-slate-700'
          }`}
        >
          <div className="flex items-center gap-1.5 truncate">
            <GripVertical className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{block.title}</span>
            <span className="opacity-75">({block.layoutVariant})</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={index === 0}
              onClick={(e) => {
                e.stopPropagation();
                reorderPageBlocks(pageKey, index, index - 1);
              }}
              className="p-1 rounded hover:bg-black/20 disabled:opacity-30 cursor-pointer"
              title="Move Block Up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={index === totalBlocks - 1}
              onClick={(e) => {
                e.stopPropagation();
                reorderPageBlocks(pageKey, index, index + 1);
              }}
              className="p-1 rounded hover:bg-black/20 disabled:opacity-30 cursor-pointer"
              title="Move Block Down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(pageKey, block.id, { enabled: !block.enabled });
              }}
              className="p-1 rounded hover:bg-black/20 cursor-pointer"
              title={block.enabled ? 'Hide Block' : 'Show Block'}
            >
              <EyeOff className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedBlockId(block.id);
              }}
              className="p-1 rounded hover:bg-black/20 cursor-pointer"
              title="Inspect Sliders & Physics"
            >
              <Sliders className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {children}
    </motion.section>
  );
};
