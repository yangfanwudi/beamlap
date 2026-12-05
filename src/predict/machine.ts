export type Mode = 'explore' | 'predict';
export type PredictStatus = 'asking' | 'revealed';
export type QuestionKind = 'Q1' | 'Q2';
export type Side = 'top' | 'bottom';

export type Answer = { kind: 'Q1'; x: number } | { kind: 'Q2'; side: Side };

export interface PredictState {
  mode: Mode;
  status: PredictStatus;
  question: QuestionKind | null;
  answer: Answer | null;
}

/** 预测模式下不渲染拖拽手柄。 */
export function canDrag(mode: Mode): boolean {
  return mode === 'explore';
}

/** 预测模式下不挂载探针。 */
export function canProbe(mode: Mode): boolean {
  return mode === 'explore';
}

export function initialState(): PredictState {
  return { mode: 'explore', status: 'asking', question: null, answer: null };
}

/** 进入预测：只保留梁、支座、荷载 glyph 与题卡。已在同一题提问态时保持不变。 */
export function enterPredict(state: PredictState, question: QuestionKind): PredictState {
  if (state.mode === 'predict' && state.status === 'asking' && state.question === question) {
    return state;
  }
  return { mode: 'predict', status: 'asking', question, answer: null };
}

/** 记录答案（尚未揭晓）。 */
export function submitAnswer(state: PredictState, answer: Answer): PredictState {
  if (state.mode !== 'predict' || state.status !== 'asking') return state;
  return { ...state, answer };
}

/** 揭晓。 */
export function reveal(state: PredictState): PredictState {
  if (state.mode !== 'predict' || state.answer == null) return state;
  return { ...state, status: 'revealed' };
}

/** 退出预测，回到 explore，保留当前梁；已在 explore 时保持不变。 */
export function exitPredict(state: PredictState): PredictState {
  if (state.mode === 'explore') return state;
  return { mode: 'explore', status: 'asking', question: null, answer: null };
}

/** 换一道题（同一 preset 或同型 preset）；不在预测模式时保持不变。 */
export function nextQuestion(state: PredictState, question: QuestionKind): PredictState {
  if (state.mode !== 'predict') return state;
  return { mode: 'predict', status: 'asking', question, answer: null };
}
