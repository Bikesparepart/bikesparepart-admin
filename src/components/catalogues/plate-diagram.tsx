'use client';

import { ImageOff } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Hotspot } from '@/types/api';

/**
 * A plate diagram with its numbered call-outs. In edit mode, clicking the
 * drawing places the selected figure; pins can be dragged, and a click on a
 * pin selects it (Delete / Backspace removes it).
 */
export function PlateDiagram({
  src,
  hotspots,
  width,
  height,
  highlight,
  onPinClick,
  editable,
  placeFig,
  onChange,
  className,
}: {
  src: string | null;
  hotspots: Hotspot[];
  width?: number | null;
  height?: number | null;
  highlight?: string | null;
  onPinClick?: (figNo: string) => void;
  editable?: boolean;
  /** Figure placed by a click on the drawing (edit mode). */
  placeFig?: string | null;
  onChange?: (hotspots: Hotspot[]) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const point = (event: React.PointerEvent | React.MouseEvent) => {
    const rect = box.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10_000) / 10_000;
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  };

  if (!src) {
    return (
      <div className={cn('flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 text-sm text-muted-foreground', className)}>
        <ImageOff className="size-6" />
        No diagram
      </div>
    );
  }

  return (
    <div
      ref={box}
      tabIndex={editable ? 0 : undefined}
      onKeyDown={(e) => {
        if (!editable || selected === null) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          onChange?.(hotspots.filter((_, i) => i !== selected));
          setSelected(null);
        }
      }}
      onClick={(e) => {
        if (!editable || !placeFig || e.target !== e.currentTarget.querySelector('img')) return;
        onChange?.([...hotspots, { figNo: placeFig, ...point(e) }]);
      }}
      onPointerMove={(e) => {
        if (dragging === null) return;
        const p = point(e);
        onChange?.(hotspots.map((h, i) => (i === dragging ? { ...h, ...p } : h)));
      }}
      onPointerUp={() => setDragging(null)}
      onPointerLeave={() => setDragging(null)}
      className={cn('relative w-full overflow-hidden rounded-lg border bg-white outline-none select-none', editable && placeFig ? 'cursor-crosshair' : '', className)}
      style={width && height ? { aspectRatio: `${width} / ${height}` } : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, shown as is */}
      <img src={src} alt="" draggable={false} className="block size-full object-contain" />
      {hotspots.map((h, i) => {
        const active = highlight === h.figNo || selected === i;
        return (
          <button
            key={`${h.figNo}-${i}`}
            type="button"
            onPointerDown={(e) => {
              if (!editable) return;
              e.stopPropagation();
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              setSelected(i);
              setDragging(i);
            }}
            onClick={(e) => {
              e.stopPropagation();
              onPinClick?.(h.figNo);
            }}
            title={`Figure ${h.figNo}`}
            style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%` }}
            className={cn(
              'absolute grid min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 px-1 text-[11px] leading-5 font-bold shadow-sm transition-transform',
              active ? 'z-10 scale-125 border-slate-950 bg-amber-300 text-slate-950' : 'border-amber-400 bg-amber-300/90 text-slate-950 hover:scale-110',
              editable && 'cursor-grab active:cursor-grabbing',
            )}
          >
            {h.figNo}
          </button>
        );
      })}
    </div>
  );
}
