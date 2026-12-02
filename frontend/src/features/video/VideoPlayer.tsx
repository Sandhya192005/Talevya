import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { VideoLesson } from '../../api/types';
import { canSpeak, speak, stopSpeaking } from '../../lib/speech';

const MOTION: Record<string, TargetAndTransition> = {
  still: {},
  bounce: { y: [0, -28, 0] },
  slide_left: { x: [60, -60] },
  slide_right: { x: [-60, 60] },
  grow: { scale: [0.8, 1.3] },
  spin: { rotate: [0, 360] },
  shake: { x: [0, -8, 8, 0] },
};

export function VideoPlayer({ lesson }: { lesson: VideoLesson }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(!canSpeak());
  const reduced = useReducedMotion();
  const scene = lesson.scenes[index];
  const last = index === lesson.scenes.length - 1;

  useEffect(() => {
    if (!playing) return;
    let moved = false;
    const next = () => {
      if (moved) return;
      moved = true;
      if (last) setPlaying(false);
      else setIndex(index + 1);
    };
    let timer: ReturnType<typeof setTimeout>;
    if (muted) {
      timer = setTimeout(next, scene.duration_seconds * 1000);
    } else {
      // Some browsers never report that speech ended, so a generous timer moves on regardless.
      const words = scene.narration.split(/\s+/).length;
      timer = setTimeout(next, Math.max(scene.duration_seconds, words * 0.7 + 6) * 1000);
      speak(scene.narration, {
        onEnd: next,
        onError: () => {
          clearTimeout(timer);
          timer = setTimeout(next, scene.duration_seconds * 1000);
        },
      });
    }
    return () => {
      moved = true;
      clearTimeout(timer);
      stopSpeaking();
    };
  }, [index, last, muted, playing, scene]);

  const toggle = () => {
    if (!playing && last) setIndex(0);
    setPlaying(!playing);
  };

  return (
    <section className="card player">
      <h2>{lesson.title}</h2>
      <div className="stage" role="img" aria-label={`${scene.caption}. ${scene.actors.map((a) => a.label).join(', ')}`}>
        <AnimatePresence mode="wait">
          <motion.div key={index} className={`scene bg-${scene.background}`}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.5 }}>
            {scene.actors.map((a, i) => (
              <div key={i} className="actor" style={{ left: `${a.x}%`, top: `${a.y}%` }}>
                <motion.span className="emoji"
                  animate={playing && !reduced ? MOTION[a.motion] : {}}
                  transition={{ duration: 1.8, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}>
                  {a.emoji}
                </motion.span>
                <span className="actor-label">{a.label}</span>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
        <p className="caption">{scene.caption}</p>
      </div>
      <input type="range" aria-label="Scene" min={0} max={lesson.scenes.length - 1} value={index}
        onChange={(e) => setIndex(Number(e.target.value))} />
      <div className="row">
        <button onClick={toggle}>{playing ? '⏸ Pause' : '▶ Play'}</button>
        {canSpeak() && (
          <button className="ghost" aria-pressed={muted} onClick={() => setMuted(!muted)}>
            {muted ? '🔇 Voice off' : '🔊 Voice on'}
          </button>
        )}
        <span className="muted">Scene {index + 1} of {lesson.scenes.length}</span>
      </div>
      <p className="narration">{scene.narration}</p>
    </section>
  );
}
