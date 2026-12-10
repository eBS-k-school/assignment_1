const TodoData = (() => {
  // 初期版と同じキーを使い、新しい項目だけを既定値で補います。
  const storageKey = 'class-todo-items-v1';
  const priorities = { high: '高', normal: '普通', low: '低' };
  const priorityOrder = { high: 0, normal: 1, low: 2 };
  const categoryOrder = new Intl.Collator('ja');

  function localDate(date = new Date()) {
    return [
      String(date.getFullYear()).padStart(4, '0'),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function normalizeTasks(entries) {
    if (!Array.isArray(entries)) throw new Error('Invalid task list');
    const ids = new Set();
    return entries.map(entry => {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim() ||
          typeof entry.text !== 'string' || !entry.text.trim() || entry.text.length > 100 ||
          typeof entry.completed !== 'boolean' || ids.has(entry.id)) {
        throw new Error('Invalid task');
      }
      const { id, text, completed, dueDate = '', priority = 'normal', category = '', notes = '' } = entry;
      if (typeof dueDate !== 'string' || (dueDate && !validDate(dueDate)) ||
          typeof priority !== 'string' || !Object.hasOwn(priorities, priority) ||
          typeof category !== 'string' || category.length > 30 ||
          typeof notes !== 'string' || notes.length > 500) {
        throw new Error('Invalid task fields');
      }
      ids.add(id);
      return { id, text, completed, dueDate, priority, category: category.trim(), notes };
    });
  }

  function read() {
    return normalizeTasks(JSON.parse(localStorage.getItem(storageKey) ?? '[]'));
  }

  function write(tasks) {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
  }

  function parseBackup(source) {
    const backup = JSON.parse(source);
    if (backup?.version !== 1) throw new Error('Unsupported backup');
    return normalizeTasks(backup.todos);
  }

  function deadlineStatus(task, today) {
    if (task.completed || !task.dueDate) return '';
    if (task.dueDate < today) return 'overdue';
    if (task.dueDate === today) return 'today';
    return '';
  }

  function searchText(text) {
    return text.normalize('NFKC').toLowerCase();
  }

  function view(tasks, { filter, query, category, sort }, today) {
    const counts = { all: tasks.length, active: 0, completed: 0, today: 0, overdue: 0 };
    const words = searchText(query).trim().split(/\s+/).filter(Boolean);
    const categories = new Set();
    const matching = [];

    for (const task of tasks) {
      counts[task.completed ? 'completed' : 'active']++;
      const deadline = deadlineStatus(task, today);
      if (deadline) counts[deadline]++;
      if (task.category) categories.add(task.category);

      const matchesStatus = filter === 'all' ||
        (filter === 'active' && !task.completed) ||
        (filter === 'completed' && task.completed) || filter === deadline;
      if (!matchesStatus || (category && task.category !== category)) continue;
      const searchable = searchText([task.text, task.category, task.notes].join(' '));
      if (words.every(word => searchable.includes(word))) matching.push(task);
    }

    // 締切と優先度で並べるときは、未完了を先頭にして同順位なら新しい項目を優先します。
    if (sort !== 'oldest') matching.reverse();
    if (sort === 'due' || sort === 'priority') {
      const byDueDate = (a, b) => {
        const first = a.dueDate || '~';
        const second = b.dueDate || '~';
        return Number(first > second) - Number(first < second);
      };
      const byPriority = (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority];
      matching.sort((a, b) => Number(a.completed) - Number(b.completed) ||
        (sort === 'due' ? byDueDate(a, b) || byPriority(a, b) : byPriority(a, b) || byDueDate(a, b)));
    }
    return { counts, matching, categories: [...categories].sort(categoryOrder.compare) };
  }

  return { storageKey, priorities, localDate, read, write, parseBackup, deadlineStatus, view };
})();
