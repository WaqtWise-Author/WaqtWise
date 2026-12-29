'use strict';

// The Free To-Do list screen (a simple checklist of things with no time) and the read-only task details window.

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

  // Draws the list again. The keyboard stays where it is, also when a ticked row moves to the other column (see showFree).
  const refresh = () => WW.showFree();

  // The part of the page that has the keyboard, to find it again after the page was drawn: { id, part } of a row, or the field at the top.
  const PARTS = ['.check', '.free-grip', '.free-title', '.free-notes', '.free-delete'];
  function focusedPart() {
    const el = document.activeElement;
    const row = el && el.closest('.free-row');
    if (row) return { id: row.dataset.id, part: PARTS.find((part) => el.matches(part)) || '.free-title' };
    return el && el.id === 'free-quick' ? { at: el.selectionStart } : null;
  }
  function focusAgain(was) {
    if (!was) return;
    const quick = document.getElementById('free-quick');
    const row = was.id && document.querySelector(`.free-row[data-id="${CSS.escape(was.id)}"]`);
    const target = was.id ? row && (row.querySelector(was.part) || row.querySelector('.free-title')) : quick;
    (target || quick).focus({ preventScroll: true });
    if (target === quick && was.at !== undefined) quick.setSelectionRange(was.at, was.at);
  }

  // Changes a text in its place: a click on it, Enter or a click elsewhere saves, Esc leaves it as it was. In the notes Enter makes a new line.
  function editInPlace(shown, item, field) {
    const long = field === 'notes';
    const input = h(long ? 'textarea' : 'input', {
      class: `free-edit ${shown.className}`, type: long ? null : 'text', maxlength: long ? '20000' : '200', dir: 'auto', autocomplete: 'off',
      'aria-label': long ? T('Notes') : T('Task Name'), value: item[field],
    });
    let over = false;
    const finish = async (save, back) => {
      if (over) return;
      over = true;
      const text = input.value.trim();
      const changed = save && text !== item[field] && (long || text !== '');
      if (changed && !await call('saveFreeTask', { id: item.id, form: { [field]: text } })) { over = false; return; }
      if (changed) shown.textContent = text;
      input.replaceWith(shown);
      if (back) shown.focus();
      refresh(); // (what changed meanwhile was not drawn over the open field)
    };
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false, true); }
      if (e.key === 'Enter' && !long) { e.preventDefault(); finish(true, true); }
    });
    input.addEventListener('blur', () => finish(true, false));
    shown.replaceWith(input);
    input.focus();
    if (!long) input.select();
  }

  async function remove(item) {
    const result = await call('deleteFreeTask', { id: item.id });
    if (result) { WW.toastUndo(T('Task Deleted'), result.undoId, refresh); refresh(); }
  }

  async function tick(item) {
    if (!await call('setFreeDone', { id: item.id, done: !item.done })) return;
    if (!item.done && WW.state.settings) WW.sounds.play(WW.state.settings.doneSound, WW.state.settings.doneSoundVolume);
    refresh();
  }

  // Puts a task before another one of its column (null: at the end).
  async function place(id, beforeId) {
    if (await call('moveFreeTask', { id, beforeId })) refresh();
  }

  // Dragging a row by its handle: it changes places with the rows the pointer passes, and stays where it is let go. The other rows are the
  // ones that are moved in the page: a row that is taken out and put back would lose the pointer and the keyboard.
  function startDrag(event, row, item) {
    if (event.button !== 0) return;
    event.preventDefault();
    const grip = event.currentTarget;
    const start = row.nextElementSibling;
    grip.focus({ preventScroll: true });
    grip.setPointerCapture(event.pointerId);
    row.classList.add('dragging');
    const move = (e) => {
      const middle = (x) => { const box = x.getBoundingClientRect(); return box.top + box.height / 2; };
      for (let x = row.previousElementSibling; x && e.clientY < middle(x); x = row.previousElementSibling) row.after(x);
      for (let x = row.nextElementSibling; x && e.clientY > middle(x); x = row.nextElementSibling) row.before(x);
    };
    const end = (e) => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      row.classList.remove('dragging');
      const next = row.nextElementSibling;
      if (e.type === 'pointerup' && next !== start) place(item.id, next ? next.dataset.id : null);
      else refresh();
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  }

  function freeRow(item, index, column) {
    const title = h('button', { class: 'free-title', type: 'button', dir: 'auto', title: T('Edit'), text: item.title, onclick: () => editInPlace(title, item, 'title') });
    const notes = item.notes ? h('button', { class: 'free-notes', type: 'button', dir: 'auto', title: T('Edit'), text: item.notes, onclick: () => editInPlace(notes, item, 'notes') }) : null;
    const row = h('div', { class: `free-row ${item.done ? 'done' : ''}`, 'data-id': item.id },
      h('button', {
        class: `check ${item.done ? 'on' : ''}`, type: 'button', 'aria-pressed': String(item.done),
        'aria-label': T(item.done ? 'Mark "{title}" as not done' : 'Mark "{title}" as done', { title: item.title }), onclick: () => tick(item),
      }, WW.icon('check', 14, 3.4)),
      h('div', { class: 'free-text' }, title, notes),
      item.done || column.length < 2 ? null : h('button', {
        class: 'free-tool free-grip', type: 'button', title: T('Drag to Reorder'), 'aria-label': T('Move "{title}" (up and down arrow keys)', { title: item.title }),
        onpointerdown: (e) => startDrag(e, row, item),
        onkeydown: (e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          if (e.key === 'ArrowUp' && index > 0) place(item.id, column[index - 1].id);
          if (e.key === 'ArrowDown' && index < column.length - 1) place(item.id, column[index + 2] ? column[index + 2].id : null);
        },
      }, WW.icon('grip', 18, 2)),
      h('button', { class: 'free-tool free-delete', type: 'button', title: T('Delete'), 'aria-label': T('Delete "{title}"', { title: item.title }), onclick: () => remove(item) }, WW.icon('close', 16, 2)));
    return row;
  }

  function renderFree() {
    const open = WW.state.free.filter((x) => !x.done);
    const done = WW.state.free.filter((x) => x.done);
    const root = clear(document.getElementById('view'));

    const quick = h('input', { type: 'text', id: 'free-quick', maxlength: '200', placeholder: T('Type a task and press Enter…'), 'aria-label': T('New Free Task'), autocomplete: 'off', value: WW.state.freeDraft || '', oninput: (e) => { WW.state.freeDraft = e.target.value; } });
    // One at a time: holding Enter down or pressing it twice quickly adds the task once.
    const add = WW.oneAtATime(async () => {
      const text = quick.value.trim();
      if (text === '') { quick.focus(); return; }
      if (!await call('saveFreeTask', { id: null, form: { title: text } })) return;
      WW.state.freeDraft = '';
      quick.value = '';
      quick.focus({ preventScroll: true });
      await refresh();
    });
    quick.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat && !e.isComposing) add(); });

    const column = (id, title, items, empty, action) => h('section', { class: 'zone free-card', id, 'aria-label': title },
      h('div', { class: 'free-head' }, h('h2', { text: title }), action),
      items.length ? h('div', { class: 'free-rows' }, items.map((item, i) => freeRow(item, i, items))) : h('p', { class: 'free-empty', text: empty }));

    root.append(
      h('div', { class: 'day-head' }, h('div', { class: 'day-info' }, h('h1', { class: 'day-title', text: T('Free To-Do List') }))),
      h('div', { class: 'free-add' },
        h('button', { class: 'free-plus', type: 'button', id: 'free-add', 'aria-label': T('Add Free Task'), title: T('Add Free Task'), onclick: add }, WW.icon('plus', 20, 2.4)),
        quick),
      h('div', { class: 'free-columns' },
        column('free-open', T('To Do'), open, T('Nothing to do yet. Write your first task above.')),
        column('free-done', T('Finished'), done, T('What you tick moves here.'),
          done.length ? h('button', { class: 'free-clear', type: 'button', id: 'free-clear', text: T('Clear Finished'), onclick: async () => { const r = await call('clearFreeDone'); if (r) { if (r.undoId) WW.toastUndo(T('Done Tasks Cleared'), r.undoId, refresh); refresh(); } } }) : null)));
  }

  WW.showFree = async function showFree() {
    const seq = WW.nextView();
    try {
      const again = WW.state.view === 'free';
      const scrollY = window.scrollY;
      WW.state.view = 'free';
      const free = await WW.call('getFreeTasks');
      if (again) await WW.buttonReleased();
      if (!WW.isLatestView(seq)) return;
      if (again && document.querySelector('.free-edit, .free-row.dragging')) return; // drawn when the person is done with it
      WW.state.free = free;
      const was = again ? focusedPart() : null;
      renderFree();
      if (again) { window.scrollTo(0, scrollY); focusAgain(was); }
    } catch (error) {
      WW.toast(error.message, 'error');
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
