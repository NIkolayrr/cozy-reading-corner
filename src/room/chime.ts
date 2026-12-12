export function prepareChime() {
  if (!window.AudioContext) return null;
  try {
    const audio = new AudioContext();
    audio.resume().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

export async function playCompletionChime(audio: AudioContext | null) {
  if (!audio || audio.state === 'closed') return;
  try {
    if (audio.state !== 'running') await audio.resume();

    const start = audio.currentTime + 0.02;
    for (const [frequency, delay] of [[523.25, 0], [659.25, 0.18]]) {
      const note = audio.createOscillator();
      const volume = audio.createGain();
      const noteStart = start + delay;
      const noteEnd = noteStart + 0.58;
      note.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, noteStart);
      volume.gain.linearRampToValueAtTime(0.13, noteStart + 0.025);
      volume.gain.exponentialRampToValueAtTime(0.001, noteEnd);
      note.connect(volume);
      volume.connect(audio.destination);
      note.addEventListener('ended', () => volume.disconnect(), { once: true });
      note.start(noteStart);
      note.stop(noteEnd);
    }
  } catch {
    // The timer remains usable if the browser blocks audio playback.
  }
}
