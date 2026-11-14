import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { Pandal } from '../../types/pandal';
import { PandalDetailCard } from '../PandalCard/PandalDetailCard';

export type BottomSheetSnap = 'peek' | 'half' | 'full';

interface PandalBottomSheetProps {
  pandal: Pandal | null;
  onClose: () => void;
  userDistanceKm?: number | null;
  snap?: BottomSheetSnap;
  onSnapChange?: (snap: BottomSheetSnap) => void;
}

export const PandalBottomSheet: React.FC<PandalBottomSheetProps> = ({
  pandal,
  onClose,
  userDistanceKm,
  snap: externalSnap,
  onSnapChange,
}) => {
  const [internalSnap, setInternalSnap] = useState<BottomSheetSnap>('half');
  const activeSnap = externalSnap || internalSnap;

  const [dragOffset, setDragOffset] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const startYRef = useRef<number>(0);
  const currentYRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  const updateSnap = (newSnap: BottomSheetSnap) => {
    setInternalSnap(newSnap);
    if (onSnapChange) {
      onSnapChange(newSnap);
    }
  };

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Support mobile hardware back button to close the sheet first
  const pandalId = pandal?.id;
  useEffect(() => {
    if (!pandalId) return;

    window.history.pushState({ pandalSheet: true }, '');

    const handlePopState = () => {
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (window.history.state?.pandalSheet) {
        window.history.back();
      }
    };
  }, [pandalId]);

  // Isolate sheet touch and scroll events from Leaflet map beneath
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;

    if (typeof L !== 'undefined' && L.DomEvent) {
      L.DomEvent.disableClickPropagation(el);
      L.DomEvent.disableScrollPropagation(el);
    }
  }, [pandal]);

  if (!pandal) return null;

  // Touch handlers for drag handle and header
  const handleDragStart = (e: React.TouchEvent | React.MouseEvent) => {
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    startYRef.current = clientY;
    currentYRef.current = clientY;
    startTimeRef.current = Date.now();
    setIsDragging(true);
    setDragOffset(0);
  };

  const handleDragMove = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDragging) return;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    currentYRef.current = clientY;
    const deltaY = clientY - startYRef.current;

    // Apply slight resistance when pulling upward past full snap
    if (activeSnap === 'full' && deltaY < 0) {
      setDragOffset(deltaY * 0.3);
    } else {
      setDragOffset(deltaY);
    }
  };

  const handleDragEnd = () => {
    if (!isDragging) return;
    const deltaY = currentYRef.current - startYRef.current;
    const deltaTime = Math.max(Date.now() - startTimeRef.current, 1);
    const velocity = deltaY / deltaTime; // px per ms

    // Downward gestures
    if (velocity > 0.4 || deltaY > 90) {
      if (activeSnap === 'full') {
        updateSnap('half');
      } else if (activeSnap === 'half') {
        updateSnap('peek');
      } else {
        onClose();
      }
    }
    // Upward gestures
    else if (velocity < -0.4 || deltaY < -70) {
      if (activeSnap === 'peek') {
        updateSnap('half');
      } else if (activeSnap === 'half') {
        updateSnap('full');
      }
    }

    setIsDragging(false);
    setDragOffset(0);
  };

  // Content touch handlers: allow pulling down when scrolled to top to collapse
  const handleContentTouchStart = (e: React.TouchEvent) => {
    startYRef.current = e.touches[0].clientY;
    currentYRef.current = e.touches[0].clientY;
    startTimeRef.current = Date.now();
  };

  const handleContentTouchMove = (e: React.TouchEvent) => {
    const clientY = e.touches[0].clientY;
    currentYRef.current = clientY;
    const deltaY = clientY - startYRef.current;

    // If content is at top (scrollTop <= 0) and user drags downwards
    if (contentScrollRef.current && contentScrollRef.current.scrollTop <= 0 && deltaY > 0) {
      setIsDragging(true);
      setDragOffset(deltaY);
    }
  };

  const handleContentTouchEnd = () => {
    if (isDragging) {
      handleDragEnd();
    }
  };

  // Height classes by snap point
  const getSnapHeightClass = () => {
    switch (activeSnap) {
      case 'peek':
        return 'h-[38dvh] min-h-[260px]';
      case 'half':
        return 'h-[64dvh]';
      case 'full':
      default:
        return 'h-[88dvh] max-h-[calc(100dvh-56px)]';
    }
  };

  return (
    <>
      {/* Backdrop (visible on mobile, closes on click) */}
      <div
        className={`fixed inset-0 bg-black/40 backdrop-blur-[2px] z-[1001] transition-opacity duration-300 md:hidden ${
          activeSnap === 'peek' ? 'opacity-25' : 'opacity-100'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Mobile Bottom Sheet (Slide-up from bottom on < md) */}
      <div
        id="mobile-pandal-bottom-sheet"
        ref={sheetRef}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        className={`fixed inset-x-0 bottom-0 z-[1002] flex flex-col md:hidden select-none ${getSnapHeightClass()} ${
          isDragging ? '' : 'transition-all duration-300 ease-out'
        }`}
        style={{
          transform: isDragging
            ? `translateY(${Math.max(dragOffset, activeSnap === 'full' ? 0 : -80)}px)`
            : undefined,
        }}
      >
        {/* Pull Handle / Drag Bar Header */}
        <div
          className="w-full pt-2 pb-1.5 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none shrink-0 bg-white dark:bg-stone-900 rounded-t-3xl border-t border-amber-300/40 dark:border-stone-800 shadow-xs"
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
          onMouseDown={handleDragStart}
          onMouseMove={handleDragMove}
          onMouseUp={handleDragEnd}
          role="button"
          tabIndex={0}
          aria-label="Drag sheet handle"
        >
          <div className="w-12 h-1.5 bg-stone-300 dark:bg-stone-600 rounded-full" />
        </div>

        {/* Card Content Wrapper */}
        <div
          className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-stone-900 shadow-2xl flex flex-col"
          onTouchStart={handleContentTouchStart}
          onTouchMove={handleContentTouchMove}
          onTouchEnd={handleContentTouchEnd}
        >
          <PandalDetailCard
            pandal={pandal}
            onClose={onClose}
            userDistanceKm={userDistanceKm}
            scrollRef={contentScrollRef}
            headerDragProps={{
              onTouchStart: handleDragStart,
              onTouchMove: handleDragMove,
              onTouchEnd: handleDragEnd,
              onMouseDown: handleDragStart,
              onMouseMove: handleDragMove,
              onMouseUp: handleDragEnd,
            }}
          />
        </div>
      </div>

      {/* Desktop Floating Side Drawer / Card (Slide-in from right on >= md) */}
      <div
        id="desktop-pandal-card"
        className="hidden md:flex fixed top-20 right-6 bottom-6 z-[1002] w-96 lg:w-[420px] flex-col animate-in slide-in-from-right duration-300 pointer-events-auto"
      >
        <div className="h-full rounded-2xl shadow-2xl overflow-hidden border border-amber-300/40 bg-white dark:bg-stone-900 ring-1 ring-black/10">
          <PandalDetailCard
            pandal={pandal}
            onClose={onClose}
            userDistanceKm={userDistanceKm}
          />
        </div>
      </div>
    </>
  );
};
