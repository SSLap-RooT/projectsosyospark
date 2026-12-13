/** Browsers require a user gesture to unlock audio. No network or autoplay on page load. */
export function notificationSound() {
  let audio: AudioContext | undefined;
  const heard = new Set<string>();
  let last = -Infinity;
  function unlock() {
    if (typeof window.AudioContext !== 'function') return;
    try {
      audio ??= new AudioContext();
      if (audio.state !== 'running') void audio.resume().catch(() => undefined);
    } catch {
      /* Sound is optional on unsupported or restricted devices. */
    }
  }
  window.addEventListener('pointerup', unlock);
  window.addEventListener('keydown', unlock);
  function play(key: string) {
    if (!audio || audio.state !== 'running' || heard.has(key)) return;
    heard.add(key);
    if (heard.size > 200) heard.delete(heard.values().next().value!);
    if (performance.now() - last < 500) return;
    last = performance.now();
    try {
      const start = audio.currentTime;
      for (const [offset, frequency] of [
        [0, 659],
        [0.1, 880],
      ] as const) {
        const tone = audio.createOscillator(),
          gain = audio.createGain();
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start + offset);
        gain.gain.linearRampToValueAtTime(0.08, start + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.28);
        tone.connect(gain).connect(audio.destination);
        tone.start(start + offset);
        tone.stop(start + offset + 0.29);
      }
    } catch {
      /* A suspended audio context must never interrupt realtime updates. */
    }
  }
  return {
    play,
    dispose() {
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('keydown', unlock);
      void audio?.close().catch(() => undefined);
    },
  };
}

export function incomingSoundKey(event: Event) {
  try {
    const payload = JSON.parse(String((event as MessageEvent).data));
    if (event.type === 'notification.created' && typeof payload.publicId === 'string')
      return 'notification:' + payload.publicId;
    if (
      (event.type === 'message.created' || event.type === 'group_chat.message.created') &&
      payload.message?.mine === false &&
      !payload.message.deleted &&
      typeof payload.message.publicId === 'string'
    )
      return 'message:' + payload.message.publicId;
  } catch {
    /* Ignore invalid events. */
  }
  return null;
}
