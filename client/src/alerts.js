import toast from 'react-hot-toast';

/** A short beep made in the browser, so no sound file is needed. */
function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => ctx.close();
  } catch { /* sound is optional */ }
}

/** Tell the staff member something new arrived: on screen, with a sound, and as a system notification if allowed. */
export function announce(text, path) {
  toast(text, { icon: '🔔', duration: 10000 });
  beep();
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification('Pak Skills Hub', { body: text, icon: '/icon.svg', tag: path });
      n.onclick = () => { window.focus(); window.location.assign(path); n.close(); };
    } catch { /* some phones only allow this from a service worker */ }
  }
}
