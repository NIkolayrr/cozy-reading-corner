import christmas from '../../assets/christmas.webp';
import starlit from '../../assets/starlit.webp';
import woodland from '../../assets/woodland.webp';
import rainy from '../../assets/rain.webp';
import { trackEvent } from '../data/analytics.ts';
import { cityLights, leaves, rain, snow, stars } from './ambient-points.ts';

import type { CSSProperties, ReactNode } from 'react';

function Particles({ className, points }: { className: string; points: number[][] }) {
  return points.map(([left, top, delay]) => (
    <span key={`${left}-${top}`} className={className} style={{ '--x': `${left}%`, '--y': `${top}%`, '--delay': `${delay}s` } as CSSProperties} />
  ));
}

export function RoomArtwork({ children }: { children?: ReactNode }) {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-frame">
        <img src={starlit} alt="" width="1536" height="1024" fetchPriority="high" />
        <img className="alternate-scene woodland-scene" src={woodland} alt="" width="1536" height="1024" decoding="async" fetchPriority="low" />
        <img className="alternate-scene rainy-scene" src={rainy} alt="" width="1536" height="1024" decoding="async" fetchPriority="low" />
        <img className="alternate-scene christmas-scene" src={christmas} alt="" width="1536" height="1024" decoding="async" fetchPriority="low" />
        <div className="ambient-effects">
          <div className="window-effects starlit-effects">
            <Particles className="star" points={stars} />
            <Particles className="city-light" points={cityLights} />
            <span className="shooting-star" />
          </div>
          <div className="window-effects woodland-effects">
            <span className="forest-light" />
            <Particles className="leaf" points={leaves} />
          </div>
          <div className="window-effects rainy-effects">
            <Particles className="rain-streak" points={rain} />
          </div>
          <div className="window-effects christmas-effects">
            <Particles className="snowflake" points={snow} />
          </div>
          <span className="candle-light" />
          <span className="candle-flame" />
        </div>
        {children}
      </div>
    </div>
  );
}

export function MotionControl({ id = 'pause-motion', paused, onChange }: { id?: string; paused: boolean; onChange: (paused: boolean) => void }) {
  return (
    <>
      <input className="motion-control" type="checkbox" id={id} aria-label="Pause background motion" checked={paused} onChange={(event) => {
        onChange(event.target.checked);
        trackEvent({ name: 'background_motion_changed', motion: event.target.checked ? 'paused' : 'playing' });
      }} />
      <label className="motion-button" htmlFor={id} title={paused ? 'Resume background motion' : 'Pause background motion'} />
    </>
  );
}
