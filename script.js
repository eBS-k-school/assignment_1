const {
  storageKey, priorities, localDate, read, write, parseBackup, deadlineStatus, view,
} = TodoData;

const byId = id => document.getElementById(id);
const form = byId('todo-form');
const extraFields = byId('extra-fields');
const input = byId('todo-input');
const list = byId('todo-list');
const template = byId('todo-template');
const search = byId('todo-search');
const categoryFilter = byId('category-filter');
const sortOrder = byId('sort-order');
const listOptions = byId('list-options');
const compactToolbar = window.matchMedia('(max-width: 36rem), (pointer: coarse) and (max-width: 59.99rem) and (max-height: 38rem)');
const filterButtons = [...document.querySelectorAll('[data-filter]')];
const editDialog = byId('edit-dialog');
const editForm = byId('edit-form');
const importFile = byId('import-file');
const motion = createMotionSettings(byId('motion-toggle'));
createJstClock(byId('jst-clock'), motion);
createWaterTheme(byId('water-theme'), motion);
const waterField = createWaterField(byId('water-field'), motion, byId('show-fish'), byId('water-gauge'));
const taskMotion = createTaskMotion(list, byId('scene-effects'), waterField, motion);
const updateWaterGauge = createWaterGauge(byId('water-gauge'), byId('water-percent'), motion);

let todos = [];
let today = localDate();
let filter = 'all';
let removedTasks = [];
let editingTask = null;
let editReturnId = null;

function setMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function announce(message) {
  byId('announcement').textContent = message;
}

function showError(message) {
  setMessage(byId('error-message'), message);
  if (editDialog.open) setMessage(byId('edit-error'), message);
}

function readLatest() {
  try {
    const latest = read();
    showError('');
    return latest;
  } catch {
    showError('保存データを読み込めません。ブラウザの保存設定を確認してください。既存データは上書きされていません。');
    return null;
  }
}

function updateTasks(change, intent) {
  const latest = readLatest();
  if (!latest) return false;
  const updated = change(latest);
  if (!updated) {
    todos = latest;
    render();
    return false;
  }
  try {
    write(updated);
  } catch {
    showError('変更を保存できませんでした。ブラウザの保存設定や空き容量を確認してください。');
    return false;
  }
  todos = updated;
  render(intent);
  return true;
}

function refresh() {
  const latest = readLatest();
  if (latest) todos = latest;
  render();
}

function currentView() {
  return view(todos, {
    filter,
    query: search.value,
    category: categoryFilter.value,
    sort: sortOrder.value,
  }, today);
}

function option(value, text = value) {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}

function updateCategories(categories) {
  const selected = categoryFilter.value;
  byId('categories').replaceChildren(...categories.map(name => option(name)));
  const filterOptions = categories.map(name => option(name));
  if (selected && !categories.includes(selected)) filterOptions.push(option(selected));
  categoryFilter.replaceChildren(option('', 'すべての分類'), ...filterOptions);
  categoryFilter.value = selected;
  listOptions.toggleAttribute('data-filtered', Boolean(selected));
  byId('list-option-summary').textContent = selected ? '：' + selected : '';
}

function addTaskDetail(parent, text, variant, date) {
  const badge = document.createElement(date ? 'time' : 'span');
  badge.className = 'task-detail ' + variant;
  badge.textContent = text;
  if (date) badge.dateTime = date;
  parent.append(badge);
  return badge;
}

function taskElement(task) {
  const item = template.content.firstElementChild.cloneNode(true);
  const deadline = deadlineStatus(task, today);
  item.dataset.id = task.id;
  item.classList.toggle('completed', task.completed);
  const check = item.querySelector('[data-action="check"]');
  check.checked = task.completed;
  check.setAttribute('aria-label', task.text);
  item.querySelector('.todo-text').textContent = task.text;
  item.querySelector('.edit-button').setAttribute('aria-label', '編集：' + task.text);
  item.querySelector('.delete-button').setAttribute('aria-label', '削除：' + task.text);
  setMessage(item.querySelector('.todo-notes'), task.notes);

  const details = item.querySelector('.todo-meta');
  if (task.dueDate) {
    const date = '締切 ' + task.dueDate.replaceAll('-', '/');
    const time = addTaskDetail(details, date, 'due', task.dueDate);
    const days = (Date.parse(task.dueDate) - Date.parse(today)) / 86_400_000;
    if (!task.completed && days <= 5) {
      const urgency = deadline || 'near';
      const strength = days < 0 ? 1 : (6 - days) / 7;
      const hue = 216 - Math.round(36 * strength);
      const waterHue = `calc(${hue}deg + var(--water-hue, 0deg))`;
      const glintHue = `calc(${hue - 7}deg + var(--water-hue, 0deg))`;
      item.dataset.deadline = urgency;
      item.style.setProperty('--deadline-wash', `hsl(${waterHue} 90% 57% / ${.08 + strength * .32})`);
      item.style.setProperty('--deadline-glint', `hsl(${glintHue} 96% 80% / ${.04 + strength * .21})`);
      item.style.setProperty('--deadline-tint', `hsl(356 87% 69% / ${.27 * strength ** 2})`);
      item.style.setProperty('--deadline-ink', `hsl(${waterHue} 88% ${83 + Math.round(10 * strength)}%)`);
      const hint = { overdue: '期限超過', today: '今日が締切', near: `締切まであと${days}日` }[urgency];
      time.setAttribute('aria-label', `${date}（${hint}）`);
    }
  }
  if (task.priority !== 'normal') addTaskDetail(details, '優先度 ' + priorities[task.priority], task.priority);
  if (task.category) addTaskDetail(details, task.category, 'category');
  details.hidden = !details.childElementCount;
  return item;
}

function listControl(id, action) {
  const row = [...list.children].find(item => item.dataset.id === id);
  return row?.querySelector('[data-action="' + action + '"]');
}

function render(intent) {
  const effect = taskMotion.capture(intent);
  today = localDate();
  const { counts, matching, categories } = currentView();
  const previousFocus = document.activeElement;
  const focusedRow = previousFocus?.closest('.todo-item');

  byId('remaining-count').textContent = counts.active;
  byId('progress-label').textContent = '完了 ' + counts.completed + ' / 全 ' + counts.all + ' 件';
  const progress = byId('completion-progress');
  progress.max = counts.all || 1;
  progress.value = counts.completed;
  updateWaterGauge(progress.value, progress.max);

  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    const counter = button.querySelector('[data-count]');
    if (counter) counter.textContent = counts[counter.dataset.count];
  }

  updateCategories(categories);
  byId('result-count').textContent = matching.length + ' 件表示';
  list.replaceChildren(...matching.map(taskElement));
  byId('clear-completed').disabled = !counts.completed;
  byId('empty-state').hidden = Boolean(matching.length);
  const hasFilters = filter !== 'all' || search.value.trim() || categoryFilter.value;
  byId('reset-filters').hidden = !hasFilters;
  byId('empty-message').textContent = hasFilters
    ? '条件に一致するタスクはありません。'
    : 'ToDoはありません。タスクを追加するとここに表示されます。';

  if (focusedRow) (listControl(focusedRow.dataset.id, previousFocus.dataset.action) ?? search).focus();
  taskMotion.play(effect);
}

function fieldsFrom(formElement) {
  const fields = new FormData(formElement);
  const title = formElement.elements.namedItem('text');
  const text = title.value.trim();
  if (!text) {
    title.setCustomValidity('やることを入力してください。');
    title.reportValidity();
    return null;
  }
  return {
    text,
    dueDate: fields.get('dueDate'),
    priority: fields.get('priority'),
    category: fields.get('category').trim(),
    notes: fields.get('notes').trim(),
  };
}

for (const taskForm of [form, editForm]) {
  const title = taskForm.elements.namedItem('text');
  title.addEventListener('input', () => title.setCustomValidity(''));
}

form.addEventListener('invalid', event => {
  if (extraFields.contains(event.target)) extraFields.open = true;
}, true);

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = fieldsFrom(form);
  if (!fields) return;
  const id = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

  const added = updateTasks(latest => [...latest, { id, ...fields, completed: false }], {
    type: 'add', id, text: fields.text, origin: input,
  });
  if (!added) return;
  form.reset();
  extraFields.open = false;
  input.focus();
  const message = listControl(id, 'check')
    ? 'タスクを追加しました。'
    : 'タスクを追加しました。現在の絞り込みでは一覧に表示されません。';
  setMessage(byId('add-feedback'), message);
  announce(message);
});

input.addEventListener('input', () => setMessage(byId('add-feedback'), ''));

function openEditor(task) {
  editingTask = task;
  editReturnId = task.id;
  for (const name of ['text', 'dueDate', 'priority', 'category', 'notes']) {
    editForm.elements.namedItem(name).value = task[name];
  }
  editForm.elements.namedItem('text').setCustomValidity('');
  setMessage(byId('edit-error'), '');
  editDialog.showModal();
}

editForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = fieldsFrom(editForm);
  if (!fields || !editingTask) return;
  // 編集した項目だけ反映し、別タブで更新された完了状態やその他の項目を保持します。
  const changes = Object.fromEntries(Object.entries(fields).filter(([name, value]) => value !== editingTask[name]));
  let exists = false;
  const saved = updateTasks(latest => {
    exists = latest.some(task => task.id === editingTask.id);
    return exists ? latest.map(task => task.id === editingTask.id ? { ...task, ...changes } : task) : null;
  }, { type: 'edit', id: editingTask.id });
  if (saved) {
    editDialog.close();
    announce('変更を保存しました。');
  } else if (!exists && byId('error-message').hidden) {
    setMessage(byId('edit-error'), 'このタスクはすでに削除されています。');
  }
});

byId('cancel-edit').addEventListener('click', () => editDialog.close());
editDialog.addEventListener('close', () => {
  (listControl(editReturnId, 'edit') ?? search).focus();
  editingTask = null;
  editReturnId = null;
});

function removeTasks(shouldRemove) {
  const removed = [];
  const success = updateTasks(latest => {
    const kept = [];
    latest.forEach((task, index) => {
      if (shouldRemove(task)) removed.push({ task, index });
      else kept.push(task);
    });
    return removed.length ? kept : null;
  }, { type: 'remove', removed });
  if (!success) return false;
  removedTasks = removed;
  const message = removed.length + ' 件のタスクを削除しました。';
  byId('undo-message').textContent = message;
  byId('undo-strip').hidden = false;
  announce(message + '元に戻すことができます。');
  return true;
}

function hideUndo() {
  removedTasks = [];
  byId('undo-strip').hidden = true;
}

byId('undo-button').addEventListener('click', () => {
  const restore = removedTasks;
  if (!restore.length) return;
  if (!updateTasks(latest => {
    const ids = new Set(latest.map(task => task.id));
    for (const { task, index } of restore) {
      if (!ids.has(task.id)) latest.splice(index, 0, task);
    }
    return latest;
  }, { type: 'undo', id: restore[0].task.id })) return;
  hideUndo();
  (listControl(restore[0].task.id, 'check') ?? search).focus();
  announce('削除を取り消しました。');
});

byId('dismiss-undo').addEventListener('click', () => {
  hideUndo();
  search.focus();
});

list.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.closest('.todo-item').dataset.id;
  if (button.dataset.action === 'edit') {
    const task = todos.find(item => item.id === id);
    if (task) openEditor(task);
  } else if (removeTasks(task => task.id === id)) {
    byId('undo-button').focus();
  }
});

list.addEventListener('change', event => {
  const check = event.target;
  if (check.dataset.action !== 'check') return;
  const id = check.closest('.todo-item').dataset.id;
  const completed = check.checked;
  const saved = updateTasks(latest => latest.some(task => task.id === id)
    ? latest.map(task => task.id === id ? { ...task, completed } : task)
    : null, { type: 'complete', id });
  if (saved) announce(completed ? 'タスクを完了にしました。' : 'タスクを未完了に戻しました。');
  else check.checked = !completed;
});

byId('clear-completed').addEventListener('click', () => {
  if (removeTasks(task => task.completed)) byId('undo-button').focus();
});

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    render({ type: 'filter', origin: button });
  });
}
search.addEventListener('input', () => render({ type: 'search' }));
for (const control of [categoryFilter, sortOrder]) {
  control.addEventListener('change', () => render({ type: 'filter', origin: control }));
}
byId('reset-filters').addEventListener('click', () => {
  filter = 'all';
  search.value = '';
  categoryFilter.value = '';
  render({ type: 'filter', origin: search });
  search.focus();
});

function backupFeedback(message) {
  setMessage(byId('backup-feedback'), message);
  announce(message);
}

byId('export-button').addEventListener('click', () => {
  const latest = readLatest();
  if (!latest) return;
  const contents = JSON.stringify({ version: 1, todos: latest }, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'todo-backup-' + localDate() + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  backupFeedback(latest.length + ' 件をJSONに書き出しました。');
});

byId('import-button').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const file = importFile.files[0];
  importFile.value = '';
  if (!file) return;

  const importButton = byId('import-button');
  importButton.disabled = true;
  setMessage(byId('backup-feedback'), '');
  try {
    const imported = parseBackup(await file.text());
    let added = 0;
    const saved = updateTasks(latest => {
      const ids = new Set(latest.map(task => task.id));
      const unique = imported.filter(task => !ids.has(task.id));
      added = unique.length;
      return [...latest, ...unique];
    });
    if (saved) {
      const skipped = imported.length - added;
      backupFeedback(added + ' 件を追加しました。' + (skipped ? ' 重複 ' + skipped + ' 件を保持しました。' : ''));
    }
  } catch {
    showError('読み込めませんでした。このアプリから書き出したJSONファイルを選んでください。');
  } finally {
    importButton.disabled = false;
  }
});

function updateToolbar() {
  listOptions.open = !compactToolbar.matches;
}

compactToolbar.addEventListener('change', updateToolbar);
updateToolbar();

function refreshDate() {
  if (localDate() !== today) render();
}

window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) refresh();
});
document.addEventListener('visibilitychange', refreshDate);
window.addEventListener('focus', refreshDate);
setInterval(refreshDate, 30_000);
refresh();
