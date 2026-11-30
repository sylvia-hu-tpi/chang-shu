import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  label: string;
  /** 已確認的簽名圖（data URL），由上層保存 */
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

type Pt = { x: number; y: number };
const MAX_BITMAP_W = 2048; // 位圖寬度上限：高 DPR 裝置也不讓簽名圖過大（紀錄存在 localStorage）

// 簽名卡：點擊後跳出簽名視窗，按「確定」才把簽名圖帶回卡片。
export default function SignaturePad({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="signature-pad">
      <div className="signature-pad-header">
        <span className="signature-pad-label">{label}</span>
        <button type="button" className="link-btn" onClick={() => onChange(null)} disabled={!value}>
          重置簽名
        </button>
      </div>
      <button type="button" className="signature-box" onClick={() => setOpen(true)} aria-label={`${label}：點擊簽名`}>
        {value ? (
          <img src={value} alt={`${label}已簽名`} />
        ) : (
          <span className="signature-hint">點擊此處簽名</span>
        )}
      </button>
      {open && (
        <SignatureDialog
          title={label}
          onCancel={() => setOpen(false)}
          onConfirm={(url) => {
            onChange(url);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SignatureDialog({
  title,
  onCancel,
  onConfirm,
}: {
  title: string;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  // 這一筆的觸點：只接受同一個 pointerId 的移動與放開，其他觸點（手掌、第二根手指）忽略，避免畫出直線
  const activePointer = useRef<number | null>(null);
  // 筆跡以 0–1 的比例座標保存：位圖尺寸改變（旋轉、視窗縮放）時可等比重畫，不變形
  const strokes = useRef<Pt[][]>([]);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  // 位圖 = 畫布內容框（不含邊框）的 CSS 尺寸 × devicePixelRatio；寬高同一倍率，筆跡與輸出圖不變形
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (!cssW || !cssH) return;
      const scale = Math.min(window.devicePixelRatio || 1, MAX_BITMAP_W / cssW);
      const w = Math.max(1, Math.round(cssW * scale));
      const h = Math.max(1, Math.round(cssH * scale));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setupPen(ctx: CanvasRenderingContext2D, w: number) {
    ctx.strokeStyle = '#14532d';
    // 筆寬隨位圖寬度等比（原本 1000px 寬用 4px），任何解析度看起來粗細一致
    ctx.lineWidth = (4 * w) / 1000;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function redraw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const { width: w, height: h } = canvas;
    ctx.clearRect(0, 0, w, h);
    setupPen(ctx, w);
    for (const line of strokes.current) {
      if (line.length < 2) continue; // 只點一下沒移動不算筆跡（與即時繪製一致）
      ctx.beginPath();
      ctx.moveTo(line[0].x * w, line[0].y * h);
      for (let i = 1; i < line.length; i++) ctx.lineTo(line[i].x * w, line[i].y * h);
      ctx.stroke();
    }
  }

  // 指標位置換算成比例座標（以畫布內容框為準，扣掉邊框）
  function getPos(e: React.PointerEvent<HTMLCanvasElement>): Pt {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - canvas.clientLeft) / canvas.clientWidth,
      y: (e.clientY - rect.top - canvas.clientTop) / canvas.clientHeight,
    };
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || drawing.current) return; // 非主要觸點、或已有一筆在畫：忽略
    const canvas = canvasRef.current!;
    strokes.current.push([getPos(e)]);
    drawing.current = true;
    activePointer.current = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || e.pointerId !== activePointer.current) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const line = strokes.current[strokes.current.length - 1];
    const prev = line[line.length - 1];
    const p = getPos(e);
    line.push(p);
    const { width: w, height: h } = canvas;
    setupPen(ctx, w);
    ctx.beginPath();
    ctx.moveTo(prev.x * w, prev.y * h);
    ctx.lineTo(p.x * w, p.y * h);
    ctx.stroke();
    setHasInk(true);
  }

  function up(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== activePointer.current) return;
    drawing.current = false;
    activePointer.current = null;
  }

  // 存檔用：畫面位圖隨 devicePixelRatio 放大，存檔則依筆跡座標另畫固定 1000×400，避免簽名圖過大塞滿 localStorage
  function exportPng(): string {
    const out = document.createElement('canvas');
    out.width = 1000;
    out.height = 400;
    const ctx = out.getContext('2d')!;
    setupPen(ctx, out.width);
    for (const line of strokes.current) {
      if (line.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(line[0].x * out.width, line[0].y * out.height);
      for (let i = 1; i < line.length; i++) ctx.lineTo(line[i].x * out.width, line[i].y * out.height);
      ctx.stroke();
    }
    return out.toDataURL('image/png');
  }

  function clear() {
    const canvas = canvasRef.current!;
    strokes.current = [];
    drawing.current = false;
    activePointer.current = null;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  }

  return createPortal(
    <div className="sig-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sig-dialog">
        <div className="sig-dialog-title">{title}</div>
        <div className="sig-dialog-canvas">
          <canvas
            ref={canvasRef}
            width={1000}
            height={400}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
          {!hasInk && <div className="signature-hint">請在框內簽名</div>}
        </div>
        <div className="sig-dialog-actions">
          <button type="button" className="big-btn ghost" onClick={clear} disabled={!hasInk}>
            清除重寫
          </button>
          <span className="sig-dialog-spacer" />
          <button type="button" className="big-btn ghost" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="big-btn primary"
            disabled={!hasInk}
            onClick={() => onConfirm(exportPng())}
          >
            確定
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
