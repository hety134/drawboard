import { useEffect, useMemo, useRef, useState } from 'react';

type Tool = 'pen' | 'eraser';

type Point = { x: number; y: number };
type Stroke = {
  tool: Tool;
  color: string;
  size: number;
  points: Point[];
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function getCanvasPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return { x, y };
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.size;

  if (stroke.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);

  if (pts.length === 1) {
    // dot
    ctx.lineTo(pts[0].x + 0.01, pts[0].y + 0.01);
  } else {
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      ctx.lineTo(p.x, p.y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function redrawAll(ctx: CanvasRenderingContext2D, strokes: Stroke[]) {
  const canvas = ctx.canvas;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const s of strokes) drawStroke(ctx, s);
}

function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DrawBoard(props: {
  tool: Tool;
  color: string;
  size: number;
  exportBackground: 'transparent' | 'white';
}) {
  const { tool, color, size, exportBackground } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

  const strokesRef = useRef<Stroke[]>([]);
  const redoRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [dpr, setDpr] = useState(1);

  const effectiveSize = useMemo(() => clamp(size, 1, 60), [size]);

  function syncButtons() {
    setCanUndo(strokesRef.current.length > 0);
    setCanRedo(redoRef.current.length > 0);
  }

  function ensureHiDpiCanvas() {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !wrap || !ctx) return;

    const cssW = Math.max(1, Math.floor(wrap.clientWidth));
    const cssH = Math.max(1, Math.floor(wrap.clientHeight));
    const nextDpr = window.devicePixelRatio || 1;

    const pxW = Math.floor(cssW * nextDpr);
    const pxH = Math.floor(cssH * nextDpr);

    const sizeChanged = canvas.width !== pxW || canvas.height !== pxH;
    if (!sizeChanged && dpr === nextDpr) return;

    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = pxW;
    canvas.height = pxH;
    setDpr(nextDpr);

    ctx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);
    redrawAll(ctx, strokesRef.current);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;
    ctxRef.current = ctx;
    ensureHiDpiCanvas();
    syncButtons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onResize = () => ensureHiDpiCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dpr]);

  function beginStroke(p: Point) {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const stroke: Stroke = { tool, color, size: effectiveSize, points: [p] };
    activeStrokeRef.current = stroke;
    redoRef.current = [];
    setCanRedo(false);
    setIsDrawing(true);

    drawStroke(ctx, stroke);
  }

  function moveStroke(p: Point) {
    const ctx = ctxRef.current;
    const stroke = activeStrokeRef.current;
    if (!ctx || !stroke) return;
    stroke.points.push(p);
    drawStroke(ctx, stroke);
  }

  function endStroke() {
    const stroke = activeStrokeRef.current;
    const ctx = ctxRef.current;
    if (!stroke || !ctx) {
      activeStrokeRef.current = null;
      setIsDrawing(false);
      return;
    }

    strokesRef.current.push(stroke);
    activeStrokeRef.current = null;
    setIsDrawing(false);
    syncButtons();
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const p = getCanvasPoint(canvas, e.clientX, e.clientY);
    beginStroke(p);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const p = getCanvasPoint(canvas, e.clientX, e.clientY);
    moveStroke(p);
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    endStroke();
  }

  function undo() {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const s = strokesRef.current.pop();
    if (!s) return;
    redoRef.current.push(s);
    redrawAll(ctx, strokesRef.current);
    syncButtons();
  }

  function redo() {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const s = redoRef.current.pop();
    if (!s) return;
    strokesRef.current.push(s);
    redrawAll(ctx, strokesRef.current);
    syncButtons();
  }

  function clearAll() {
    const ctx = ctxRef.current;
    if (!ctx) return;
    strokesRef.current = [];
    redoRef.current = [];
    activeStrokeRef.current = null;
    redrawAll(ctx, strokesRef.current);
    syncButtons();
  }

  async function exportPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cssW = Math.max(1, Math.floor(canvas.getBoundingClientRect().width));
    const cssH = Math.max(1, Math.floor(canvas.getBoundingClientRect().height));
    const pixelRatio = window.devicePixelRatio || 1;

    // Our canvas stores pixels in device pixels but uses a dpr transform.
    // To export crisp images, render into an offscreen canvas in device pixels.
    const out = document.createElement('canvas');
    out.width = Math.floor(cssW * pixelRatio);
    out.height = Math.floor(cssH * pixelRatio);
    const outCtx = out.getContext('2d');
    if (!outCtx) return;

    if (exportBackground === 'white') {
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, out.width, out.height);
    }

    outCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    redrawAll(outCtx, strokesRef.current);

    const blob = await new Promise<Blob | null>((resolve) =>
      out.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return;

    const ts = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const filename = `drawboard_${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}_${pad(
      ts.getHours()
    )}${pad(ts.getMinutes())}${pad(ts.getSeconds())}.png`;
    downloadBlob(blob, filename);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const isMac = navigator.platform.toLowerCase().includes('mac');
    const mod = isMac ? e.metaKey : e.ctrlKey;
    if (!mod) return;

    if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (e.key.toLowerCase() === 'z' && e.shiftKey) {
      e.preventDefault();
      redo();
    } else if (e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  }

  return (
    <div className="board">
      <div className="board__actions">
        <button className="btn" type="button" onClick={undo} disabled={!canUndo}>
          撤销
        </button>
        <button className="btn" type="button" onClick={redo} disabled={!canRedo}>
          重做
        </button>
        <button className="btn" type="button" onClick={clearAll} disabled={!canUndo && !canRedo}>
          清空
        </button>

        <div className="spacer" />

        <button className="btn btn--primary" type="button" onClick={exportPng}>
          导出 PNG
        </button>
      </div>

      <div
        className="board__canvasWrap"
        ref={wrapRef}
        tabIndex={0}
        role="application"
        aria-label="电子黑板画布"
        onKeyDown={onKeyDown}
      >
        <canvas
          className={tool === 'eraser' ? 'canvas canvas--eraser' : 'canvas'}
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <div className="hint">
          支持鼠标/触控笔/触摸。快捷键：Ctrl+Z 撤销，Ctrl+Y 或 Ctrl+Shift+Z 重做。
        </div>
      </div>
    </div>
  );
}
