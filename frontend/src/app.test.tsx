import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { api, ApiError, errorMessage, newId } from './api/client';
import type { VideoLesson, VoiceLesson } from './api/types';
import { CharacterPicker } from './components/CharacterPicker';
import { toFlow } from './features/diagram/layout';
import { Camera } from './features/scan/Camera';
import { cameraError } from './features/scan/cameraError';
import { boxFrom, rotatedSize, usable } from './features/scan/crop';
import { VideoPlayer } from './features/video/VideoPlayer';
import { VoiceView } from './features/voice/VoiceView';
import { listen, parseCommand, sentences, speak, START_LIMIT_MS, stopSpeaking } from './lib/speech';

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
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: (u: never) => spoken.push(u) });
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

type Utterance = { text: string; onstart: () => void; onend: () => void; onerror: () => void };
function fakeVoice() {
  const spoken: Utterance[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: (u: Utterance) => spoken.push(u) });
  return spoken;
}
type Mic = {
  onresult: (e: unknown) => void; onend: () => void; onerror: (e: { error: string }) => void;
  stop: ReturnType<typeof vi.fn>; abort: ReturnType<typeof vi.fn>;
};
function fakeMic() {
  const mics: Mic[] = [];
  vi.stubGlobal('SpeechRecognition', class {
    start = vi.fn(); stop = vi.fn(); abort = vi.fn();
    constructor() { mics.push(this as unknown as Mic); }
  });
  return mics;
}
const hearing = (t: string) => ({ results: [{ isFinal: true, 0: { transcript: t } }] });
const story: VoiceLesson = {
  title: 'T', technical_summary: 'S',
  segments: ['One', 'Two'].map((n) => ({ narration: `Part ${n}.`, simpler: `Easy ${n}.`, checkpoint_question: `Ask ${n}?` })),
};
const showVoice = () => {
  const onMessages = vi.fn();
  render(<VoiceView session={1} lesson={story} onMessages={onMessages} />);
  return onMessages;
};

test('a silent voice is reported instead of hanging', () => {
  vi.useFakeTimers();
  fakeVoice();
  const onError = vi.fn();
  speak('Hello.', { onError });
  vi.advanceTimersByTime(START_LIMIT_MS + 10);
  expect(onError).toHaveBeenCalledOnce();
});

test('listening reports words, errors and cancelling', () => {
  const mics = fakeMic();
  const h = { onInterim: vi.fn(), onText: vi.fn(), onError: vi.fn(), onEnd: vi.fn() };
  listen(h);
  mics[0].onresult(hearing('hello'));
  mics[0].onend();
  expect(h.onInterim).toHaveBeenCalledWith('hello');
  expect(h.onText).toHaveBeenCalledWith('hello');
  listen(h);
  mics[1].onerror({ error: 'audio-capture' });
  mics[1].onend();
  expect(h.onError).toHaveBeenLastCalledWith(expect.stringMatching(/No microphone/));
  listen(h).cancel();
  mics[2].onresult(hearing('late'));
  mics[2].onend();
  expect(h.onText).toHaveBeenCalledOnce();
});

test('spoken controls are exact, so real questions still reach the teacher', () => {
  expect(parseCommand('Next, please.')).toBe('next');
  expect(parseCommand('What comes next in Docker?')).toBeNull();
});

test('spoken command moves on without an AI request', () => {
  fakeVoice();
  const mics = fakeMic();
  showVoice();
  fireEvent.click(screen.getByText('🎤 Speak'));
  act(() => { mics[0].onresult(hearing('next')); mics[0].onend(); });
  expect(screen.getByText('Part 2 of 2')).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('hands-free: tells, asks, listens, replies and continues', async () => {
  const spoken = fakeVoice();
  const mics = fakeMic();
  fetchMock.mockResolvedValue(json(201, { id: 5, role: 'teacher', text: 'Right.' }));
  showVoice();
  fireEvent.click(screen.getByLabelText(/Hands-free/));
  fireEvent.click(screen.getByText('▶ Play'));
  act(() => spoken[0].onend());
  expect(spoken[1].text).toBe('Ask One?');
  act(() => spoken[1].onend());
  expect(mics).toHaveLength(1);
  act(() => { mics[0].onresult(hearing('the fox')); mics[0].onend(); });
  await waitFor(() => expect(spoken[2]?.text).toBe('Right.'));
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ kind: 'answer', message: 'the fox' });
  act(() => spoken[2].onend());
  expect(screen.getByText('Part 2 of 2')).toBeTruthy();
  expect(spoken[3].text).toBe('Part Two.');
});

test('leaving the page stops a late reply from being spoken', async () => {
  const spoken = fakeVoice();
  let answer: (r: Response) => void = () => {};
  fetchMock.mockReturnValue(new Promise<Response>((r) => { answer = r; }));
  const onMessages = showVoice();
  fireEvent.change(screen.getByLabelText('Type instead'), { target: { value: 'Why?' } });
  fireEvent.click(screen.getByText('Send'));
  cleanup();
  answer(json(201, { id: 5, role: 'teacher', text: 'Late.' }));
  await waitFor(() => expect(onMessages).toHaveBeenCalled());
  expect(spoken).toHaveLength(0);
});

test('camera explains problems and turns off when closed', async () => {
  expect(cameraError('NotAllowedError')).toMatch(/blocked/);
  const stop = vi.fn();
  const track = { stop, addEventListener: vi.fn() };
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] });
  const devices = [{ kind: 'videoinput' }, { kind: 'videoinput' }];
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices: async () => devices } });
  render(<Camera onPhoto={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(await screen.findByText('Switch camera'));
  expect(stop).toHaveBeenCalledOnce();
  await waitFor(() => expect(getUserMedia.mock.calls[1][0].video.facingMode).toBe('user'));
  await act(async () => {});
  cleanup();
  expect(stop).toHaveBeenCalledTimes(2);
});

test('request ids are valid, and rotating swaps the sides', () => {
  expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(rotatedSize(6000, 3000)).toEqual({ width: 1500, height: 3000, scale: 0.5 });
});
