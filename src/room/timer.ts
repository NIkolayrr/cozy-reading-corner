export const moods = {
  starlit: { name: 'Starlit', symbol: '☾' },
  woodland: { name: 'Woodland', symbol: '✧' },
  rainy: { name: 'Rainy', symbol: '☂' },
  christmas: { name: 'Christmas', symbol: '❄︎' },
};

export type Mood = keyof typeof moods;
export interface TimerState {
  phase: 'idle' | 'running' | 'paused' | 'complete' | 'ended';
  deadline: number | null;
  remaining: number;
  duration: number;
  mood: Mood;
}
type TimerAction = { type: 'start'; minutes: number; mood: Mood; now: number }
  | { type: 'tick' | 'pause' | 'resume' | 'end'; now: number }
  | { type: 'close' };

export const idleTimer: TimerState = { phase: 'idle', deadline: null, remaining: 0, duration: 0, mood: 'starlit' };

export function remainingAt(timer: TimerState, now: number) {
  return timer.deadline === null ? timer.remaining : Math.max(0, timer.deadline - now);
}

export function timerReducer(timer: TimerState, action: TimerAction): TimerState {
  switch (action.type) {
    case 'start': {
      const duration = action.minutes * 60_000;
      return { phase: 'running', deadline: action.now + duration, remaining: duration, duration, mood: action.mood };
    }
    case 'tick':
    case 'pause': {
      if (timer.phase !== 'running') return timer;
      const remaining = remainingAt(timer, action.now);
      if (!remaining) return { ...timer, phase: 'complete', deadline: null, remaining: 0 };
      if (action.type === 'pause') return { ...timer, phase: 'paused', deadline: null, remaining };
      return remaining === timer.remaining ? timer : { ...timer, remaining };
    }
    case 'resume':
      return timer.phase === 'paused' ? { ...timer, phase: 'running', deadline: action.now + timer.remaining } : timer;
    case 'end': {
      if (timer.phase !== 'running' && timer.phase !== 'paused') return timer;
      const remaining = remainingAt(timer, action.now);
      return { ...timer, phase: remaining ? 'ended' : 'complete', deadline: null, remaining };
    }
    case 'close':
      return idleTimer;
    default:
      return timer;
  }
}

export function formatTime(remaining: number, duration: number) {
  const seconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(seconds / 60);
  const showHours = duration >= 3_600_000;
  const hours = showHours ? `${Math.floor(minutes / 60)}:` : '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${hours}${pad(showHours ? minutes % 60 : minutes)}:${pad(seconds % 60)}`;
}
