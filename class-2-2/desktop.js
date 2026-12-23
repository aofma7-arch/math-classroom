const folderLabels = {
  materials: '오늘 수업자료',
  downloads: '전체 수업자료',
  notices: '공지사항',
  schedule: '공개 일정',
  about: '수업방 소개',
  'search-panel': '자료 검색'
};
const folderWindow = document.getElementById('folder-window');
let previousFolderButton = null;

function openFolder(id, trigger = null) {
  if (!Object.hasOwn(folderLabels, id)) return;
  if (trigger) previousFolderButton = trigger;
  document.querySelectorAll('.folder-panel').forEach(panel => {
    panel.hidden = panel.id !== id;
  });
  document.getElementById('window-title').textContent = folderLabels[id];
  if (!folderWindow.open) folderWindow.showModal();
  history.replaceState(null, '', '#' + id);
  if (id === 'search-panel') document.getElementById('query').focus();
  else document.getElementById('close-window').focus();
}
document.querySelectorAll('[data-folder]').forEach(button => {
  button.addEventListener('click', () => openFolder(button.dataset.folder, button));
});
document.getElementById('close-window').addEventListener('click', () => folderWindow.close());
folderWindow.addEventListener('close', () => {
  history.replaceState(null, '', location.pathname + location.search);
  previousFolderButton?.focus();
});
window.addEventListener('hashchange', () => openFolder(location.hash.slice(1)));
const requestedFolder = location.hash.slice(1);
if (Object.hasOwn(folderLabels, requestedFolder)) openFolder(requestedFolder);
const date = new Date();
document.getElementById('local-date').dateTime = today();
document.getElementById('local-date').textContent = new Intl.DateTimeFormat('ko-KR', {month:'long',day:'numeric',weekday:'short'}).format(date);
