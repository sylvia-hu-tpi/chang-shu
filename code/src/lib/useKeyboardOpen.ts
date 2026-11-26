import { useEffect, useState } from 'react';

// 判斷螢幕鍵盤是否開啟：正在輸入文字，且可視高度比同一寬度下看過的最大高度少 150px 以上
// （decisions.md 細項 1）。同時看 visualViewport 與 innerHeight，
// 鍵盤只縮可視區（iOS、新版 Android Chrome）或整個視窗都縮（舊版 Android）都抓得到。
const KB_THRESHOLD = 150;

function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) {
    if (el.readOnly) return false;
    return ['text', 'search', 'tel', 'url', 'email', 'password', 'number', ''].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

export function viewportHeight(): number {
  const vv = window.visualViewport;
  return vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
}

export default function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // 依寬度記住看過的最大高度（旋轉後寬度不同，各自重新累積）
    const maxByWidth = new Map<number, number>();
    const update = () => {
      const w = window.innerWidth;
      const h = viewportHeight();
      const max = Math.max(maxByWidth.get(w) ?? 0, h, window.innerHeight);
      maxByWidth.set(w, max);
      setOpen(isTextEntry(document.activeElement) && max - h > KB_THRESHOLD);
    };
    update();
    const vv = window.visualViewport;
    window.addEventListener('resize', update);
    vv?.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    // focusout 時 activeElement 還沒換掉，等下一個 tick 再判斷
    const onFocusOut = () => setTimeout(update, 0);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('resize', update);
      vv?.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  return open;
}
