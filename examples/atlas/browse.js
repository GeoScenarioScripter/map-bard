/* global document */
const slides = [...document.querySelectorAll('.feature article')];
const controls = document.querySelector('.feature nav');
let active = 0;
function turn(direction) {
  slides[active].hidden = true;
  active = (active + direction + slides.length) % slides.length;
  slides[active].hidden = false;
  controls.querySelector('.step span').textContent = String(active + 1).padStart(2, '0');
  controls.style.setProperty('--position', (active + 1) / slides.length);
}
controls.hidden = false;
const [previous, next] = controls.querySelectorAll('button');
previous.addEventListener('click', () => turn(-1));
next.addEventListener('click', () => turn(1));
controls.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  }
});
