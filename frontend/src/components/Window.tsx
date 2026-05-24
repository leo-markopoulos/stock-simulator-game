import { ReactNode, useEffect, useRef } from 'react';

export interface WinState {
  id: string;
  title: string;
  x: number; y: number; w: number; h: number;
  z: number;
  visible: boolean;
  maximized: boolean;
  savedRect?: { x: number; y: number; w: number; h: number };
}

interface Props {
  state: WinState;
  onChange: (next: Partial<WinState>) => void;
  onFocus: () => void;
  onClose: () => void;
  onToggleMax: () => void;
  bounds: { w: number; h: number };
  children: ReactNode;
}

const MIN_W = 220;
const MIN_H = 140;

export default function Window({
  state, onChange, onFocus, onClose, onToggleMax, bounds, children,
}: Props) {
  const dragRef = useRef<{ mode: 'move' | 'resize'; sx: number; sy: number;
                           ox: number; oy: number; ow: number; oh: number } | null>(null);

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const d = dragRef.current; if (!d) return;
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (d.mode === 'move') {
        let nx = d.ox + dx, ny = d.oy + dy;
        nx = Math.max(0, Math.min(bounds.w - 80, nx));
        ny = Math.max(30, Math.min(bounds.h - 30, ny));
        onChange({ x: nx, y: ny });
      } else {
        const nw = Math.max(MIN_W, d.ow + dx);
        const nh = Math.max(MIN_H, d.oh + dy);
        onChange({ w: nw, h: nh });
      }
    }
    function onUp() {
      dragRef.current = null;
      document.body.style.userSelect = '';
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [bounds, onChange]);

  function startDrag(e: React.PointerEvent, mode: 'move' | 'resize') {
    if (state.maximized && mode === 'move') return;
    onFocus();
    dragRef.current = {
      mode,
      sx: e.clientX, sy: e.clientY,
      ox: state.x, oy: state.y, ow: state.w, oh: state.h,
    };
    document.body.style.userSelect = 'none';
  }

  if (!state.visible) return null;

  const style: React.CSSProperties = state.maximized
    ? { left: 0, top: 30, width: bounds.w, height: bounds.h - 30, zIndex: state.z }
    : { left: state.x, top: state.y, width: state.w, height: state.h, zIndex: state.z };

  return (
    <div className="win" style={style} onMouseDown={onFocus}>
      <div className="win-h" onPointerDown={e => startDrag(e, 'move')}
           onDoubleClick={onToggleMax}>
        <span className="win-title">{state.title}</span>
        <div className="win-btns">
          <button title="Hide" onClick={onClose}>—</button>
          <button title="Maximize" onClick={onToggleMax}>
            {state.maximized ? '❐' : '□'}
          </button>
          <button className="x" title="Close" onClick={onClose}>×</button>
        </div>
      </div>
      <div className="win-b">{children}</div>
      {!state.maximized && (
        <div className="win-resize" onPointerDown={e => startDrag(e, 'resize')} />
      )}
    </div>
  );
}
