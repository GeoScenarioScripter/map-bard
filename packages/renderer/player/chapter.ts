/** A separate scroll stop. The adjacent scene retains its authored ID, duration and trigger. */
export type Chapter = { captureId: string; title: string };

export function addChapter(
  scene: HTMLElement,
  chapter: Chapter,
  number: number,
  measure: () => void,
) {
  const section = document.createElement('section');
  section.className = 'mb-chapter';
  section.dataset.chapterId = chapter.captureId;
  const panel = document.createElement('div');
  panel.className = 'mb-chapter-panel';
  const numberLabel = document.createElement('p');
  numberLabel.textContent = 'Chapter ' + number;
  const heading = document.createElement('h2');
  heading.textContent = chapter.title;
  heading.tabIndex = -1;
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Explore chapter';
  next.addEventListener('click', () => {
    scene.scrollIntoView({ block: 'start', behavior: 'instant' });
    measure();
    const sceneHeading = scene.querySelector('h2');
    if (sceneHeading) {
      sceneHeading.tabIndex = -1;
      sceneHeading.focus({ preventScroll: true });
    }
  });
  panel.append(numberLabel, heading, next);
  section.append(panel);
  scene.before(section);
  return { section, panel, heading, captureId: chapter.captureId };
}

/** The viewport centre crosses a title stop independently of data scene triggers. */
export function atChapter(top: number, bottom: number, viewportHeight: number) {
  return top <= viewportHeight / 2 && bottom > viewportHeight / 2;
}
