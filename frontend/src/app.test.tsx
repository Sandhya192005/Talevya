import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, ApiError, errorMessage } from './api/client';
import type { VideoLesson, VoiceLesson } from './api/types';
import { CharacterPicker } from './components/CharacterPicker';
import { toFlow } from './features/diagram/layout';
import { boxFrom, usable } from './features/scan/crop';
import { VideoPlayer } from './features/video/VideoPlayer';
import { VoiceView } from './features/voice/VoiceView';
import { sentences, speak, stopSpeaking } from './lib/speech';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

test('api sends the CSRF token and reports server messages', async () => {
  document.cookie = 'csrftoken=abc';
  fetchMock.mockResolvedValue(json(400, { email: ['Already used.'] }));
  await expect(api.post('/x/', {})).rejects.toEqual(new ApiError('Already used.', 400));
  expect(fetchMock.mock.calls[0][1].headers['X-CSRFToken']).toBe('abc');
});

test('api waits for a request already in progress', async () => {
  vi.useFakeTimers();
  fetchMock.mockResolvedValueOnce(json(409, { code: 'in_progress' })).mockResolvedValueOnce(json(200, { ok: 1 }));
  const result = api.post('/x/');
  await vi.advanceTimersByTimeAsync(3100);
  expect(await result).toEqual({ ok: 1 });
});

test('error messages handle every shape', () => {
  expect(errorMessage({ detail: 'No' })).toBe('No');
  expect(errorMessage({ a: ['One.'], b: ['Two.'] })).toBe('One. Two.');
  expect(errorMessage(null)).toMatch(/went wrong/);
});

test('sentences are split for the narrator', () => {
  expect(sentences('Hi there! How are you? Fine')).toEqual(['Hi there!', 'How are you?', 'Fine']);
});

test('speech reads in order and stops when asked', () => {
  const spoken: { text: string; onend: () => void }[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', class { onend() {} constructor(public text: string) {} });
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: (u: never) => spoken.push(u) });
  const onEnd = vi.fn();
  speak('One. Two.', { onEnd });
  spoken[0].onend();
  expect(spoken.map((s) => s.text)).toEqual(['One.', 'Two.']);
  stopSpeaking();
  spoken[1].onend();
  expect(onEnd).not.toHaveBeenCalled();
});

test('character picker stops at five', async () => {
  const cast = Array.from({ length: 6 }, (_, i) => ({ id: i, name: `C${i}`, emoji: '🦊', kind: 'animal' }));
  fetchMock.mockResolvedValue(json(200, cast));
  const onChange = vi.fn();
  render(<CharacterPicker value={[0, 1, 2, 3, 4]} onChange={onChange} />);
  const extra = await screen.findByRole('button', { name: /C5/ });
  expect((extra as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /C0/ }));
  expect(onChange).toHaveBeenCalledWith([1, 2, 3, 4]);
});

test('diagram layout places every node separately', () => {
  const node = (id: string) => ({ id, label: id, kind: 'service', explanation: '' });
  const flow = toFlow({
    title: '', summary: '', nodes: [node('a'), node('b')],
    edges: [{ source: 'a', target: 'b', label: 'x' }, { source: 'a', target: 'b', label: 'y' }],
  });
  expect(flow.edges).toHaveLength(2);
  expect(flow.nodes[1].position.y).toBeGreaterThan(flow.nodes[0].position.y);
});

test('crop box works in any direction and ignores taps', () => {
  expect(boxFrom({ x: 1.5, y: 0.5 }, { x: 0.5, y: 0.25 })).toEqual({ x: 0.5, y: 0.25, w: 0.5, h: 0.25 });
  expect(usable(boxFrom({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }))).toBe(false);
});

test('video advances on its own without a voice', async () => {
  vi.useFakeTimers();
  const scene = (caption: string) => ({ background: 'city', caption, narration: caption, actors: [], duration_seconds: 3 });
  const lesson: VideoLesson = { title: 'T', scenes: [scene('First'), scene('Second')] };
  render(<VideoPlayer lesson={lesson} />);
  fireEvent.click(screen.getByText('▶ Play'));
  expect(screen.getByText('Scene 1 of 2')).toBeTruthy();
  const { act } = await import('react');
  await act(() => vi.advanceTimersByTimeAsync(3100));
  expect(screen.getByText('Scene 2 of 2')).toBeTruthy();
});

test('voice mode works by typing when the browser has no speech', async () => {
  fetchMock.mockResolvedValue(json(201, { id: 5, role: 'teacher', text: 'Well done' }));
  const onMessages = vi.fn();
  const lesson: VoiceLesson = {
    title: 'T', technical_summary: 'S',
    segments: [{ narration: 'Long story', simpler: 'Short story', checkpoint_question: 'Who?' }],
  };
  render(<MemoryRouter><VoiceView session={1} lesson={lesson} onMessages={onMessages} /></MemoryRouter>);
  fireEvent.click(screen.getByText('Simpler'));
  expect(screen.getByText('Short story')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('I am answering'));
  fireEvent.change(screen.getByLabelText('Type instead'), { target: { value: 'Fox' } });
  fireEvent.click(screen.getByText('Send'));
  await waitFor(() => expect(screen.getByText('Well done')).toBeTruthy());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ kind: 'answer', reference: 'Who?' });
});
