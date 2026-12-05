import './styles/tokens.css';
import { DEFAULT_PRESET_ID, PRESETS, getPreset, recommend } from './data/presets';
import { applyPreset, clampX, mountDrag, snapX, updatePointLoad } from './interact/drag';
import { numericFields, parseNumber, setNumeric, type NumericKey } from './interact/numeric';
import { judgeAnswer, type Verdict } from './predict/judge';
import {
  enterPredict,
  exitPredict,
  initialState,
  nextQuestion,
  reveal,
  submitAnswer,
  type Answer,
  type PredictState,
  type QuestionKind,
  type Side,
} from './predict/machine';
import { pickQuestion, type Question } from './predict/quiz';
import { diagnose, type Diagnosis, type SignConvention } from './rules/diagnose';
import { decodeShare, encodeShare } from './share/url';
import { solve } from './solver';
import type { Beam, SolverResult } from './types';
import { showToast } from './ui/toast';
import { mountTutorial, type TutorialHandle } from './ui/tutorial';
import { VIEW, fmt, pxToX } from './view/layout';
import { mountProbe, type ProbeHandle } from './view/probe';
import { renderScene } from './view/render';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);
}

function beamTypeLabel(beam: Beam): string {
  return beam.type === 'simple' ? '简支' : '悬臂';
}

function loadLabel(beam: Beam): string {
  const kind = beam.loads[0]?.kind;
  return kind === 'point' ? '集中力' : kind === 'udl' ? '均布' : kind === 'moment' ? '力偶' : '三角分布';
}

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('缺少 #app 容器');

app.innerHTML = `
  <header class="hero" data-hero></header>
  <div data-tutorial-host></div>
  <div class="toolbar" data-toolbar></div>
  <div class="stage" data-stage>
    <div data-scene></div>
    <div class="probe-readout" data-probe-readout></div>
  </div>
  <div data-panel-host></div>
  <div data-question-host></div>
  <div class="sign-panel" data-sign></div>
  <div class="footer">静定梁 · 纯前端 · 对错由求解器判定</div>
  <div data-toast-host></div>
`;

const heroHost = app.querySelector<HTMLElement>('[data-hero]')!;
const tutorialHost = app.querySelector<HTMLElement>('[data-tutorial-host]')!;
const toolbarHost = app.querySelector<HTMLElement>('[data-toolbar]')!;
const stage = app.querySelector<HTMLElement>('[data-stage]')!;
const sceneHost = app.querySelector<HTMLElement>('[data-scene]')!;
const readout = app.querySelector<HTMLElement>('[data-probe-readout]')!;
const panelHost = app.querySelector<HTMLElement>('[data-panel-host]')!;
const questionHost = app.querySelector<HTMLElement>('[data-question-host]')!;
const signHost = app.querySelector<HTMLElement>('[data-sign]')!;

interface AppState extends PredictState {
  presetId: string;
  beam: Beam;
  result: SolverResult;
  questionObj: Question | null;
  pendingX: number | null;
  verdict: Verdict | null;
  diagnosis: Diagnosis | null;
  studentX: number | null;
  signConvention: SignConvention;
  /** 本轮预测战绩：进预测清零、揭晓累加、退出清零。 */
  score: { right: number; wrong: number };
}

const startBeam = applyPreset(getPreset(DEFAULT_PRESET_ID)!.beam);
const state: AppState = {
  ...initialState(),
  presetId: DEFAULT_PRESET_ID,
  beam: startBeam,
  result: solve(startBeam),
  questionObj: null,
  pendingX: null,
  verdict: null,
  diagnosis: null,
  studentX: null,
  signConvention: 'sagging-positive',
  score: { right: 0, wrong: 0 },
};

let probe: ProbeHandle | null = null;
let tutorial: TutorialHandle | null = null;

function setPreset(id: string): void {
  const preset = getPreset(id);
  if (!preset) return;
  state.presetId = id;
  state.beam = applyPreset(preset.beam);
  state.result = solve(state.beam);
}

function renderSceneOnly(): void {
  const s = state;
  const revealed = s.mode === 'predict' && s.status === 'revealed';
  const showDiagrams = s.mode === 'explore' || revealed;
  const preset = getPreset(s.presetId);
  sceneHost.innerHTML = renderScene(s.beam, s.result, {
    showDiagrams,
    reveal: revealed ? 0 : 1,
    studentX: s.studentX,
    correctX: revealed ? s.result.maxAbsM.x : null,
    showDragHandle: s.mode === 'explore',
    pickBand: s.mode === 'predict' && s.status === 'asking' && s.question === 'Q1',
    diagMark: revealed && s.diagnosis ? s.diagnosis.highlight : null,
    displaySign: s.signConvention === 'sagging-positive' ? 1 : -1,
    title: `梁鉴 BeamLab：${preset?.title ?? ''}`,
  });

  probe?.destroy();
  probe = null;
  const svg = sceneHost.querySelector<SVGSVGElement>('svg');
  if (svg && s.mode === 'explore') {
    readout.hidden = false;
    probe = mountProbe(svg, readout, s.beam, s.result);
  } else {
    readout.textContent = '';
    readout.hidden = true;
  }
}

function numericPanelHtml(): string {
  const fields = numericFields(state.beam);
  if (fields.length === 0) return '';
  const items = fields
    .map(
      (f) => `
      <label class="field">
        <span>${esc(f.label)}（${esc(f.unit)}）</span>
        <input type="number" step="0.1" data-numeric="${f.key}" value="${f.value}" />
      </label>`,
    )
    .join('');
  return `<div class="panel" data-panel>${items}</div>`;
}

const LOCK_NOTE = '图已锁定：探针、拖拽、数值输入都关闭。这是交互约束，不是防作弊。';

function kindSwitchHtml(): string {
  const q = state.question;
  return `
    <div class="options">
      <button class="btn" data-action="kind" data-kind="Q1"${q === 'Q1' ? ' disabled' : ''}>Q1 最大弯矩位置</button>
      <button class="btn" data-action="kind" data-kind="Q2"${q === 'Q2' ? ' disabled' : ''}>Q2 受拉侧</button>
    </div>`;
}

function scoreLineHtml(): string {
  return `<p class="score-line">本轮：${state.score.right} 对 ${state.score.wrong} 错</p>`;
}

function questionCardHtml(): string {
  const s = state;
  const q = s.questionObj;
  if (s.status === 'asking') {
    if (s.question === 'Q1') {
      const picked =
        s.pendingX == null
          ? '还没点：在梁上点一下你猜的危险截面'
          : `你点了 x = ${fmt(s.pendingX, 2)} m`;
      // 手机点不准：点过梁之后给 ±0.1 m 微调。
      const nudge =
        s.pendingX == null
          ? ''
          : `<div class="options">
          <button class="btn" data-action="nudge" data-delta="-0.1">◀ 0.1 m</button>
          <button class="btn" data-action="nudge" data-delta="0.1">0.1 m ▶</button>
        </div>`;
      return `
      <div class="question-card" data-question>
        <h2>${esc(q?.text ?? '')}</h2>
        ${scoreLineHtml()}
        <p class="lock-note">${esc(picked)}</p>
        ${nudge}
        <div class="options">
          <button class="btn primary" data-action="submit"${s.pendingX == null ? ' disabled' : ''}>提交</button>
          <button class="btn" data-action="exit">退出预测</button>
        </div>
        ${kindSwitchHtml()}
        <p class="lock-note">${LOCK_NOTE}</p>
      </div>`;
    }
    const options = (q?.options ?? [])
      .map((o) => `<button class="btn primary" data-action="answer" data-side="${o.side}">${esc(o.label)}</button>`)
      .join('');
    return `
      <div class="question-card" data-question>
        <h2>${esc(q?.text ?? '')}</h2>
        ${scoreLineHtml()}
        <div class="options">${options}</div>
        <div class="options">
          <button class="btn" data-action="exit">退出预测</button>
        </div>
        ${kindSwitchHtml()}
        <p class="lock-note">${LOCK_NOTE}</p>
      </div>`;
  }

  const v = s.verdict;
  const feedback = v?.correct
    ? `对了。最大 |M| 在 x = ${fmt(v.xStar, 2)} m，M = ${fmt(v.M, 2)} kN·m。`
    : s.answer?.kind === 'Q1'
      ? `差一点：你点的是 x = ${fmt(s.answer.x, 2)} m，真正的最危险截面在 x = ${fmt(v?.xStar ?? 0, 2)} m。`
      : '差一点。';
  const diag =
    s.diagnosis && !v?.correct ? `<p class="diagnose">${esc(s.diagnosis.text)}</p>` : '';
  const sameId = recommend(s.presetId, s.diagnosis?.code)[0];
  const samePreset = sameId ? getPreset(sameId) : undefined;
  const sameLabel = samePreset
    ? `再来一道同型：${beamTypeLabel(samePreset.beam)} + ${loadLabel(samePreset.beam)}`
    : '再来一道同型';
  return `
    <div class="question-card" data-question>
      <h2>${esc(q?.text ?? '')}</h2>
      ${scoreLineHtml()}
      <p class="feedback ${v?.correct ? 'ok' : 'bad'}">${esc(feedback)}</p>
      ${diag}
      <div class="options">
        <button class="btn primary" data-action="again">同一根梁换题型</button>
        <button class="btn" data-action="same">${esc(sameLabel)}</button>
        <button class="btn" data-action="share">复制这道题给别人</button>
        <button class="btn" data-action="exit">退出预测</button>
      </div>
    </div>`;
}

function renderAll(): void {
  const s = state;
  document.body.dataset.mode = s.mode;

  heroHost.innerHTML = `
    <h1>图先藏起来。你先猜，它再揭晓。</h1>
    <p>材料力学 · 梁内力训练台</p>
    <div class="cta">
      <button class="btn primary" data-action="predict">开始预测：最大弯矩在哪？</button>
      <button class="btn" data-action="explore">先自由拖一拖</button>
    </div>`;

  toolbarHost.innerHTML =
    s.mode === 'explore'
      ? `<label for="preset">示例梁</label>
         <select id="preset" data-preset>${PRESETS.map(
           (p) => `<option value="${p.id}"${p.id === s.presetId ? ' selected' : ''}>${esc(p.title)}</option>`,
         ).join('')}</select>
         <button class="btn" data-action="reset">重置这根梁</button>
         <span class="badge">探索</span>`
      : `<span class="badge locked">预测（图已锁定）</span>`;

  renderSceneOnly();

  panelHost.innerHTML = s.mode === 'explore' ? numericPanelHtml() : '';
  questionHost.innerHTML = s.mode === 'predict' ? questionCardHtml() : '';

  const positive = s.signConvention === 'sagging-positive' ? '下侧' : '上侧';
  signHost.innerHTML = `
    <span>本页约定：M&gt;0 = ${positive}受拉（弯矩图画在受拉侧）</span>
    <button class="btn" data-action="sign">切换符号约定</button>
    <span>只改标注的符号，弯矩图仍画在受拉侧</span>`;
}

function animateReveal(): void {
  const rect = sceneHost.querySelector<SVGRectElement>('[data-reveal-rect]');
  if (!rect) return;
  const full = VIEW.x1 - VIEW.x0 + 24;
  const start = performance.now();
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / 600);
    rect.setAttribute('width', String(full * t));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function syncHash(): void {
  if (state.mode === 'predict' && state.question) {
    history.replaceState(
      null,
      '',
      encodeShare({
        presetId: state.presetId,
        question: state.question,
        locked: true,
        beam: state.beam,
      }),
    );
  } else {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

function clearPredictExtras(): void {
  state.questionObj = null;
  state.pendingX = null;
  state.verdict = null;
  state.diagnosis = null;
  state.studentX = null;
}

const NO_FORCE_NOTE = '这根梁现在没有内力，先把荷载调大一点';

/** 荷载全为 0 之类：|M|max 退化到 0，出不了题。 */
function hasInternalForce(): boolean {
  return state.result.maxAbsM.value > 1e-9;
}

function startPredict(kind: QuestionKind): void {
  if (!getPreset(state.presetId)?.quizzable) {
    const next = recommend(state.presetId)[0];
    if (next) {
      setPreset(next);
      showToast('这个示例只演示不出题，已换到可出题的示例梁。');
    }
  }
  if (!hasInternalForce()) {
    showToast(NO_FORCE_NOTE);
    return;
  }
  let q = pickQuestion(state.beam, state.result, kind);
  if (!q) {
    showToast('这题有两个并列最优，换一道更清楚的。');
    const next = recommend(state.presetId)[0];
    if (next) setPreset(next);
    q = pickQuestion(state.beam, state.result, kind);
    if (!q) {
      showToast('这道题出不了，先回探索模式。');
      return;
    }
  }
  Object.assign(state, enterPredict(state, kind));
  clearPredictExtras();
  state.questionObj = q;
  state.score = { right: 0, wrong: 0 };
  tutorial?.destroy();
  tutorial = null;
  syncHash();
  renderAll();
}

/** 同一根梁换成指定题型。 */
function askKind(kind: QuestionKind): void {
  if (!hasInternalForce()) {
    showToast(NO_FORCE_NOTE);
    return;
  }
  const q = pickQuestion(state.beam, state.result, kind);
  if (!q) {
    showToast('这题有两个并列最优，换一道更清楚的。');
    return;
  }
  Object.assign(state, nextQuestion(state, kind));
  clearPredictExtras();
  state.questionObj = q;
  syncHash();
  renderAll();
}

/** 「再来一题」：同一根梁换题型（Q1↔Q2），preset 不变，避免背答案。 */
function askAgain(): void {
  askKind(state.question === 'Q1' ? 'Q2' : 'Q1');
}

function submit(answer: Answer): void {
  if (state.mode !== 'predict' || state.status !== 'asking' || !state.question) return;
  const verdict = judgeAnswer(state.question, answer, state.result);
  state.verdict = verdict;
  if (verdict.correct) state.score.right += 1;
  else state.score.wrong += 1;
  state.studentX = answer.kind === 'Q1' ? answer.x : null;
  state.diagnosis = verdict.correct
    ? null
    : diagnose({
        beam: state.beam,
        question: state.question,
        answer,
        xStar: verdict.xStar,
        M: verdict.M,
        signConvention: state.signConvention,
      });
  Object.assign(state, reveal(submitAnswer(state, answer)));
  renderAll();
  animateReveal();
}

function leavePredict(): void {
  Object.assign(state, exitPredict(state));
  clearPredictExtras();
  state.score = { right: 0, wrong: 0 };
  syncHash();
  renderAll();
}

async function shareLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(location.href);
    showToast('链接已复制。');
  } catch {
    showToast('复制失败，请手动复制地址栏链接。');
  }
}

app.addEventListener('click', (ev) => {
  const target = (ev.target as Element | null)?.closest<HTMLElement>('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'predict') startPredict('Q1');
  else if (action === 'explore') {
    if (state.mode === 'predict') leavePredict();
    stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (action === 'submit') {
    if (state.pendingX != null) submit({ kind: 'Q1', x: state.pendingX });
  } else if (action === 'answer') {
    const side = target.dataset.side as Side;
    submit({ kind: 'Q2', side });
  } else if (action === 'nudge') {
    if (state.pendingX == null) return;
    const delta = Number(target.dataset.delta);
    if (!Number.isFinite(delta)) return;
    state.pendingX = clampX(snapX(state.pendingX + delta), state.beam.L);
    renderAll();
  } else if (action === 'kind') {
    askKind(target.dataset.kind as QuestionKind);
  } else if (action === 'again') {
    askAgain();
  } else if (action === 'same') {
    const next = recommend(state.presetId, state.diagnosis?.code)[0];
    if (next) {
      setPreset(next);
      askKind(state.question ?? 'Q1');
    }
  } else if (action === 'share') {
    void shareLink();
  } else if (action === 'exit') {
    leavePredict();
  } else if (action === 'reset') {
    setPreset(state.presetId);
    renderAll();
  } else if (action === 'sign') {
    state.signConvention =
      state.signConvention === 'sagging-positive' ? 'hogging-positive' : 'sagging-positive';
    renderAll();
  }
});

app.addEventListener('input', (ev) => {
  const target = ev.target as HTMLInputElement;
  if (!target.matches('[data-numeric]')) return;
  const key = target.dataset.numeric as NumericKey;
  const field = numericFields(state.beam).find((f) => f.key === key);
  if (!field) return;
  state.beam = setNumeric(state.beam, key, parseNumber(target.value, field.value));
  state.result = solve(state.beam);
  renderSceneOnly();
});

app.addEventListener('change', (ev) => {
  const target = ev.target as HTMLInputElement | HTMLSelectElement;
  if (target.matches('[data-preset]')) {
    setPreset(target.value);
    renderAll();
  } else if (target.matches('[data-numeric]')) {
    renderAll();
  }
});

stage.addEventListener('pointerdown', (ev) => {
  if (state.mode !== 'predict' || state.status !== 'asking' || state.question !== 'Q1') return;
  const target = ev.target as Element | null;
  if (!target?.closest('[data-pick-band]')) return;
  const svg = sceneHost.querySelector<SVGSVGElement>('svg');
  const ctm = svg?.getScreenCTM();
  if (!ctm || ctm.a === 0) return;
  const px = (ev.clientX - ctm.e) / ctm.a;
  const x = Math.min(state.beam.L, Math.max(0, Math.round(pxToX(px, state.beam.L) * 10) / 10));
  state.pendingX = x;
  renderAll();
});

mountDrag(
  stage,
  () => state.beam,
  pxToX,
  (x) => {
    if (state.mode !== 'explore') return;
    state.beam = updatePointLoad(state.beam, x);
    state.result = solve(state.beam);
    renderSceneOnly();
  },
  () => renderAll(),
);

tutorial = mountTutorial(tutorialHost, () => {
  tutorial?.destroy();
  tutorial = null;
});

const decoded = decodeShare(location.hash, (id) => PRESETS.some((p) => p.id === id));
if (decoded.fallback && location.hash.length > 0) {
  showToast('这个链接的题目不存在，已回到示例梁。');
}
setPreset(decoded.presetId);
if (decoded.beam) {
  state.beam = applyPreset(decoded.beam);
  state.result = solve(state.beam);
}
renderAll();
if (decoded.locked) startPredict(decoded.question);
