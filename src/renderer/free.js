'use strict';

// The Free To-Do list screen (tasks with no time yet) and the read-only task details window.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T, TP } = WW;

  // ---- Free To-Do list ------------------------------------------------------------------------------------

  async function call(name, payload) {
    try {
      return await WW.call(name, payload);
    } catch (error) {
      WW.toast(error.message, 'error');
      return null;
    }
  }

  async function refresh() {
    await WW.showFree();
    if (WW.refreshFreeCount) WW.refreshFreeCount();
  }

  // The window for adding or changing one free task. `item` is the existing task, or null for a new one.
  function openFreeForm(item) {
    const f = item
      ? { title: item.title, notes: item.notes, priority: item.priority, categoryId: item.categoryId, durationMinutes: item.durationMinutes }
      : { title: '', notes: '', priority: 'Medium', categoryId: null, durationMinutes: null };
    const dlg = WW.openDialog({ title: item ? T('Edit Free Task') : T('Add Free Task') });
    const errors = WW.errorBox();
    const title = h('input', { type: 'text', id: 'ff-title', value: f.title, maxlength: '200', placeholder: T('What do you want to do?'), autocomplete: 'off' });
    const priority = h('select', { id: 'ff-priority', onchange: (e) => { f.priority = e.target.value; } },
      ['Low', 'Medium', 'High'].map((p) => h('option', { value: p, text: T(p), selected: f.priority === p })));
    const category = h('select', { id: 'ff-category', onchange: (e) => { f.categoryId = e.target.value || null; } },
      h('option', { value: '', text: T('No Category') }),
      WW.state.categories.map((c) => h('option', { value: c.id, text: c.name, selected: f.categoryId === c.id })));
    const duration = h('input', { type: 'number', class: 'num', id: 'ff-duration', min: '1', max: '10080', value: f.durationMinutes ? String(f.durationMinutes) : '', 'aria-label': T('Suggested Duration (Minutes)') });
    const notes = h('textarea', { id: 'ff-notes', value: f.notes, 'aria-label': T('Notes'), oninput: (e) => { f.notes = e.target.value; } });
    dlg.body.append(
      errors,
      h('div', { class: 'field' }, h('label', { for: 'ff-title', text: T('Title') }), title),
      h('div', { class: 'row', style: { alignItems: 'flex-start' } },
        h('div', { class: 'field grow' }, h('label', { for: 'ff-priority', text: T('Priority') }), priority),
        h('div', { class: 'field grow' }, h('label', { for: 'ff-category', text: T('Category') }), category)),
      h('div', { class: 'field' }, h('label', { for: 'ff-duration', text: T('Suggested Duration (Minutes)') }), duration,
        h('p', { class: 'hint', text: T('Optional. It is used when you schedule the task.') })),
      h('div', { class: 'field' }, h('label', { for: 'ff-notes', text: T('Notes') }), notes));
    const save = h('button', { class: 'btn primary', text: T('Save') });
    dlg.footer.append(h('button', { class: 'btn', text: T('Cancel'), onclick: () => dlg.close() }), save);
    save.addEventListener('click', async () => {
      f.title = title.value;
      f.durationMinutes = duration.value === '' ? null : Number(duration.value);
      if (f.title.trim() === '') { WW.showFormErrors(errors, [T('Please enter a title')], title); title.focus(); return; }
      if (save.disabled) return;
      save.disabled = true;
      try {
        await WW.call('saveFreeTask', { id: item ? item.id : null, form: f });
        dlg.close();
        WW.toast(item ? T('Task Saved') : T('Task Added'));
        refresh();
      } catch (error) {
        WW.showFormErrors(errors, [error.message]);
        errors.focus();
        save.disabled = false;
      }
    });
    title.focus();
  }

  async function schedule(item) {
    const info = await call('getFreeTaskForSchedule', { id: item.id, defaultKey: WW.state.dayKey || WW.state.todayKey });
    if (info) WW.openTaskForm({ mode: 'create', defaultKey: WW.state.dayKey || WW.state.todayKey, prefill: info.form, fromFreeTaskId: item.id });
  }

  async function remove(item) {
    const go = await WW.ask({
      title: T('Delete Task'), message: T('Delete "{title}"?', { title: item.title }),
      choices: [{ label: T('Cancel'), value: false }, { label: T('Delete'), value: true, kind: 'danger' }],
    });
    if (!go) return;
    const result = await call('deleteFreeTask', { id: item.id });
    if (result) { WW.toastUndo(T('Task Deleted'), result.undoId, refresh); refresh(); }
  }

  function freeRow(item, index, count) {
    const meta = [];
    if (item.categoryName) meta.push(h('span', { class: 'tag pill' }, h('span', { class: 'dot', style: { background: item.categoryColor } }), item.categoryName));
    meta.push(h('span', { class: 'tag', text: T('{priority} priority', { priority: T(item.priority) }) }));
    if (item.durationLabel) meta.push(h('span', { class: 'tag', text: item.durationLabel }));
    const check = h('button', {
      class: `check ${item.done ? 'on' : ''}`, type: 'button', 'aria-pressed': String(item.done),
      'aria-label': T(item.done ? 'Mark "{title}" as not done' : 'Mark "{title}" as done', { title: item.title }),
      onclick: async () => {
        if (await call('setFreeDone', { id: item.id, done: !item.done })) {
          if (!item.done && WW.state.settings) WW.sounds.play(WW.state.settings.doneSound, WW.state.settings.doneSoundVolume);
          refresh();
        }
      },
    }, WW.icon('check', 15, 3.4));
    const move = (direction) => async () => { if (await call('moveFreeTask', { id: item.id, direction })) refresh(); };
    return h('div', { class: `free-row ${item.done ? 'done' : ''}`, 'data-id': item.id },
      check,
      h('div', { class: 'task-main' },
        h('div', { class: 'task-title free-title', text: item.title }),
        h('div', { class: 'task-meta' }, meta),
        item.notes ? h('div', { class: 'free-notes', text: item.notes }) : null),
      h('span', { class: `prio ${item.priority}`, title: T('{priority} priority', { priority: T(item.priority) }) }),
      h('div', { class: 'free-actions' },
        item.done ? null : h('button', { class: 'btn small primary', type: 'button', text: T('Schedule Task'), onclick: () => schedule(item) }),
        h('button', { class: 'btn small', type: 'button', text: T('Edit'), onclick: () => openFreeForm(item) }),
        h('button', { class: 'btn small', type: 'button', text: '↑', 'aria-label': T('Move Up'), title: T('Move Up'), disabled: index === 0, onclick: move('up') }),
        h('button', { class: 'btn small', type: 'button', text: '↓', 'aria-label': T('Move Down'), title: T('Move Down'), disabled: index === count - 1, onclick: move('down') }),
        h('button', { class: 'btn small danger', type: 'button', text: T('Delete'), onclick: () => remove(item) })));
  }

  function renderFree() {
    const items = WW.state.free;
    const open = items.filter((x) => !x.done).length;
    const doneCount = items.length - open;
    const root = clear(document.getElementById('view'));

    const quick = h('input', { type: 'text', id: 'free-quick', maxlength: '200', placeholder: T('Type a task and press Enter…'), 'aria-label': T('New Free Task'), autocomplete: 'off' });
    // One at a time: holding Enter down or pressing it twice quickly adds the task once.
    const quickAdd = WW.oneAtATime(async () => {
      const text = quick.value.trim();
      if (text === '') { openFreeForm(null); return; }
      if (await call('saveFreeTask', { id: null, form: { title: text } })) { quick.value = ''; await refresh(); const again = document.getElementById('free-quick'); if (again) again.focus(); }
    });
    quick.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) quickAdd(); });

    root.append(
      h('div', { class: 'day-head' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: T('Free To-Do List') }),
          h('div', { class: 'day-sub', text: T('Tasks with no time yet. Schedule one when you decide when to do it.') })),
        h('div', { class: 'day-actions' },
          h('span', { class: 'free-count', text: `${T('{n} open', { n: open })}${doneCount ? ` · ${T('{n} done', { n: doneCount })}` : ''}` }),
          doneCount ? h('button', { class: 'btn', type: 'button', id: 'free-clear', text: T('Clear Done'), onclick: async () => { const r = await call('clearFreeDone'); if (r) { if (r.undoId) WW.toastUndo(T('Done Tasks Cleared'), r.undoId, refresh); refresh(); } } }) : null)),
      h('section', { class: 'zone free-card', 'aria-label': T('Free To-Do List') },
        h('div', { class: 'zone-body' },
          items.length ? items.map((item, i) => freeRow(item, i, items.length)) : h('div', { class: 'empty-zone', id: 'free-empty', text: T('No free tasks yet. Add one below.') }))),
      h('div', { class: 'free-add' }, quick,
        h('button', { class: 'btn', type: 'button', id: 'free-details', text: T('Add with Details'), onclick: () => openFreeForm(null) }),
        h('button', { class: 'btn primary tall', type: 'button', id: 'free-add', text: T('Add Free Task'), onclick: quickAdd })));
  }

  WW.showFree = async function showFree() {
    const seq = WW.nextView();
    try {
      const keepScroll = WW.state.view === 'free';
      const scrollY = window.scrollY;
      WW.state.view = 'free';
      const free = await WW.call('getFreeTasks');
      if (!WW.isLatestView(seq)) return;
      WW.state.free = free;
      renderFree();
      if (keepScroll) window.scrollTo(0, scrollY);
    } catch (error) {
      WW.toast(error.message, 'error');
    }
  };

  // The number of open free tasks (shown in the side menu).
  WW.refreshFreeCount = async function refreshFreeCount() {
    try {
      WW.state.freeCount = await WW.call('getFreeTaskCount');
    } catch (error) {
      WW.state.freeCount = 0;
    }
  };

  // ---- Task details (read only) --------------------------------------------------------------------------

  // A theme may show them beside the day instead of in a window (WW.layout('details')); `quiet` = it fills that place again by itself.
  let acted = { id: '', at: 0 }; // the button of the details beside the day that worked last, and when
  WW.openTaskDetails = async function openTaskDetails({ taskId, dateKey, quiet }) {
    let d;
    try {
      d = await WW.call('getTaskDetails', { taskId, dateKey });
    } catch (error) {
      if (!quiet) WW.toast(error.message, 'error');
      return;
    }
    const beside = WW.layout('details') ? WW.layout('details')({ d, taskId, dateKey, quiet }) : null;
    if (quiet && !beside) return;
    const dlg = beside || WW.openDialog({ title: d.title, wide: true });
    const leave = () => { if (!beside) dlg.close(); };
    dlg.footer.classList.add('details-footer');
    dlg.box.classList.add('details-dialog');
    const row = (label, value) => (value ? [h('div', { class: 'details-label', text: label }), h('div', { class: 'details-value' }, value)] : []);
    // Each time is kept as one piece, so the range keeps its order when the screen reads right to left.
    const timeRange = h('span', {}, h('bdi', { dir: 'ltr', text: d.startLabel }), ' – ', h('bdi', { dir: 'ltr', text: d.endLabel }), d.endsNextDay ? ` (${T('next day')})` : '');
    const reminderText = d.remindersOn ? d.reminderOffsets.map((n) => WW.offsetLabel(n)).join(T(', ')) : T('Off');
    const reminders = `${reminderText}${d.fullScreen ? ` · ${T('Full-Screen')}` : ''}${d.randomNotes ? ` · ${T('One Note at Random')}` : ''}`;
    // Element.append turns a null into the text "null", so empty parts are left out first.
    const put = (parent, ...nodes) => parent.append(...nodes.filter(Boolean));
    put(dlg.body,
      h('div', { class: 'details-head' },
        h('span', { class: `readout zone-readout z${d.zoneIndex}`, text: d.zoneName }),
        d.done ? h('span', { class: 'tag pill', text: T('Done') }) : null),
      // Where the task sits inside its zone.
      h('div', { class: `details-timeline z${d.zoneIndex}`, role: 'img', 'aria-label': `${d.zoneName}: ${d.zoneStartLabel} – ${d.zoneEndLabel}` },
        h('div', { class: 'details-bar' }, h('i', { class: 'details-fill', style: { insetInlineStart: `${d.leftPct}%`, width: `${Math.min(d.widthPct, 100 - d.leftPct)}%` } })),
        h('div', { class: 'details-bar-labels' },
          h('bdi', { dir: 'ltr', text: d.zoneStartLabel }),
          d.continuesPastZone ? h('span', { class: 'details-more', text: T('→ Continues into next zone') }) : null,
          h('bdi', { dir: 'ltr', text: d.zoneEndLabel }))),
      h('div', { class: 'details-grid' },
        row(T('Time'), timeRange),
        row(T('Duration'), d.durationLabel),
        row(T('Repeats'), d.repeatSummary),
        row(T('Starts After'), d.followsTitle),
        row(T('Category'), d.categoryName),
        row(T('Priority'), T(d.priority)),
        row(T('Reminders'), reminders)),
      d.notes ? h('div', { class: 'details-notes' }, h('div', { class: 'details-label', text: T('Notes') }), h('div', { class: 'details-notes-text', text: d.notes })) : null);

    const after = () => { leave(); WW.afterChange(); };
    // Delete, Duplicate and Done run one at a time (a double click does the job once); the buttons wait while one works.
    const footerButtons = () => [...dlg.footer.querySelectorAll('button')];
    const once = (fn) => WW.oneAtATime(async () => { try { await fn(); } catch (error) { WW.toast(error.message, 'error'); } }, footerButtons);
    // The window closes after the work. Beside the day the buttons stay, perhaps already for the next task: the second click of a
    // double click must not work on that one. (Another button may be pressed at once.)
    const guard = (fn) => {
      let id = '';
      const run = once(async () => { try { await fn(); } finally { acted = { id, at: performance.now() }; } });
      return (e) => {
        if (beside && acted.id === e.currentTarget.id && performance.now() - acted.at < 600) return undefined;
        id = e.currentTarget.id;
        return run();
      };
    };
    put(dlg.footer,
      h('button', { class: 'btn danger', type: 'button', id: 'details-delete', text: T('Delete'), onclick: guard(async () => {
        let scope = 'all';
        if (d.isRecurring) {
          dlg.box.hidden = true;
          scope = await WW.askScope({ title: T('Delete Task'), verb: 'Delete', allowThis: true });
          dlg.box.hidden = false;
          if (scope === null) return;
        }
        const impact = await WW.call('getDeleteImpact', { taskId, dateKey, scope });
        let message = T('Delete "{title}"?', { title: d.title });
        if (impact.wholeTask && impact.dependents.length > 0) {
          const names = impact.dependents.map((x) => `“${x.title}”`).join(T(', '));
          message = T('These tasks start relative to “{title}”: {names}. If you delete it, they stay at the times they have now, as fixed times.', { title: d.title, names });
        }
        if (!d.isRecurring || (impact.wholeTask && impact.dependents.length > 0)) {
          const go = await WW.ask({ title: T('Delete Task'), message, choices: [{ label: T('Cancel'), value: false }, { label: T('Delete'), value: true, kind: 'danger' }] });
          if (!go) return;
        }
        const deleted = await WW.call('deleteTask', { taskId, dateKey, scope });
        WW.toastUndo(T('Task Deleted'), deleted.undoId, WW.afterChange);
        after();
      }) }),
      h('button', { class: 'btn', type: 'button', id: 'details-duplicate', text: T('Duplicate'), onclick: guard(async () => {
        await WW.call('duplicateTask', { taskId });
        WW.toast(T('Task Duplicated'));
        after();
      }) }),
      h('button', { class: 'btn', type: 'button', id: 'details-done', disabled: Boolean(d.future && !d.done), text: d.done ? T('Mark as Not Done') : T('Mark as Done'), onclick: guard(async () => {
        await WW.call('setDone', { taskId, dateKey, done: !d.done });
        if (!d.done && WW.state.settings) WW.sounds.play(WW.state.settings.doneSound, WW.state.settings.doneSoundVolume);
        after();
      }) }),
      h('button', { class: 'btn primary', type: 'button', id: 'details-edit', text: T('Edit Task'), onclick: () => { leave(); WW.openTaskForm({ mode: 'edit', taskId, dateKey }); } }));
    const edit = dlg.footer.querySelector('#details-edit');
    if (edit && !beside) edit.focus();
  };
})();
