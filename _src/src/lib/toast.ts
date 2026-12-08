const TOAST_EVENT = 'keenran:toast';

export function showToast(message: string, duration = 2800) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, duration } }));
}

export function onToast(handler: (message: string, duration: number) => void) {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ message: string; duration: number }>).detail;
    if (detail?.message) handler(detail.message, detail.duration ?? 2800);
  };
  window.addEventListener(TOAST_EVENT, listener);
  return () => window.removeEventListener(TOAST_EVENT, listener);
}
