import { useEffect, useRef, useState } from 'react';
import { Patient } from '../types';

interface Props {
  patient: Patient; // 目前載入的病患
  inputValue: string;
  onInputChange: (v: string) => void;
  /** 回傳 true 表示查詢成功（成功後自動收合） */
  onSearch: () => boolean;
  error: string;
  /** 面板收合或重新展開時清掉殘留的錯誤訊息 */
  onClearError?: () => void;
  /** 收成小圓鈕（簽核頁用，避免蓋住評估選項與簽名框） */
  compact?: boolean;
}

const POS_KEY = 'csh-search-fab-pos';
const CHIP_W = 300;
const CHIP_H = 64;
const EDGE = 8; // 與視窗邊緣的最小距離
const MINI = 48; // 小圓鈕尺寸（觸控目標 48）
const PANEL_GAP = 10; // 面板與膠囊的間距（同 CSS .fab-panel 的 calc(100% + 10px)）

type Pt = { x: number; y: number };
type Viewport = { top: number; w: number; h: number };

// 目前看得到的區域（鍵盤開啟時 visualViewport 會變矮）
function readViewport(): Viewport {
  const vv = window.visualViewport;
  if (!vv) return { top: 0, w: window.innerWidth, h: window.innerHeight };
  return {
    top: Math.max(0, vv.offsetTop),
    w: Math.min(window.innerWidth, vv.width),
    h: Math.min(window.innerHeight, vv.height),
  };
}

function clamp(p: Pt, vp: Viewport): Pt {
  return {
    x: Math.min(Math.max(EDGE, p.x), Math.max(EDGE, vp.w - CHIP_W - EDGE)),
    y: Math.min(Math.max(vp.top + EDGE, p.y), Math.max(vp.top + EDGE, vp.top + vp.h - CHIP_H - EDGE)),
  };
}

const STEP_BAR_H = 89; // 下方固定操作列 .step-actions 的高度（60 按鈕 + 上下內距 28 + 上框線 1）

// 小圓鈕位置：依完整膠囊的中心決定貼左或貼右，底邊對齊完整膠囊的底邊
function miniPos(chip: Pt, vp: Viewport): Pt {
  const left = chip.x + CHIP_W / 2 <= vp.w / 2;
  const y = chip.y + CHIP_H - MINI;
  return {
    x: left ? EDGE : Math.max(EDGE, vp.w - MINI - EDGE),
    y: Math.min(Math.max(vp.top + EDGE, y), Math.max(vp.top + EDGE, vp.top + vp.h - MINI - EDGE)),
  };
}

// 預設位置（使用者沒拖曳過時）：左下角，貼在固定操作列上方 16px（2026-11-26 使用者裁決）。
// 右下角最常蓋到 radio、略過動畫、簽名框；左下角在流程中多半只有內容文字，操作列左側的「返回」鈕也不會被蓋到。
// 每次依目前視窗重新計算。
function defaultPos(vp: Viewport): Pt {
  return { x: 24, y: vp.top + vp.h - STEP_BAR_H - CHIP_H - 16 };
}

function loadPref(): Pt | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.x === 'number' && typeof p?.y === 'number') return { x: p.x, y: p.y };
  } catch {
    /* 沒有儲存的位置就用預設 */
  }
  return null;
}

// 查詢完成後，搜尋改成可拖曳的懸浮元件：點一下展開輸入新的病歷號，拖曳可移動位置。
// 使用者拖到的位置（pref）另外記住；視窗變矮（鍵盤、分割畫面）時只是暫時夾進可視範圍，
// 視窗恢復後回到原位，不會被永久推走。
export default function FloatingSearch({ patient, inputValue, onInputChange, onSearch, error, onClearError, compact = false }: Props) {
  const [pref, setPref] = useState<Pt | null>(loadPref);
  const [vp, setVp] = useState<Viewport>(readViewport);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const lastPos = useRef<Pt | null>(null);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const chipPos = clamp(pref ?? defaultPos(vp), vp);
  // 小圓鈕：貼到膠囊所在那一側的視窗邊緣（內容區左右邊距裡），高度沿用膠囊的底邊。
  // 簽核頁的評估選項靠左排、簽名框橫跨整欄，只有邊距裡不會蓋到；使用者拖過的位置（pref）不變，
  // 離開簽核頁就回到原位。
  const pos = compact ? miniPos(chipPos, vp) : chipPos;
  const boxW = compact ? MINI : CHIP_W;
  const boxH = compact ? MINI : CHIP_H;

  // 切換完整膠囊／小圓鈕時收起面板
  useEffect(() => {
    setOpen(false);
  }, [compact]);

  useEffect(() => {
    const onResize = () => setVp(readViewport());
    const vv = window.visualViewport;
    window.addEventListener('resize', onResize);
    vv?.addEventListener('resize', onResize);
    vv?.addEventListener('scroll', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      vv?.removeEventListener('resize', onResize);
      vv?.removeEventListener('scroll', onResize);
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.select();
  }, [open]);

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return; // 小幅晃動視為點擊
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
    }
    const next = clamp({ x: d.ox + dx, y: d.oy + dy }, vp);
    lastPos.current = next;
    setPref(next);
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) {
      setDragging(false);
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(lastPos.current ?? pos));
      } catch {
        /* 不影響使用 */
      }
    } else {
      setOpen((o) => !o);
      onClearError?.();
    }
  }

  function submit() {
    if (onSearch()) setOpen(false);
  }

  const alignRight = pos.x + boxW / 2 > vp.w / 2;
  // 面板往空間大的一側展開，並限制在可視範圍內（橫向＋鍵盤時不再超出視窗頂端）
  const spaceAbove = pos.y - vp.top - PANEL_GAP - EDGE;
  const spaceBelow = vp.top + vp.h - (pos.y + boxH) - PANEL_GAP - EDGE;
  const above = spaceAbove > spaceBelow;
  const panelMaxH = Math.max(120, above ? spaceAbove : spaceBelow);

  return (
    <div className={`fab-search${dragging ? ' dragging' : ''}`} style={{ left: pos.x, top: pos.y }}>
      {compact ? (
        <button
          type="button"
          className="fab-chip fab-mini"
          onClick={() => {
            setOpen((o) => !o);
            onClearError?.();
          }}
          aria-expanded={open}
          aria-label={`目前病患 ${patient.name}，病歷號 ${patient.id}。點擊展開病患資料與查詢其他病患`}
        >
          <span className="fab-avatar" aria-hidden="true">{patient.name.charAt(0)}</span>
        </button>
      ) : (
        <button
          type="button"
          className="fab-chip"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-expanded={open}
          aria-label="切換病患：點擊展開，拖曳可移動位置"
        >
          <span className="fab-avatar">{patient.name.charAt(0)}</span>
          <span className="fab-chip-text">
            <b>
              {patient.name}
              <em>
                {patient.gender === 'M' ? '男' : '女'} · {patient.age} 歲
              </em>
            </b>
            <small>病歷號 {patient.id}</small>
          </span>
          <svg viewBox="0 0 24 24" className="fab-grip" aria-hidden="true">
            <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" />
            <circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" />
            <circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
          </svg>
        </button>
      )}
      {open && (
        <div
          className={`fab-panel${alignRight ? ' right' : ''}${above ? ' above' : ''}`}
          style={{ maxHeight: panelMaxH }}
        >
          <div className="fab-patient">
            {compact && (
              // 小圓鈕看不到姓名與病歷號，展開時補在面板最上方
              <div className="fab-mini-who">
                <b>{patient.name}</b>
                <em>{patient.gender === 'M' ? '男' : '女'} · {patient.age} 歲</em>
                <small>病歷號 {patient.id}</small>
              </div>
            )}
            <div className="fab-vitals">
              <div><span>身高</span><b>{patient.height} cm</b></div>
              <div><span>體重</span><b>{patient.weight} kg</b></div>
              <div><span>BMI</span><b>{patient.bmi}</b></div>
            </div>
            <div className="fab-dx">
              <span>個案臨床初診斷</span>
              {patient.diagnosis}
            </div>
          </div>
          <div className="fab-panel-head">
            <b>查詢其他病患</b>
            <button type="button" className="fab-close" onClick={() => { setOpen(false); onClearError?.(); }} aria-label="關閉">✕</button>
          </div>
          <div className="search-row">
            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder="輸入病歷號碼"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="search"
            />
            <button type="button" onClick={submit}>查詢病患</button>
          </div>
          <p className="hint">可測試病歷號：10010881（林彰美）、10010882（陳彰秀）、10010883（王彰和）。</p>
          {error && <p className="error">{error}</p>}
        </div>
      )}
    </div>
  );
}
