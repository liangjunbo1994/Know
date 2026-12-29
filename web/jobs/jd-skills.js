'use strict';
const sections = [...document.querySelectorAll('article section')];
const directory = [...document.querySelectorAll('.directory a')];
const jump = document.getElementById('jump');
const notes = document.getElementById('notes');

function updatePosition() {
  const offset = jump.offsetHeight + 12;
  let index = sections.findLastIndex(section => section.getBoundingClientRect().top <= offset);
  if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
    // 靠近页底时，多条技能可能同时可见，优先保留点击的锚点。
    const target = sections.findIndex(section => '#' + section.id === location.hash &&
      section.getBoundingClientRect().top >= offset - 15);
    index = target === -1 ? sections.length - 1 : target;
  }
  index = Math.max(0, index);
  if (directory[index].hasAttribute('aria-current') && jump.selectedIndex === index) return;
  directory.forEach(link => link.removeAttribute('aria-current'));
  directory[index].setAttribute('aria-current', 'location');
  jump.selectedIndex = index;
}
function followAnchor() {
  if (location.hash === '#notes') notes.open = true;
  updatePosition();
}
jump.addEventListener('change', () => {
  if (location.hash === '#' + jump.value) document.getElementById(jump.value).scrollIntoView();
  else location.hash = jump.value;
});
window.addEventListener('scroll', updatePosition, {passive:true});
window.addEventListener('resize', updatePosition);
window.addEventListener('hashchange', followAnchor);
document.addEventListener('toggle', updatePosition, true);
followAnchor();

const feedback = document.getElementById('feedback');
let feedbackTimer;
async function copySkills(items) {
  const text = items.map(item => item.querySelector('h2').textContent + '\n' +
    item.querySelector('p').textContent).join('\n\n');
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = items.length === 1 ? '已复制这条技能' : '已复制全部八条技能';
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 1800);
  } catch {
    const dialog = document.querySelector('dialog');
    const field = dialog.querySelector('textarea');
    field.value = text;
    dialog.showModal();
    field.select();
  }
}
document.getElementById('copy-all').addEventListener('click', () => copySkills(sections));
for (const section of sections) {
  section.querySelector('button').addEventListener('click', () => copySkills([section]));
}
