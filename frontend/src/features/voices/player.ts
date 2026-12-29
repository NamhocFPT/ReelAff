/** Một đoạn nghe thử phát tại một thời điểm trong cả app: phát cái mới thì cái cũ dừng. */

type Listener = (playing: string | null) => void;

let current: HTMLAudioElement | null = null;
let currentId: string | null = null;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(currentId);
}

export function stopAll() {
  if (current) {
    current.pause();
    current.src = "";
  }
  current = null;
  currentId = null;
  emit();
}

export function play(id: string, url: string) {
  stopAll();
  const a = new Audio(url);
  current = a;
  currentId = id;
  a.onended = () => {
    if (current === a) stopAll();
  };
  a.onerror = () => {
    if (current === a) stopAll();
  };
  emit();
  void a.play().catch(() => {
    if (current === a) stopAll();
  });
}

export function nowPlaying() {
  return currentId;
}

export function subscribe(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
