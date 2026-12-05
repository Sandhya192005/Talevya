import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { api, ApiError, errorMessage, newId } from './api/client';
import type { Scene, TextLesson, VideoLesson, VoiceLesson } from './api/types';
import { CharacterPicker } from './components/CharacterPicker';
import { toFlow } from './features/diagram/layout';
import { Camera } from './features/scan/Camera';
import { cameraError } from './features/scan/cameraError';
import { boxFrom, rotatedSize, usable } from './features/scan/crop';
import { TextView } from './features/text/TextView';
import { highlighted, place, shown, wrap } from './features/video/diagram';
import { SceneDiagram } from './features/video/SceneDiagram';
import { VideoPlayer } from './features/video/VideoPlayer';
import { VoiceView } from './features/voice/VoiceView';
import { listen, parseCommand, sentences, speak, START_LIMIT_MS, stopSpeaking } from './lib/speech';
import { App } from './App';
import { searchTopics } from './lib/topicSearch';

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

test('guide picker offers professional guides and stops at two', async () => {
  const guides = [['Maya', 'mentor'], ['Nova', 'robot'], ['Arjun', 'educator']].map(([name, kind], id) => ({ id, name, kind, emoji: '', role: kind }));
  fetchMock.mockResolvedValue(json(200, guides));
  const onChange = vi.fn();
  render(<CharacterPicker value={[0, 1]} onChange={onChange} />);
  const third = await screen.findByRole('button', { name: /Arjun/ });
  expect((third as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Maya/ }));
  expect(onChange).toHaveBeenCalledWith([1]);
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

type Said = [string, string, string[]?, string?];
const scene = (kind: string, heading: string, lines: Said[], extra: Partial<Scene> = {}): Scene => ({
  kind, heading, caption: '', highlight: '', zones: [], parts: [], links: [], guide: 'g1',
  lines: lines.map(([speaker, text, show = [], focus = '']) => ({ speaker, text, show, focus, picture: `Doodle: ${text}` })), ...extra,
});
const part = (id: string, icon: string, zone = '') => ({ id, label: id.toUpperCase(), icon, zone });
const play: VideoLesson = {
  title: 'Docker in 60 seconds',
  guides: [{ id: 'g1', name: 'Maya', role: 'mentor' }, { id: 'g2', name: 'Nova', role: 'robot' }],
  scenes: [
    scene('title', 'What is Docker?', [['g1', 'Hello from the start. Ready?'], ['g2', 'Very well.']], { highlight: 'In 60 seconds' }),
    scene('analogy', 'Like a shipping container', [['narrator', 'Packed once.', ['srv'], 'srv']], {
      guide: '', caption: 'Moved anywhere',
      zones: [{ id: 'cloud', label: 'Cloud', style: 'cloud' }],
      parts: [part('app', 'code'), part('srv', 'server', 'cloud')],
      links: [{ source: 'app', target: 'srv', label: 'deploy', style: 'broken' }],
    }),
  ],
};
const said = (c: HTMLElement) => `${c.querySelector('.who')?.textContent}: ${c.querySelector('.line')?.textContent}`;

test('video: guides present each scene in turn, with subtitles, to the end', async () => {
  vi.useFakeTimers();
  const { container } = render(<VideoPlayer lesson={play} />);
  expect(screen.getByText('What is Docker?')).toBeTruthy();
  expect(screen.getByText('In 60 seconds')).toBeTruthy();
  expect(said(container)).toBe('Maya: Hello from the start. Ready?');
  fireEvent.click(screen.getByText('▶ Play'));
  // Maya presents the scene: at the board drawing while she talks, listening while Nova adds a line.
  expect(container.querySelector('.teacher[data-role="mentor"].at-board.pose-draw.talking')).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(said(container)).toBe('Nova: Very well.');
  expect(container.querySelector('.teacher.talking')).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByText('Scene 2 of 2')).toBeTruthy();
  expect(said(container)).toBe('Narrator: Packed once.');
  expect(container.querySelector('.teacher.talking')).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByText('↻ Watch again')).toBeTruthy();
  fireEvent.click(screen.getByText('Subtitles on'));
  expect(container.querySelector('.x-cc')).toBeNull();
});

test('video: subtitle follows the spoken sentence and each guide has a natural voice of their own', () => {
  const spoken = fakeVoice() as unknown as { text: string; pitch: number; onend: () => void }[];
  vi.useFakeTimers();
  const { container } = render(<VideoPlayer lesson={play} />);
  fireEvent.click(screen.getByText('▶ Play'));
  expect(said(container)).toBe('Maya: Hello from the start.');
  act(() => spoken[0].onend());
  expect(said(container)).toBe('Maya: Ready?');
  act(() => spoken[1].onend());
  act(() => { vi.advanceTimersByTime(500); });
  expect(spoken[2].text).toBe('Very well.');
  expect(spoken[2].pitch).not.toBe(spoken[0].pitch);
  [spoken[0], spoken[2]].forEach((u) => expect(u.pitch).toBeGreaterThan(0.85));
  fireEvent.click(screen.getByText('⏸ Pause'));
  act(() => spoken[2].onend());
  expect(screen.getByText('Scene 1 of 2')).toBeTruthy();
});

test('video: a doodle is drawn for every line, in watching order, and shown when ready', async () => {
  fetchMock.mockImplementation(async () => json(201, {}));
  const onPicture = vi.fn();
  const { container, rerender } = render(<VideoPlayer lesson={play} session={7} pictures={['0:1']} onPicture={onPicture} />);
  expect(container.querySelector('.x-doodle')).toBeNull();
  // The title scene has nothing to draw, so it shows a title card until its picture is ready.
  expect(container.querySelector('.x-titlecard')).toBeTruthy();
  await waitFor(() => expect(onPicture).toHaveBeenCalledTimes(2));
  expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/sessions/7/pictures/0/0/', '/api/sessions/7/pictures/1/0/']);
  expect(onPicture.mock.calls.map((c) => c[0])).toEqual(['0:0', '1:0']);
  rerender(<VideoPlayer lesson={play} session={7} pictures={['0:0', '0:1', '1:0']} onPicture={onPicture} />);
  const doodle = container.querySelector('.x-doodle');
  expect(doodle?.getAttribute('src')).toBe('/api/sessions/7/pictures/0/0/');
  expect(doodle?.getAttribute('alt')).toBe('Doodle: Hello from the start. Ready?');
});

test('video: failed pictures fall back to the diagram and can be retried', async () => {
  fetchMock.mockImplementation(async () => json(502, { detail: 'busy' }));
  render(<VideoPlayer lesson={play} session={7} pictures={[]} onPicture={vi.fn()} />);
  await screen.findByText(/3 pictures could not be drawn/);
  fetchMock.mockClear();
  fireEvent.click(screen.getByText('Try again'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
});

const quiz: VideoLesson = {
  ...play,
  scenes: [
    { ...play.scenes[0], lines: play.scenes[0].lines.map((l, i) => ({ ...l, action: ['explain', 'ask'][i] })),
      checks: [{ question: 'What does Docker ship?', options: ['Servers', 'Containers'], answer: 1, explain: 'It ships containers.' }] },
    play.scenes[1],
  ],
};

test('video: the chosen teacher moves between the board and the learner as they teach', async () => {
  vi.useFakeTimers();
  const { container } = render(<VideoPlayer lesson={quiz} />);
  expect(screen.getByRole('img', { name: 'Maya is waiting' })).toBeTruthy();
  fireEvent.click(screen.getByText('▶ Play'));
  expect(container.querySelector('.teacher.at-front.pose-explain')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Maya is explaining to you' })).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(container.querySelector('.teacher.pose-ask')).toBeTruthy();
});

const fiveQuestions = ['One', 'Two', 'Three', 'Four', 'Five'].map((n) => ({
  question: `Question ${n}?`, options: [`${n} wrong`, `${n} right`], answer: 1, explain: `Because ${n}.` }));

test('video: plays through without stopping, then the quiz follows', async () => {
  vi.useFakeTimers();
  const lesson = { ...quiz, quiz: fiveQuestions };
  const { container } = render(<VideoPlayer lesson={lesson} />);
  expect(screen.getByText(/a 5-question quiz follows the video/)).toBeTruthy();
  fireEvent.click(screen.getByText('▶ Play'));
  for (let i = 0; i < 6; i++) await act(() => vi.advanceTimersByTimeAsync(4000));
  // No question interrupted the video; it reached the end and the quiz appeared.
  expect(screen.queryByText('What does Docker ship?')).toBeNull();
  expect(screen.getByText('Scene 2 of 2')).toBeTruthy();
  expect(screen.getByText('↻ Watch again')).toBeTruthy();
  expect(screen.getByText('Quiz · Question 1 of 5')).toBeTruthy();
  expect(container.querySelector('.teacher.pose-cheer')).toBeTruthy();
});

test('quiz: answers each question with feedback, then shows the marks and a review', () => {
  render(<VideoPlayer lesson={{ ...quiz, quiz: fiveQuestions }} />);
  fireEvent.click(screen.getByText('Skip to quiz'));
  ['One', 'Two', 'Three', 'Four', 'Five'].forEach((n, i) => {
    expect(screen.getByRole('heading', { name: `Question ${n}?` })).toBeTruthy();
    fireEvent.click(screen.getByText(i < 4 ? `${n} right` : `${n} wrong`));
    expect(screen.getByText(i < 4 ? 'Correct!' : 'Not quite.')).toBeTruthy();
    expect(screen.getByText(`${n} right`).className).toContain('right');
    fireEvent.click(screen.getByText(i < 4 ? 'Next question' : 'See my marks'));
  });
  expect(screen.getByText('4/5')).toBeTruthy();
  expect(screen.getByText('80%')).toBeTruthy();
  expect(screen.getByText('Great work!')).toBeTruthy();
  expect(screen.getByText('Your answer: Five wrong')).toBeTruthy();
  fireEvent.click(screen.getByText('Retake the quiz'));
  expect(screen.getByText('Quiz · Question 1 of 5')).toBeTruthy();
});

test('quiz: older videos turn their in-scene questions into the quiz', () => {
  render(<VideoPlayer lesson={quiz} />);
  fireEvent.click(screen.getByText('Skip to quiz'));
  expect(screen.getByRole('heading', { name: 'What does Docker ship?' })).toBeTruthy();
  expect(screen.getByText('Quiz · Question 1 of 1')).toBeTruthy();
});

test('video: the learner can raise a hand, ask, hear the answer and go back to the lesson', async () => {
  fetchMock.mockImplementation(async (url: string) => (String(url).includes('/ask/')
    ? json(201, { id: 9, role: 'teacher', text: 'An image is the recipe; a container is the meal.' }) : json(201, {})));
  const onMessages = vi.fn();
  render(<VideoPlayer lesson={quiz} session={7} pictures={['0:0', '0:1', '1:0']} onMessages={onMessages} />);
  fireEvent.click(screen.getByText('▶ Play'));
  fireEvent.click(screen.getByText('✋ Raise hand'));
  expect(screen.getByText('▶ Play')).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Ask Maya about/), { target: { value: 'Image or container?' } });
  fireEvent.click(screen.getByText('Ask'));
  await screen.findByText('An image is the recipe; a container is the meal.');
  const ask = fetchMock.mock.calls.find((c) => String(c[0]).includes('/ask/'))!;
  expect(ask[0]).toBe('/api/sessions/7/ask/');
  expect(JSON.parse(ask[1].body).message).toBe('Image or container?');
  expect(onMessages.mock.calls[0][0].map((m: { text: string }) => m.text)).toEqual(['Image or container?', 'An image is the recipe; a container is the meal.']);
  fireEvent.click(screen.getByText('Back to the lesson'));
  expect(screen.getByText('⏸ Pause')).toBeTruthy();
});

test('video: a male teacher speaks with a male voice and a female teacher with a female voice', () => {
  const spoken: { text: string; voice?: { name: string }; onend: () => void }[] = [];
  const voices = [{ name: 'Microsoft Zira', lang: 'en-US', voiceURI: 'z' }, { name: 'Microsoft David', lang: 'en-US', voiceURI: 'd' }];
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => voices, speak: (u: (typeof spoken)[0]) => spoken.push(u) });
  vi.useFakeTimers();
  const lesson = { ...play, guides: [{ id: 'g1', name: 'Arjun', role: 'educator' }, { id: 'g2', name: 'Maya', role: 'mentor' }] };
  const { container } = render(<VideoPlayer lesson={lesson} />);
  expect(container.querySelector('.teacher')?.getAttribute('data-role')).toBe('educator');
  fireEvent.click(screen.getByText('▶ Play'));
  expect(spoken[0].voice?.name).toBe('Microsoft David');
  act(() => spoken[0].onend());
  act(() => spoken[1].onend());
  act(() => { vi.advanceTimersByTime(500); });
  expect(spoken[2].text).toBe('Very well.');
  expect(spoken[2].voice?.name).toBe('Microsoft Zira');
});

test('video: the caption marks the word being spoken, and the stage can go full screen', () => {
  const spoken = fakeVoice() as unknown as { onboundary: (e: { name: string; charIndex: number }) => void }[];
  const full = vi.fn(async () => undefined);
  HTMLElement.prototype.requestFullscreen = full;
  vi.useFakeTimers();
  const { container } = render(<VideoPlayer lesson={play} />);
  fireEvent.click(screen.getByText('▶ Play'));
  act(() => spoken[0].onboundary({ name: 'word', charIndex: 6 }));
  expect(container.querySelector('.x-cc .on')?.textContent).toBe('from');
  fireEvent.click(screen.getByLabelText('Full screen'));
  expect(full).toHaveBeenCalledOnce();
});

test('video: the diagram builds as the guides speak, inside its zones, with failures marked', () => {
  const sc = play.scenes[1];
  expect([...shown(sc, -1)]).toEqual(['app']);
  expect([...shown(sc, 0)].sort()).toEqual(['app', 'srv']);
  const at = place(sc);
  const z = at.zones.cloud;
  const s = at.parts.srv;
  expect(s.x > z.x && s.x < z.x + z.w && s.y > z.y && s.y < z.y + z.h).toBe(true);
  expect(at.parts.app.x).toBeLessThan(at.parts.srv.x);
  const { container } = render(<VideoPlayer lesson={play} />);
  fireEvent.click(screen.getByText('Next scene'));
  // The previous scene may still be fading out, so take the newest diagram.
  const svg = [...container.querySelectorAll('svg.x-diagram')].at(-1)!;
  expect(svg.getAttribute('aria-label')).toBe('Diagram: APP, SRV. APP deploy SRV (fails). Highlighted: SRV.');
  expect(svg.querySelectorAll('.part').length).toBe(2);
  expect(svg.querySelector('.part.focus .part-label')?.textContent).toBe('SRV');
  expect(svg.querySelector('.l-broken .fail')).toBeTruthy();
  expect(svg.querySelector('.z-cloud text')?.textContent).toBe('Cloud');
});

test('video and text made in the old style ask for a new session instead of breaking', () => {
  const old = { title: 'Old', scenes: [{ background: 'city', caption: 'C', narration: 'Once.', actors: [] }] };
  render(<VideoPlayer lesson={old as unknown as VideoLesson} />);
  expect(screen.getByText(/earlier style/)).toBeTruthy();
  cleanup();
  render(<TextView lesson={{ title: 'Old', story: ['Once'] } as unknown as TextLesson} />);
  expect(screen.getByText(/earlier style/)).toBeTruthy();
});

test('text explainer shows the formula, comparison, before and after, and the guides talking', () => {
  const lesson: TextLesson = {
    title: 'Docker, explained', hook: 'Why it matters.', definition: 'A packaging tool.',
    formula: ['App', 'Code', 'A container'],
    analogy: { name: 'A shipping container', explanation: 'Packed once.', pairs: [{ everyday: 'Goods', technical: 'Your app' }] },
    before: ['Drift'], after: ['Same everywhere'], steps: [{ title: 'Build', detail: 'Package it.' }],
    scenario: ['Maya: It fails on the server.', 'Nova: Ship the environment too.'],
    applications: [{ title: 'Web apps', detail: 'Same build everywhere.' }], key_points: ['Build once.'],
  };
  const guides = [{ id: 1, name: 'Maya', kind: 'mentor', emoji: '', role: 'Tech Mentor' }];
  const { container } = render(<TextView lesson={lesson} guides={guides} />);
  expect(screen.getByLabelText('App plus Code equals A container')).toBeTruthy();
  expect(screen.getByText('Think of it like a shipping container')).toBeTruthy();
  expect(screen.getByText('Drift')).toBeTruthy();
  expect(container.querySelectorAll('.said .avatar').length).toBe(1);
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

const topicList = [
  { id: 1, title: 'Docker', emoji: '🐳', description: 'Containers', optional: false, parent: null },
  { id: 2, title: 'Linux', emoji: '🐧', description: 'The OS', optional: false, parent: null },
];
/** A small fake server for the whole app, signed in as Sandhya. */
function server(extra: Record<string, unknown> = {}) {
  const routes: Record<string, unknown> = {
    '/auth/me/': { user: { id: 1, email: 's@example.com', name: 'Sandhya' } },
    '/topics/': topicList,
    '/sessions/': [{ id: 5, title: 'Docker', topic: 1, scan: null, characters: [], created_at: '2026-12-01T10:00:00Z', modes: ['text', 'voice'] }],
    '/progress/': { topics_started: 1, topics_completed: 0, lessons: 2, questions: 1, streak: 3, points: 25, overall: 67 },
    '/topics/1/': { ...topicList[0], subtopics: [], parent_title: '', can_suggest: false },
    '/characters/': [],
    ...extra,
  };
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/api/, '').split('?')[0];
    if (init?.method === 'POST' && path === '/topics/') return json(201, { ...topicList[0], id: 9, title: 'Rust' });
    return path in routes ? json(200, routes[path]) : json(404, { detail: 'Not found' });
  });
}
const at = (path: string) => window.history.pushState({}, '', path);

test('dashboard: hero search, recent activity, progress and popular topics', async () => {
  server();
  at('/');
  render(<App />);
  expect(await screen.findByText('Sandhya')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('stories you understand');
  // One search on the home page: the big one in the hero.
  expect(screen.getAllByLabelText('Search any topic')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Scan with camera' }).getAttribute('href')).toBe('/scan?camera=1');
  expect((await screen.findByRole('link', { name: 'Resume Docker' })).getAttribute('href')).toBe('/sessions/5?mode=video');
  expect(screen.getByText(/2 of 3 lessons/)).toBeTruthy();
  expect(await screen.findByRole('progressbar', { name: 'Overall progress 67%' })).toBeTruthy();
  expect(screen.getByText(/3-day streak/)).toBeTruthy();
  expect(screen.getAllByRole('link', { name: /Docker/ }).some((a) => a.getAttribute('href') === '/topics/1')).toBe(true);
  expect(fetchMock.mock.calls.some((c) => /\/api\/progress\/\?tz=-?\d+/.test(String(c[0])))).toBe(true);
});

test('dashboard: a learning mode card carries the mode through to the topic', async () => {
  server();
  at('/');
  render(<App />);
  fireEvent.click(await screen.findByText('Voice Story'));
  expect(await screen.findByText('Pick a topic for your voice story.')).toBeTruthy();
  const docker = (await screen.findAllByRole('link')).find((a) => a.getAttribute('href')?.startsWith('/topics/1'));
  expect(docker?.getAttribute('href')).toBe('/topics/1?mode=voice');
});

test('search: finds a topic as you type, or starts a new one', async () => {
  server();
  at('/');
  render(<App />);
  const box = await screen.findByLabelText('Search any topic');
  fireEvent.change(box, { target: { value: 'dock' } });
  fireEvent.click(screen.getByRole('option', { name: /Docker/ }));
  expect(await screen.findByRole('heading', { name: /Docker/, level: 1 })).toBeTruthy();
  expect(window.location.pathname).toBe('/topics/1');
  // Away from home, the search moves to the top bar.
  const top = screen.getByLabelText('Search any topic');
  expect(top).not.toBe(box);
  fireEvent.change(top, { target: { value: 'Rust' } });
  fireEvent.submit(top.closest('form')!);
  await waitFor(() => expect(window.location.pathname).toBe('/topics/9'));
  const post = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST')!;
  expect(JSON.parse(post[1].body).title).toBe('Rust');
});

test('auth page: one clear Log in / Sign up switch, with the top-right button doing the same', async () => {
  fetchMock.mockImplementation(async (url: string) => (String(url).includes('/auth/me/') ? json(200, { user: null }) : json(404, {})));
  at('/');
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Log in' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  const top = within(screen.getByRole('navigation', { name: 'Account' }));
  fireEvent.click(top.getByRole('button', { name: 'Sign up' }));
  expect(screen.getByRole('heading', { name: 'Welcome to Talevya' })).toBeTruthy();
  expect(screen.queryByText(/Create your free account/)).toBeNull();
  expect(screen.getByRole('tab', { name: 'Sign up' }).getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy();
  // The top-right button now offers the other way back.
  fireEvent.click(top.getByRole('button', { name: 'Log in' }));
  expect(screen.queryByLabelText('Name')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Sign up' }));
  expect(screen.getByLabelText('Name')).toBeTruthy();
});

test('auth page: the password can be shown, and no strength rating appears', async () => {
  fetchMock.mockImplementation(async (url: string) => (String(url).includes('/auth/me/') ? json(200, { user: null }) : json(404, {})));
  at('/');
  render(<App />);
  const password = (await screen.findByLabelText('Password')) as HTMLInputElement;
  expect(password.type).toBe('password');
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  expect(password.type).toBe('text');
  fireEvent.click(screen.getByRole('tab', { name: 'Sign up' }));
  expect((screen.getByLabelText('Password') as HTMLInputElement).type).toBe('password');
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Longer-Pass-2026' } });
  expect(screen.queryByText(/Password strength/)).toBeNull();
});

test('auth page: switching between Log in and Sign up starts with empty fields', async () => {
  fetchMock.mockImplementation(async (url: string) => (String(url).includes('/auth/me/') ? json(200, { user: null }) : json(404, {})));
  at('/');
  render(<App />);
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'me@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-pass' } });
  fireEvent.click(screen.getByRole('tab', { name: 'Sign up' }));
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('');
  expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sandhya' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Account' })).getByRole('button', { name: 'Log in' }));
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('');
});

test('profile: edit your details, save them, and the top bar follows', async () => {
  const profile = {
    name: 'Sandhya', email: 's@example.com', joined: '2026-12-01', role: '', level: 'beginner', goal: '', bio: '',
    interests: [], color: '#5b47e0', colors: ['#5b47e0', '#0d9488'],
  };
  server({ '/auth/profile/': profile });
  const base = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (init?.method === 'PATCH'
    ? json(200, { ...profile, ...JSON.parse(String(init.body)) }) : base(url, init)));
  at('/profile');
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Sandhya', level: 1 })).toBeTruthy();
  expect(screen.getByText(/Joined/)).toBeTruthy();
  expect(screen.getByText(/20% complete/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Edit profile/ }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sandy R' } });
  fireEvent.change(screen.getByLabelText('What you do'), { target: { value: 'Student' } });
  fireEvent.click(screen.getByLabelText(/Moderate/));
  fireEvent.click(await screen.findByRole('button', { name: 'Add Docker' }));
  fireEvent.click(screen.getByRole('button', { name: 'Colour #0d9488' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  expect(await screen.findByText('✓ Profile saved')).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(screen.getByText('Student')).toBeTruthy();
  expect(screen.getByText('Docker', { selector: '.chip' })).toBeTruthy();
  const body = JSON.parse(fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH')![1].body);
  expect(body).toMatchObject({ name: 'Sandy R', role: 'Student', level: 'intermediate', interests: ['Docker'], color: '#0d9488' });
  expect(screen.getByRole('heading', { name: 'Sandy R', level: 1 })).toBeTruthy();
  expect(document.querySelector('.user-name')?.textContent).toBe('Hello, Sandy');
});

test('my progress: overall gauge, weekly report, active goals and recommendations', async () => {
  const week = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
    .map((day, i) => ({ day, lessons: i === 6 ? 2 : 0, questions: i === 6 ? 1 : 0 }));
  server({
    '/progress/': { topics_started: 1, topics_completed: 0, lessons: 2, questions: 1, streak: 1, points: 25, overall: 67, week },
    '/auth/profile/': { name: 'Sandhya', email: 's@example.com', joined: '2026-12-01', role: '', level: 'beginner', goal: 'Get a DevOps job', bio: '', interests: ['Linux'], color: '#5b47e0', colors: [] },
  });
  at('/progress');
  render(<App />);
  expect(await screen.findByRole('img', { name: 'Overall progress: 67%' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Activity this week: 3 in total' })).toBeTruthy();
  expect(screen.getByRole('table').textContent).toContain('2');
  expect(await screen.findByText('🎯 Get a DevOps job')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Docker progress: 67%' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe('/sessions/5?mode=video');
  const start = await screen.findAllByRole('link', { name: 'Start module' });
  expect(start.map((a) => a.getAttribute('href'))).toEqual(['/topics/2']);
});

test('lesson page: switching difficulty asks for a lesson at that level and keeps the others', async () => {
  const base = { id: 5, title: 'Docker', topic: 1, scan: null, characters: [], created_at: '2026-12-01T10:00:00Z',
    source_text: '', concepts: [], diagrams: [], messages: [], pictures: [] };
  const beginner = { ...base, level: 'beginner', made: { beginner: [], intermediate: [], advanced: ['text'] }, lessons: {} };
  const advanced = { ...beginner, level: 'advanced', lessons: { text: { title: 'Docker internals' } } };
  server({ '/sessions/5/': beginner });
  const patches: unknown[] = [];
  const fallback = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') { patches.push(JSON.parse(String(init.body))); return json(200, advanced); }
    return fallback(url, init);
  });
  at('/sessions/5');
  render(<App />);
  const group = await screen.findByRole('group', { name: 'Difficulty level' });
  expect(within(group).getByRole('button', { name: 'Beginner' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('heading', { name: 'Text · Beginner' })).toBeTruthy();
  // The advanced text lesson is already made, so it is marked ready.
  expect(within(group).getByLabelText('Advanced text lesson ready')).toBeTruthy();
  fireEvent.click(within(group).getByRole('button', { name: /Advanced/ }));
  await waitFor(() => expect(patches).toEqual([{ level: 'advanced' }]));
  expect((await screen.findAllByText('Docker internals')).length).toBeGreaterThan(0);
  expect(within(group).getByRole('button', { name: /Advanced/ }).getAttribute('aria-pressed')).toBe('true');
});

test('search: finds topics by other names, ranks the best first and ignores matches inside words', () => {
  const t = (id: number, title: string, keywords = '', parent: number | null = null) =>
    ({ id, title, keywords, parent, description: '', emoji: '', optional: false });
  const topics = [
    t(1, 'Artificial Intelligence', 'AI, artificial intelligence'),
    t(2, 'Machine Learning', 'ML', 1),
    t(3, 'Generative AI', 'GenAI', 1),
    t(4, 'Email Security'),
    t(5, 'JavaScript', 'JS, ECMAScript'),
    t(6, 'Kubernetes', 'k8s'),
  ];
  const titles = (q: string) => searchTopics(topics, q).map((x) => x.title);
  expect(titles('AI')).toEqual(['Artificial Intelligence', 'Generative AI']);
  expect(titles('ml')).toEqual(['Machine Learning']);
  expect(titles('js')).toEqual(['JavaScript']);
  expect(titles('K8S')).toEqual(['Kubernetes']);
  expect(titles('learn')).toEqual(['Machine Learning']);
  expect(titles('rtificial')).toEqual(['Artificial Intelligence']);
  expect(titles('zzz')).toEqual([]);
});

const boxScene = scene('diagram', 'What goes in the box', [
  ['g1', 'Your code, libraries and settings come first.', ['code', 'libs', 'conf'], 'image'],
  ['g1', 'Docker packs them into one image.', ['image'], 'run'],
  ['g1', 'The engine starts it for you.', [], 'image'],
  ['g1', 'And that is the whole idea.', [], 'run'],
  ['g1', 'Nothing here names a box.', [], 'ghost'],
], {
  parts: [
    { id: 'code', label: 'Code', icon: 'code', zone: '' }, { id: 'libs', label: 'Library', icon: 'library', zone: '' },
    { id: 'conf', label: 'Settings', icon: 'settings', zone: '' }, { id: 'image', label: 'Image', icon: 'container', zone: '' },
    { id: 'run', label: 'Container', icon: 'rocket', zone: '' }, { id: 'eng', label: 'Docker Engine', icon: 'server', zone: '' },
  ],
  links: [{ source: 'code', target: 'image', label: '', style: 'flow' }, { source: 'image', target: 'run', label: '', style: 'flow' }],
});

test('diagram: the highlight follows what the sentence names, not a wrong focus from the AI', () => {
  const hot = (line: number) => [...highlighted(boxScene, line, 'Docker in 60 seconds')].sort();
  // Names three parts (one in the plural) although the AI said "image".
  expect(hot(0)).toEqual(['code', 'conf', 'libs']);
  // Names the image although the AI said "container".
  expect(hot(1)).toEqual(['image']);
  // "the engine" is the one part with that word in its label.
  expect(hot(2)).toEqual(['eng']);
  // Names no part: the AI's focus is used, and a focus that is not a part is ignored.
  expect(hot(3)).toEqual(['run']);
  expect(hot(4)).toEqual([]);
});

test('diagram: boxes that have not appeared yet are not highlighted early, and numbered boxes all count', () => {
  const sc = scene('diagram', 'Before and after', [
    ['g1', 'Your app works on your laptop.', ['dev'], 'dev'],
    ['g1', 'Later, your laptop again, with the fix.', ['dev2'], ''],
    ['g1', 'Servers start as many containers as needed.', [], 'c2'],
  ], {
    parts: [
      { id: 'dev', label: 'Your laptop', icon: 'laptop', zone: '' }, { id: 'dev2', label: 'Your laptop', icon: 'laptop', zone: '' },
      { id: 'c1', label: 'Container 1', icon: 'container', zone: '' }, { id: 'c2', label: 'Container 2', icon: 'container', zone: '' },
    ],
  });
  expect([...highlighted(sc, 0)]).toEqual(['dev']);
  // Both laptops are on screen and the AI picked none: both are named, so both glow.
  expect([...highlighted(sc, 1)].sort()).toEqual(['dev', 'dev2']);
  // With the AI's pick, only that laptop glows.
  const picked = { ...sc, lines: sc.lines.map((x, i) => (i === 1 ? { ...x, focus: 'dev2' } : x)) };
  expect([...highlighted(picked, 1)]).toEqual(['dev2']);
  expect([...highlighted(sc, 2)].sort()).toEqual(['c1', 'c2']);
});

test('diagram: highlighted boxes glow and are always visible, the others step back', () => {
  const { container } = render(<SceneDiagram scene={boxScene} line={2} reduced topic="Docker in 60 seconds" />);
  const svg = container.querySelector('svg')!;
  // The engine was never brought in by "show", but it is being talked about, so it is on screen and glowing.
  expect([...svg.querySelectorAll('.part.focus .part-label')].map((e) => e.textContent)).toEqual(['Docker Engine']);
  expect(svg.querySelectorAll('.part.focus .halo')).toHaveLength(1);
  expect(svg.querySelectorAll('.part.dim').length).toBeGreaterThan(0);
  expect(svg.getAttribute('aria-label')).toContain('Highlighted: Docker Engine.');
  cleanup();
  const first = render(<SceneDiagram scene={boxScene} line={1} reduced topic="Docker in 60 seconds" />).container;
  expect(first.querySelector('.link.hot')).toBeNull();
  expect(first.querySelectorAll('.link.dim').length).toBeGreaterThan(0);
});

test('video: the board can switch from the picture to the highlighted diagram, and the choice stays', () => {
  fetchMock.mockImplementation(async () => json(201, {}));
  const { container } = render(<VideoPlayer lesson={play} session={7} pictures={['0:0', '0:1', '1:0']} />);
  // The title scene has no diagram, so there is nothing to switch.
  expect(screen.queryByRole('group', { name: 'Show on the board' })).toBeNull();
  fireEvent.click(screen.getByText('Next scene'));
  const board = screen.getByRole('group', { name: 'Show on the board' });
  const picture = within(board).getByRole('button', { name: /Picture/ });
  const diagram = within(board).getByRole('button', { name: /Diagram/ });
  expect(picture.getAttribute('aria-pressed')).toBe('true');
  expect(container.querySelector('.x-doodle')).toBeTruthy();
  fireEvent.click(diagram);
  expect(diagram.getAttribute('aria-pressed')).toBe('true');
  const svg = [...container.querySelectorAll('svg.x-diagram')].at(-1)!;
  expect(svg.querySelector('.part.focus .part-label')?.textContent).toBe('SRV');
  // Going back and forth between scenes keeps the diagram.
  fireEvent.click(screen.getByText('Previous scene'));
  fireEvent.click(screen.getByText('Next scene'));
  expect(within(screen.getByRole('group', { name: 'Show on the board' })).getByRole('button', { name: /Diagram/ })
    .getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(within(screen.getByRole('group', { name: 'Show on the board' })).getByRole('button', { name: /Picture/ }));
  expect([...container.querySelectorAll('.x-doodle')].at(-1)?.getAttribute('src')).toBe('/api/sessions/7/pictures/1/0/');
});

test('video: on a line without a picture the diagram shows and Picture cannot be chosen', () => {
  fetchMock.mockImplementation(async () => json(502, {}));
  render(<VideoPlayer lesson={play} session={7} pictures={['0:0', '0:1']} />);
  fireEvent.click(screen.getByText('Next scene'));
  const board = screen.getByRole('group', { name: 'Show on the board' });
  expect((within(board).getByRole('button', { name: /Picture/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(within(board).getByRole('button', { name: /Diagram/ }).getAttribute('aria-pressed')).toBe('true');
});

test('diagram: a distinctive word of a box name counts, but not the topic name or common words', () => {
  const sc = scene('analogy', 'Like an orchestra', [
    ['g1', 'The conductor brings in a substitute immediately.', [], 'sub'],
    ['g1', 'Kubernetes restarts every container for you.', [], ''],
  ], {
    parts: [
      { id: 'cond', label: 'Conductor', icon: 'user', zone: '' },
      { id: 'sub', label: 'Substitute player', icon: 'user', zone: '' },
      { id: 'kc', label: 'Kubernetes cluster', icon: 'network', zone: '' },
    ],
  });
  expect([...highlighted(sc, 0, 'Kubernetes basics')].sort()).toEqual(['cond', 'sub']);
  // "Kubernetes" is the topic, so it does not light up "Kubernetes cluster" on its own.
  expect([...highlighted(sc, 1, 'Kubernetes basics')]).toEqual([]);
});

test('diagram: long names wrap onto two lines and zones are as wide as their names', () => {
  expect(wrap('etcd key-value store', 14)).toEqual(['etcd key-value', 'store']);
  expect(wrap('Errors returned to all the users', 13)).toEqual(['Errors', 'returned to…']);
  const sc = scene('diagram', 'Busy', [['g1', 'Look.']], {
    zones: [{ id: 'w', label: 'Worker nodes in the production cluster', style: 'cluster' }],
    parts: [{ id: 'n', label: 'Worker node one', icon: 'server', zone: 'w' }, { id: 'u', label: 'Users', icon: 'user', zone: '' }],
    links: [{ source: 'u', target: 'n', label: 'requests from many users', style: 'flow' }],
  });
  const at = place(sc);
  expect(at.parts.n.lines).toEqual(['Worker node', 'one']);
  expect(at.zones.w.w).toBeGreaterThanOrEqual(at.zones.w.tab + 28);
  expect(at.zones.w.label.endsWith('…')).toBe(true);
  expect(at.links[0].lines.length).toBe(2);
  const { container } = render(<SceneDiagram scene={sc} line={0} reduced />);
  expect([...container.querySelectorAll('.part-label tspan')].map((t) => t.textContent)).toEqual(['Worker node', 'one', 'Users']);
});

test('video: a scene with nothing to draw shows a title card instead of an empty board', () => {
  const { container } = render(<VideoPlayer lesson={play} />);
  expect(container.querySelector('.x-titlecard')?.textContent).toContain('Docker in 60 seconds');
  expect(container.querySelector('.x-titlecard')?.textContent).toContain('with Maya and Nova');
  expect(screen.queryByRole('group', { name: 'Show on the board' })).toBeNull();
});
