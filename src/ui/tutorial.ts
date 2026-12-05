export interface TutorialHandle {
  destroy(): void;
}

/** 3 步教程（可跳过）。 */
export function mountTutorial(host: HTMLElement, onSkip: () => void): TutorialHandle {
  host.innerHTML = `
    <div class="tutorial" data-tutorial>
      <strong>3 步上手</strong>
      <ol>
        <li>拖一下集中力，看 V/M 怎么变</li>
        <li>点「开始预测」，图会藏起来</li>
        <li>在梁上点你猜的危险截面，答错会告诉你错在哪一类</li>
      </ol>
      <div><button class="btn" data-tutorial-skip>跳过教程</button></div>
    </div>`;
  const skip = host.querySelector<HTMLButtonElement>('[data-tutorial-skip]');
  skip?.addEventListener('click', onSkip);
  return {
    destroy: () => {
      skip?.removeEventListener('click', onSkip);
      host.replaceChildren();
    },
  };
}
