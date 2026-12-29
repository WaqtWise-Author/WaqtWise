'use strict';

// The Settings screen (spec 12.4). Every change is saved as soon as it is made.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T, TP } = WW;
  const i18n = window.WWI18n;

  const dayLabels = () => [0, 1, 2, 3, 4, 5, 6].map((i) => i18n.weekdayShort(i));
  const prayers = () => [['fajr', T('Fajr')], ['dhuhr', T('Dhuhr')], ['asr', T('Asr')], ['maghrib', T('Maghrib')], ['isha', T('Isha')]];

  async function save(patch) {
    try {
      WW.state.settings = await WW.call('saveSettings', patch);
      await WW.refreshTheme();
      if (patch.look) WW.applyLook(WW.state.settings.look);
      else if (patch.weekStart !== undefined && WW.refreshNav) WW.refreshNav(); // the month beside the pages (Desk)
      WW.applyScrollbars(WW.state.settings);
    } catch (error) {
      WW.toast(error.message, 'error');
      WW.state.settings = await WW.call('getSettings');
      WW.renderSettings();
    }
  }

  // Every single yes/no setting is the same sliding switch (see WW.onOffSwitch).
  const toggle = (label, checked, onChange, hint) => WW.onOffSwitch(label, checked, onChange, hint);
  const onOffSwitch = toggle;

  function numberField(value, min, max, suffix, onCommit, label) {
    return h('span', { class: 'row tight' },
      h('input', {
        type: 'number', class: 'num', min: String(min), max: String(max), value: String(value), 'aria-label': label,
        onchange: (e) => {
          const n = Number(e.target.value);
          onCommit(e.target.value === '' ? NaN : n);
        },
      }),
      suffix ? h('span', { text: suffix }) : null);
  }

  // One card of a Settings page.
  function section(title, ...children) {
    return h('section', { class: 'settings-section' }, h('h2', { text: title }), ...children);
  }

  // One setting: the name on one side, the control (and its hint) on the other.
  function row(label, control) {
    return h('div', { class: 'settings-row' }, h('div', { class: 'settings-label', text: label }), h('div', { class: 'settings-control' }, control));
  }

  function subheading(text) {
    return h('h3', { class: 'settings-sub', text });
  }

  // The pages of Settings, in the groups of the list at the side. Only the chosen page is drawn.
  const generalTitle = () => `${T('General')} / ${WW.isRtl() ? 'Language' : 'اللغة'}`; // the word a person in the wrong language looks for
  const PAGES = () => [
    [T('The App'), [['themes', T('Themes'), themesSection], ['general', generalTitle(), generalSection]]],
    [T('Planning'), [['prayers', T('Prayer Times'), prayersSection], ['days', T('Days & Tasks'), daysSection], ['categories', T('Categories'), categoriesSection]]],
    [T('Reminders'), [['reminders', T('Reminders & Notifications'), remindersSection], ['fullscreen', T('Full-Screen Reminder'), alertSection], ['sounds', T('Sounds'), soundsSection]]],
    [T('Updates & Backup'), [['updates', T('Updates'), updatesSection], ['data', T('Backup'), dataSection]]],
  ];
  const FIRST_PAGE = 'themes';

  function pageList(groups, current) {
    const open = (id) => {
      WW.state.settingsPage = id;
      WW.renderSettings();
      window.scrollTo(0, 0);
      const button = document.querySelector(`.settings-nav-btn[data-page="${id}"]`);
      if (button) button.focus({ preventScroll: true });
    };
    return h('nav', { class: 'settings-nav', 'aria-label': T('Settings Sections') }, groups.map(([label, items]) =>
      h('div', { class: 'settings-nav-group', role: 'group', 'aria-label': label },
        h('div', { class: 'settings-nav-label', 'aria-hidden': 'true', text: label }),
        items.map(([id, title]) => h('button', {
          type: 'button', class: `settings-nav-btn ${id === current ? 'on' : ''}`, 'data-page': id, 'aria-current': id === current ? 'page' : null, text: title, onclick: () => open(id),
        })))));
  }

  // One sound choice: a list, a volume slider and a "Preview" button. Each change is saved at once.
  function soundPicker({ label, options, idKey, volumeKey, extra }) {
    const st = WW.state.settings;
    let id = st[idKey];
    let volume = st[volumeKey];
    const readout = h('span', { class: 'vol-readout', text: `${volume}%` });
    const select = h('select', {
      class: 'sel-auto', 'aria-label': T('{label} sound', { label }),
      onchange: (e) => { id = e.target.value; save({ [idKey]: id }); },
    }, options.map(([value, text, own]) => h('option', { value, text: own ? text : T(text), selected: id === value })));
    const slider = h('input', {
      type: 'range', min: '0', max: '100', step: '5', value: String(volume), class: 'vol', 'aria-label': T('{label} volume', { label }),
      oninput: (e) => { volume = Number(e.target.value); readout.textContent = `${volume}%`; },
      onchange: (e) => { volume = Number(e.target.value); save({ [volumeKey]: volume }); },
    });
    const preview = h('button', {
      class: 'btn small', type: 'button', text: T('Preview'), 'aria-label': T('Preview the {label} sound', { label: label.toLowerCase() }),
      onclick: () => WW.sounds.play(id, volume),
    });
    return h('div', {}, h('div', { class: 'row' }, select, slider, readout, preview), extra ? h('div', { class: 'sound-extra' }, extra) : null);
  }

  // The sounds the person added (1.7.0): Add Sounds opens the computer's file dialog; each sound can be previewed and removed.
  function mySoundsBlock(redraw) {
    const st = WW.state.settings;
    async function addSounds() {
      try {
        const result = await window.api.addCustomSounds();
        if (!result || result.canceled) return;
        WW.state.settings = await WW.call('getSettings');
        if (result.skipped) WW.toast(TP(result.skipped, '{n} file could not be used as a sound', '{n} files could not be used as sounds'), 'error');
        else WW.toast(TP(result.added, '{n} sound added', '{n} sounds added'));
      } catch (error) {
        WW.toast(error.message, 'error');
      }
      redraw('sounds-add');
    }
    async function removeSound(sound) {
      try {
        const usage = await WW.call('getSoundUsage', { id: sound.id });
        if (usage.tasks > 0 || usage.settings) {
          const go = await WW.ask({
            title: T('Remove Sound'),
            message: usage.tasks > 0
              ? TP(usage.tasks, '{n} task uses this sound. It will ring with the Full-Screen Alert sound from Settings instead. Remove it?', '{n} tasks use this sound. They will ring with the Full-Screen Alert sound from Settings instead. Remove it?')
              : T('This is the Full-Screen Alert sound now. The Gentle Bell will be used instead. Remove it?'),
            choices: [{ label: T('Cancel'), value: false }, { label: T('Remove'), value: true, kind: 'primary' }],
          });
          if (!go) return;
        }
        await window.api.removeCustomSound(sound.id);
        WW.state.settings = await WW.call('getSettings');
      } catch (error) {
        WW.toast(error.message, 'error');
      }
      redraw('sounds-add');
    }
    const list = st.customSounds.length === 0
      ? h('p', { class: 'hint', id: 'my-sounds-empty', text: T('No sounds of your own yet. Add sound files from your computer.') })
      : h('ul', { class: 'my-sounds', style: { listStyle: 'none', margin: '8px 0 0', padding: '0' } }, st.customSounds.map((x) => h('li', { class: 'row tight', 'data-id': x.id },
        h('span', { class: 'my-sound-name', text: x.name }),
        h('button', { class: 'btn small', type: 'button', text: T('Preview'), 'aria-label': T('Preview \"{name}\"', { name: x.name }), onclick: () => WW.sounds.play(x.id, st.alertSoundVolume) }),
        h('button', { class: 'btn small', type: 'button', text: T('Remove'), 'aria-label': T('Remove \"{name}\"', { name: x.name }), onclick: () => removeSound(x) }))));
    return h('div', {},
      h('button', { class: 'btn small', type: 'button', id: 'sounds-add', text: T('Add Sounds'), onclick: addSounds }),
      list,
      h('p', { class: 'hint', text: T('MP3, WAV, OGG, M4A or FLAC files up to 10 MB, 20 sounds at most. WaqtWise keeps its own copy, so the sounds stay even if you move the original files. You can choose a sound for each task in its form.') }));
  }

  function soundsSection() {
    const host = h('div');
    const draw = (focusId) => {
      clear(host);
      host.appendChild(soundsContent(draw));
      const target = focusId && document.getElementById(focusId);
      if (target) target.focus();
    };
    draw();
    return section(T('Sounds'), host);
  }

  function soundsContent(redraw) {
    const st = WW.state.settings;
    const alertOptions = [...WW.sounds.ALERT_OPTIONS.slice(0, -1), ...st.customSounds.map((x) => [x.id, x.name, true]), WW.sounds.ALERT_OPTIONS[WW.sounds.ALERT_OPTIONS.length - 1]];
    // A repeating alert sound can stop by itself after 1 to 10 minutes (the alert stays until a button is pressed).
    const stopSelect = h('select', { id: 'alert-sound-stop', class: 'sel-auto', disabled: !st.alertSoundRepeat, onchange: (e) => save({ alertSoundStopMinutes: Number(e.target.value) }) },
      h('option', { value: '0', text: T('Never (until a button is pressed)'), selected: !st.alertSoundStopMinutes }),
      Array.from({ length: 10 }, (_, i) => h('option', { value: String(i + 1), text: TP(i + 1, '{n} minute', '{n} minutes'), selected: st.alertSoundStopMinutes === i + 1 })));
    return h('div', {},
      h('p', { class: 'dialog-message', text: T('Sounds are played by WaqtWise itself, from its own sounds or your files, and play only while it is running. The sound of the Windows notifications is separate: it is in Reminders & Notifications.') }),
      h('div', { class: 'settings-grid' },
        row(T('Task Done'), soundPicker({ label: T('Task Done'), options: WW.sounds.DONE_OPTIONS, idKey: 'doneSound', volumeKey: 'doneSoundVolume',
          extra: h('p', { class: 'hint', text: T('Plays when you tick a task as done.') }) })),
        row(T('Full-Screen Alert'), soundPicker({ label: T('Full-Screen Alert'), options: alertOptions, idKey: 'alertSound', volumeKey: 'alertSoundVolume',
          extra: h('div', {},
            toggle(T('Repeat the Sound'), st.alertSoundRepeat, (v) => { stopSelect.disabled = !v; save({ alertSoundRepeat: v }); }),
            h('div', { class: 'row tight', style: { marginTop: '8px' } }, h('label', { for: 'alert-sound-stop', text: T('Stop the Sound After') }), stopSelect),
            h('p', { class: 'hint', text: T('When the sound repeats, it can stop by itself; the alert stays on the screen until you press a button.') }),
            h('p', { class: 'hint', text: T('Plays when a full-screen alert appears (on one screen only, even if several are covered).') })) })),
        row(T('My Sounds'), mySoundsBlock(redraw))));
  }

  function categoriesSection() {
    const list = h('div');
    const draw = () => {
      clear(list);
      WW.state.categories.forEach((c) => {
        const name = h('input', { type: 'text', value: c.name, maxlength: '40', 'aria-label': T('Name of {name}', { name: c.name }) });
        const color = h('input', { type: 'color', value: c.color, 'aria-label': T('Color of {name}', { name: c.name }) });
        const commit = async () => {
          try {
            WW.state.categories = await WW.call('updateCategory', { id: c.id, name: name.value, color: color.value });
            WW.toast(T('Category Saved'));
          } catch (error) {
            WW.toast(error.message, 'error');
            name.value = c.name;
          }
          draw();
        };
        name.addEventListener('change', commit);
        color.addEventListener('change', commit);
        list.appendChild(h('div', { class: 'cat-row' }, color, name,
          h('button', {
            class: 'btn small danger', text: T('Delete'),
            onclick: async () => {
              const ok = await WW.ask({
                title: T('Delete Category'), message: T('Delete "{name}"? Tasks in this category are kept, but they become uncategorized.', { name: c.name }),
                choices: [{ label: T('Cancel'), value: false }, { label: T('Delete'), value: true, kind: 'danger' }],
              });
              if (!ok) return;
              WW.state.categories = await WW.call('deleteCategory', { id: c.id });
              draw();
            },
          })));
      });
      const newName = h('input', { type: 'text', placeholder: T('New Category Name'), maxlength: '40', 'aria-label': T('New Category Name') });
      const newColor = h('input', { type: 'color', value: '#3b82f6', 'aria-label': T('New Category Color') });
      list.appendChild(h('div', { class: 'cat-row' }, newColor, newName,
        h('button', {
          class: 'btn small primary', text: T('Add'),
          onclick: async () => {
            try {
              WW.state.categories = await WW.call('addCategory', { name: newName.value, color: newColor.value });
              draw();
            } catch (error) {
              WW.toast(error.message, 'error');
            }
          },
        })));
    };
    draw();
    return section(T('Categories'), list);
  }


  // ---- Full-screen reminder ------------------------------------------------------------------------------

  const FONTS = ['Segoe UI', 'Tahoma', 'Arial', 'Verdana', 'Georgia', 'Times New Roman'];
  const presetList = () => [
    ['dark', T('Dark')], ['light', T('Light')], ['highContrast', T('High Contrast')], ['red', T('Red Alert')], ['calm', T('Calm Green')],
  ];
  const sampleItem = () => ({
    id: 'preview', taskId: '__sample__', dateKey: '2026-01-01', title: T('Study SQL: Joins and Subqueries'),
    notes: T('Open the exercises from yesterday.\nFinish chapter 4, then try the practice questions.'),
    startLabel: `12:00 ${T('PM')}`, endLabel: `12:45 ${T('PM')}`, durationLabel: T('{m}m', { m: 45 }), zoneName: 'Dhuhr → Asr', zoneIndex: 2,
    categoryName: T('Study'), categoryColor: '#8b5cf6', priority: 'High', snoozed: false, day: WW.state.day ? WW.art.dayOf(WW.state.day, { zoneIndex: 2, zonePct: 6 }) : undefined,
  });

  // setIn(object, ['name', 'size'], 90) -> a copy with that value changed
  function setIn(object, keys, value) {
    const copy = JSON.parse(JSON.stringify(object));
    let node = copy;
    keys.slice(0, -1).forEach((k) => { node = node[k]; });
    node[keys[keys.length - 1]] = value;
    return copy;
  }
  function getIn(object, keys) {
    return keys.reduce((node, k) => node[k], object);
  }
  function nestedPatch(keys, value) {
    return keys.reduceRight((inner, key) => ({ [key]: inner }), value);
  }

  function alertSection() {
    const preview = h('div', { class: 'alert-preview', 'aria-label': T('Preview of the Full-Screen Reminder') });
    const themeNote = h('p', { class: 'hint', id: 'alert-theme-note', text: T('The theme draws this reminder while its look is unchanged. Change a color, the font or the background and your own look is used instead.') });

    function drawPreview() {
      const background = previewBackground();
      const appearance = window.WWLooks.alertLook({ ...WW.state.settings, theme: WW.themeNow() }, Boolean(background));
      themeNote.hidden = !appearance.scene;
      const { frame } = WW.AlertView.render(preview, {
        item: sampleItem(), remaining: 0, appearance,
        snoozeMinutes: WW.state.settings.snoozeMinutes, guardActive: false, background,
      }, null);
      // zoom, not transform: a glass panel (backdrop-filter) inside a scaled box shows the picture behind it mirrored and out of place
      const fit = () => { frame.style.zoom = String(preview.clientWidth / 1280); };
      fit();
      requestAnimationFrame(fit);
    }

    // Change one appearance value. `commit` false = only update the preview while a slider is being dragged.
    async function change(keys, value, commit = true) {
      // a color, the font or where the text stands, while the theme draws the reminder over a picture: the person's own look again
      const own = isLook(keys) && themeOnPicture();
      WW.state.settings = { ...WW.state.settings, alertAppearance: setIn(WW.state.settings.alertAppearance, keys, value), ...(own ? { alertBackground: { ...bgValue(), style: 'own' } } : {}) };
      drawPreview();
      if (own) drawBackground();
      if (!commit) return;
      try {
        WW.state.settings = await WW.call('saveSettings', { alertAppearance: nestedPatch(keys, value), ...(own ? { alertBackground: { style: 'own' } } : {}) });
      } catch (error) {
        WW.toast(error.message, 'error');
        WW.state.settings = await WW.call('getSettings');
        WW.renderSettings();
      }
    }

    const value = (keys) => getIn(WW.state.settings.alertAppearance, keys);
    const color = (keys, label) => h('input', { type: 'color', value: value(keys), 'aria-label': label, onchange: (e) => change(keys, e.target.value) });
    const check = (keys, label) => h('label', { class: 'switch' },
      h('input', { type: 'checkbox', checked: value(keys), 'aria-label': label, onchange: (e) => change(keys, e.target.checked) }), h('span', { text: label }));
    const slider = (keys, min, max, label) => {
      const readout = h('span', { class: 'hint', text: T('{n} px', { n: value(keys) }) });
      return h('span', { class: 'row tight' },
        h('input', {
          type: 'range', min: String(min), max: String(max), value: String(value(keys)), 'aria-label': label, style: { width: '220px' },
          oninput: (e) => { readout.textContent = T('{n} px', { n: e.target.value }); change(keys, Number(e.target.value), false); },
          onchange: (e) => change(keys, Number(e.target.value)),
        }), readout);
    };
    const select = (keys, options, label) => h('select', { class: 'sel-auto', 'aria-label': label, onchange: (e) => change(keys, e.target.value) },
      options.map(([v, l]) => h('option', { value: v, text: l, selected: value(keys) === v })));

    const chooseLook = async (patch) => {
      WW.state.settings = await WW.call('saveSettings', patch);
      const y = window.scrollY;
      WW.renderSettings();
      window.scrollTo(0, y);
    };
    // In a theme that draws the reminder itself, the first button gives it back to the theme (what is shown stays as chosen).
    const presets = h('div', { class: 'row', id: 'alert-presets' },
      window.WWLooks.SCENES[WW.state.settings.look] ? h('button', {
        class: 'btn small', type: 'button', 'data-preset': 'theme', text: T('The Theme’s Look'),
        onclick: () => chooseLook({ alertAppearance: window.WWLooks.PLAIN_ALERT, alertOwnLook: false, alertBackground: { style: 'theme' } }),
      }) : null,
      presetList().map(([key, label]) => h('button', {
        class: 'btn small', type: 'button', 'data-preset': key, text: label,
        onclick: async () => chooseLook({ alertAppearance: await WW.call('getAlertPreset', key), alertOwnLook: true, ...(themeOnPicture() ? { alertBackground: { style: 'own' } } : {}) }),
      })));

    // ---- the picture behind the alert (1.4.0) ----
    const bgBox = h('div', { class: 'settings-grid', id: 'alert-bg-settings' });
    const images = () => WW.state.alertImages || [];
    const bgValue = () => WW.state.settings.alertBackground;
    const themed = () => Boolean(window.WWLooks.SCENES[WW.state.settings.look]); // Breeze has no arrangement of its own for the reminder
    const themeOnPicture = () => themed() && bgValue().mode === 'images' && bgValue().style === 'theme';
    const isLook = (keys) => ['backgroundColor', 'textColor', 'accentColor', 'fontFamily', 'alignment'].includes(keys[0]) || keys[1] === 'color';

    // The picture the small preview shows: the fixed one (or the first), with the chosen blur, darkening and panel.
    function previewBackground() {
      const bg = bgValue();
      const list = images();
      if (bg.mode !== 'images' || list.length === 0) return null;
      const shown = list.find((x) => x.id === bg.fixedId) || list[0];
      return shown.thumb ? { url: shown.thumb, blur: bg.blur, dim: bg.dim, panel: bg.panel, glassBlur: bg.glassBlur, glassDim: bg.glassDim, position: bg.position } : null;
    }

    // `commit` false = only update the preview while a slider is being dragged.
    async function saveBackground(patch, commit = true) {
      WW.state.settings = { ...WW.state.settings, alertBackground: { ...bgValue(), ...patch } };
      drawPreview();
      if (!commit) return;
      try {
        WW.state.settings = await WW.call('saveSettings', { alertBackground: patch });
      } catch (error) {
        WW.toast(error.message, 'error');
        WW.state.settings = await WW.call('getSettings');
      }
      drawBackground();
      drawPreview();
    }

    const choices = (label, key, options) => h('div', { class: 'segmented', role: 'group', 'aria-label': label },
      options.map(([v, text]) => h('button', {
        type: 'button', class: bgValue()[key] === v ? 'on' : '', text, 'aria-pressed': String(bgValue()[key] === v), 'data-bg': `${key}-${v}`,
        onclick: () => saveBackground({ [key]: v }),
      })));
    const percent = (key, max, label) => {
      const readout = h('span', { class: 'hint', text: T('{n}%', { n: bgValue()[key] }) });
      return h('span', { class: 'row tight' },
        h('input', {
          type: 'range', min: '0', max: String(max), step: '10', value: String(bgValue()[key]), 'aria-label': label, id: `alert-bg-${key}`, style: { width: '220px' },
          oninput: (e) => { readout.textContent = T('{n}%', { n: e.target.value }); saveBackground({ [key]: Number(e.target.value) }, false); },
          onchange: (e) => saveBackground({ [key]: Number(e.target.value) }),
        }), readout);
    };

    async function addPictures() {
      try {
        const result = await window.api.addAlertImages();
        if (!result || result.canceled) return;
        WW.state.alertImages = result.images;
        WW.state.settings = await WW.call('getSettings');
        if (result.skipped) WW.toast(TP(result.skipped, '{n} file could not be used as a picture', '{n} files could not be used as pictures'), 'error');
        else WW.toast(TP(result.added, '{n} picture added', '{n} pictures added'));
      } catch (error) {
        WW.toast(error.message, 'error');
      }
      drawBackground();
      drawPreview();
    }

    async function removePicture(item) {
      try {
        WW.state.alertImages = await window.api.removeAlertImage(item.id);
        WW.state.settings = await WW.call('getSettings');
      } catch (error) {
        WW.toast(error.message, 'error');
      }
      drawBackground();
      drawPreview();
      const add = document.getElementById('alert-bg-add');
      if (add) add.focus();
    }

    function pictureGrid() {
      const bg = bgValue();
      const shownId = (images().find((x) => x.id === bg.fixedId) || images()[0] || {}).id;
      if (images().length === 0) return h('p', { class: 'hint', id: 'alert-bg-empty', text: T('No pictures yet. Add one or more from your computer.') });
      return h('div', { class: 'bg-grid' }, images().map((x) => {
        const fixed = bg.pick === 'fixed' && x.id === shownId;
        const thumb = h('button', {
          type: 'button', class: `bg-thumb ${fixed ? 'on' : ''}`, 'aria-pressed': String(fixed), disabled: bg.pick !== 'fixed',
          'aria-label': T('Use "{name}"', { name: x.name }), title: x.name,
          onclick: () => saveBackground({ fixedId: x.id }),
        });
        if (x.thumb) thumb.style.backgroundImage = `url("${x.thumb}")`;
        return h('div', { class: 'bg-item', 'data-id': x.id },
          thumb,
          fixed ? h('span', { class: 'bg-shown', text: T('Shown') }) : null,
          h('button', { type: 'button', class: 'bg-remove', text: '✕', 'aria-label': T('Remove "{name}"', { name: x.name }), onclick: () => removePicture(x) }));
      }));
    }

    function drawBackground() {
      const bg = bgValue();
      const rows = [
        subheading(T('Background')),
        row(T('Behind the Text'), h('div', {},
          choices(T('Behind the Text'), 'mode', [['color', T('Solid Color')], ['images', T('Pictures')]]),
          h('p', { class: 'hint', text: bg.mode === 'color' ? T('The background color above is used.') : T('A picture covers the screen behind the text.') }))),
      ];
      if (bg.mode === 'images') {
        rows.push(
          row(T('Your Pictures'), h('div', {},
            pictureGrid(),
            h('div', { class: 'row', style: { marginTop: '10px' } },
              h('button', { type: 'button', class: 'btn', id: 'alert-bg-add', text: T('Add Pictures'), disabled: images().length >= 20, onclick: WW.oneAtATime(addPictures) })),
            h('p', { class: 'hint', text: T('JPG, PNG or WebP, up to 20 pictures. A copy is kept with your data, so a picture stays even if you move the file.') }))),
          row(T('Which Picture'), h('div', {},
            choices(T('Which Picture'), 'pick', [['fixed', T('One Fixed Picture')], ['random', T('Random Each Time')]]),
            h('p', { class: 'hint', text: bg.pick === 'fixed' ? T('Click a picture to choose the one that is shown.') : T('A different picture each time (never the same one twice in a row).') }))),
          themed() ? row(T('Look With a Picture'), h('div', {},
            choices(T('Look With a Picture'), 'style', [['own', T('My Colors and Font')], ['theme', T('The Theme’s Look')]]),
            h('p', { class: 'hint', text: bg.style === 'theme' ? T('The theme sets the colors, the font and the place of the text over your picture. Blur, darkening and glass are still yours.') : T('Your colors, your font and the text position you choose here.') }))) : null,
          row(T('Background Blur'), percent('blur', 100, T('Background Blur'))),
          row(T('Darken'), h('div', {}, percent('dim', 80, T('Darken')), h('p', { class: 'hint', text: T('Makes the picture darker so the text is easy to read.') }))),
          row(T('Text Panel'), h('div', {},
            choices(T('Text Panel'), 'panel', [['none', T('None')], ['glass', T('Glass')]]),
            bg.panel === 'glass' ? h('div', { style: { marginTop: '10px' } },
              h('div', { class: 'hint', text: T('Glass Blur') }), percent('glassBlur', 100, T('Glass Blur')),
              h('div', { class: 'hint', style: { marginTop: '8px' }, text: T('Glass Darken') }), percent('glassDim', 80, T('Glass Darken'))) : null)),
          themeOnPicture() ? null : row(T('Text Position'), choices(T('Text Position'), 'position', [['center', T('Center')], ['bottom', T('Bottom')]])),
          row(T('Use Pictures For'), h('div', {},
            h('select', { class: 'sel-auto', id: 'alert-bg-usefor', 'aria-label': T('Use Pictures For'), onchange: (e) => saveBackground({ useFor: e.target.value }) },
              h('option', { value: 'all', text: T('Every Reminder'), selected: bg.useFor === 'all' }),
              h('option', { value: 'chosen', text: T('Only Tasks I Choose'), selected: bg.useFor === 'chosen' })),
            h('p', { class: 'hint', text: T('Each task can also choose for itself in its form (Reminders → Alert Background).') }))),
          row(T('Routine Alerts'), choices(T('Routine Alerts'), 'routines', [['default', T('Follow This Setting')], ['color', T('Solid Color')]])));
      }
      // Keep the keyboard where it was (the controls are drawn again after each change).
      const active = document.activeElement;
      const again = active && bgBox.contains(active) ? (active.id ? `#${active.id}` : active.dataset.bg ? `[data-bg="${active.dataset.bg}"]` : null) : null;
      clear(bgBox).append(...rows.filter(Boolean));
      if (again) { const el = bgBox.querySelector(again); if (el) el.focus(); }
    }
    drawBackground();
    if (window.api.getAlertImages) {
      window.api.getAlertImages().then((list) => { WW.state.alertImages = list || []; drawBackground(); drawPreview(); }).catch(() => {});
    }

    const box = section(T('Full-Screen Reminder'),
      h('p', { class: 'dialog-message', text: T('At the exact start time of a task that has the full-screen alert switched on, a full-screen reminder covers the screen so it cannot be missed. It stays until you click a button.') }),
      h('div', { class: 'settings-grid' },
        subheading(T('Behavior')),
        row(T('Full-Screen Alerts'), onOffSwitch(T('Full-Screen Reminders'), WW.state.settings.fullScreenAlerts, (v) => save({ fullScreenAlerts: v }), T('Each task also has its own switch in the task form. With this off, no full-screen alert appears.'))),
        row(T('New Tasks'), toggle(T('Switch the full-screen alert on for new tasks'), WW.state.settings.fullScreenDefaultForNewTasks, (v) => save({ fullScreenDefaultForNewTasks: v }))),
        row(T('Screens'), h('select', { class: 'sel-auto', 'aria-label': T('Screens'), onchange: (e) => save({ alertScreens: e.target.value }) },
          h('option', { value: 'all', text: T('All Screens'), selected: WW.state.settings.alertScreens === 'all' }),
          h('option', { value: 'main', text: T('Main Screen Only'), selected: WW.state.settings.alertScreens === 'main' }))),
        subheading(T('Look')),
        themeNote,
        row(T('Ready-Made Looks'), presets),
        row(T('Colors'), h('div', { class: 'row' },
          h('span', { text: T('Background') }), color(['backgroundColor'], T('Background Color')),
          h('span', { text: T('Text') }), color(['textColor'], T('Text Color')),
          h('span', { text: T('Accent') }), color(['accentColor'], T('Accent Color')))),
        row(T('Font'), h('div', { class: 'row' },
          select(['fontFamily'], FONTS.map((f) => [f, f]), T('Font')),
          select(['alignment'], [['center', T('Centered')], ['left', T('Left Aligned')]], T('Alignment')))),
        row(T('Task Name'), h('div', {},
          slider(['name', 'size'], 24, 160, T('Task Name Size')),
          h('div', { class: 'row', style: { marginTop: '8px' } }, color(['name', 'color'], T('Task Name Color')),
            check(['name', 'bold'], T('Bold')), check(['name', 'italic'], T('Italic')), check(['name', 'uppercase'], T('CAPITALS'))))),
        row(T('Notes'), h('div', {},
          check(['notes', 'show'], T('Show the Notes')),
          h('div', { style: { marginTop: '8px' } }, slider(['notes', 'size'], 14, 96, T('Notes Size'))),
          h('div', { class: 'row', style: { marginTop: '8px' } }, color(['notes', 'color'], T('Notes Color')),
            check(['notes', 'bold'], T('Bold')), check(['notes', 'italic'], T('Italic'))))),
        subheading(T('What It Shows')),
        row(T('Details Shown'), h('div', { class: 'row' },
          check(['show', 'time'], T('Time')), check(['show', 'duration'], T('Duration')), check(['show', 'zone'], T('Zone')),
          check(['show', 'category'], T('Category')), check(['show', 'priority'], T('Priority')))),
        row(T('Buttons Shown'), h('div', {},
          h('div', { class: 'row' },
            check(['buttons', 'snooze'], T('Snooze')), check(['buttons', 'open'], T('Open Task')), check(['buttons', 'done'], T('Mark as Done'))),
          h('p', { class: 'hint', text: T('"Got It" is always shown, so the reminder can always be closed.') })))),
      bgBox,
      h('div', { style: { marginTop: '16px' } },
        preview,
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', {
            class: 'btn', text: T('Preview Full Screen'),
            onclick: async () => {
              try { await window.api.previewAlert(); } catch (error) { WW.toast(error.message, 'error'); }
            },
          }),
          h('span', { class: 'hint', text: T('Shows the real full-screen reminder with an example task. Click "Got It" to close it.') }))));
    requestAnimationFrame(drawPreview);
    drawPreview();
    return box;
  }

  const CUSTOM_VALUE = '__custom__';
  let customPending = false; // "Custom City…" chosen but not saved yet
  let pickerCountry = null; // the country shown in the picker when it is not the country of the city in use

  // Name, latitude, longitude and time zone of a city that is not in the list.
  function customCityPanel(s) {
    const c = s.customCity || {};
    const computerZone = (WW.state.city && WW.state.city.computerTimeZone) || '';
    const field = (label, value, type, extra = {}) => h('input', { type, value: value === undefined || value === null ? '' : String(value), 'aria-label': label, placeholder: label, ...extra });
    const name = field(T('City Name'), c.name, 'text', { maxlength: '40' });
    const lat = field(T('Latitude'), c.latitude, 'text', { inputmode: 'decimal' });
    const lon = field(T('Longitude'), c.longitude, 'text', { inputmode: 'decimal' });
    const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    const zone = field(T('Time Zone'), c.timeZone || computerZone, 'text', { list: 'tz-list', spellcheck: 'false' });
    const note = h('p', { class: 'hint' });
    const num = (el) => (el.value.trim() === '' ? NaN : Number(el.value.trim().replace(',', '.')));
    const info = () => {
      const city = WW.state.city;
      note.textContent = city && city.custom && city.differs
        ? T("Prayer times (zone start and end) are shown in {zone} time. Your tasks keep using this computer's clock ({computer}).", { zone: city.timeZone, computer: city.computerTimeZone })
        : T('Prayer times are worked out from the latitude and longitude, and shown in the time zone you enter.');
    };
    info();
    return h('div', { class: 'custom-city' },
      h('div', { class: 'row' }, name),
      h('div', { class: 'row' }, lat, lon),
      h('div', { class: 'row' }, zone,
        h('button', { type: 'button', class: 'btn', text: T("This Computer's Time Zone"), onclick: () => { zone.value = computerZone; } })),
      h('datalist', { id: 'tz-list' }, zones.map((z) => h('option', { value: z }))),
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn primary', text: T('Save City'),
          onclick: async () => {
            const latitude = num(lat);
            const longitude = num(lon);
            if (Number.isNaN(latitude) || Number.isNaN(longitude)) { WW.toast(T('Latitude and longitude must be numbers, like 24.7136 and 46.6753'), 'error'); return; }
            await save({ useCustomCity: true, countryCode: null, customCity: { name: name.value, latitude, longitude, timeZone: zone.value } });
            if (WW.state.settings.useCustomCity) { customPending = false; await WW.refreshCity(); WW.toast(T('City Saved')); WW.renderSettings(); }
          },
        })),
      note);
  }

  // The language switch. Its own labels are always shown in both languages, so it can be found from either one.
  // The language, and how the app sits in Windows.
  function generalSection() {
    const s = WW.state.settings;
    const current = WW.state.settings.language || 'en';
    const choose = async (code) => {
      if (code === current) return;
      try {
        await WW.call('saveSettings', { language: code });
        await WW.reloadEverything();
      } catch (error) {
        WW.toast(error.message, 'error');
      }
    };
    const button = (code, label) => h('button', {
      type: 'button', class: current === code ? 'on' : '', text: label, lang: code, 'aria-pressed': String(current === code),
      onclick: () => choose(code),
    });
    return section(generalTitle(),
      h('div', { class: 'settings-grid' },
        row(T('App Language'), h('div', {},
          h('div', { class: 'segmented lang-switch', role: 'group', 'aria-label': 'اللغة / Language' }, button('en', 'English'), button('ar', 'العربية')),
          h('p', { class: 'hint', text: T('The whole app changes at once: texts and screen direction. Numbers stay 0123456789.') }))),
        row(T('Start with Windows'), toggle(T('Start WaqtWise when Windows starts (in the tray)'), s.startWithWindows, (v) => save({ startWithWindows: v }))),
        row(T('Background Message'), toggle(T('Show the "still running in the background" message'), s.showBackgroundMessage, (v) => save({ showBackgroundMessage: v }), T('Shown once, the next time the window is closed. Closing the window keeps WaqtWise running in the tray so reminders keep working.'))),
        row(T('Tray Icon'), h('div', {},
          h('select', { class: 'sel-auto', id: 'tray-icon', 'aria-label': T('Tray Icon'), onchange: (e) => save({ trayIcon: e.target.value }) },
            h('option', { value: 'normal', text: T('Normal Icon'), selected: s.trayIcon !== 'monochrome' }),
            h('option', { value: 'monochrome', text: T('Monochrome Icon'), selected: s.trayIcon === 'monochrome' })),
          h('p', { class: 'hint', text: T('The icon near the clock. Monochrome is white on a dark taskbar and black on a light one, and it changes by itself when the Windows mode changes.') }))),
        row(T('Scroll Bars'), h('div', {},
          toggle(T('Show the scroll bar of the main window'), s.showPageScrollbar, (v) => save({ showPageScrollbar: v })),
          toggle(T('Show the scroll bars of windows, menus and lists'), s.showListScrollbars, (v) => save({ showListScrollbars: v })),
          h('p', { class: 'hint', text: T('Hiding a scroll bar only hides the bar: the mouse wheel, the touchpad and the keyboard still scroll.') })))));
  }


  // ---- Daily View: what each task row shows ------------------------------------------------------------
  // Must match TASK_INFO in src/core/task-info.js (a test checks that).
  const TASK_INFO_DEF = () => [
    ['time', T('Start Time'), T('The Time the Task Starts')],
    ['endTime', T('End Time'), T('The Time the Task Ends')],
    ['duration', T('Duration'), T('How Long the Task Takes')],
    ['priority', T('Priority'), T('The Coloured Diamond: Low, Medium or High')],
    ['category', T('Category'), T('The Category Name and Colour')],
    ['status', T('Status'), T('"Not Done" and "In Progress"')],
    ['conflicts', T('Conflicts'), T('Which Tasks Overlap This One')],
    ['repeat', T('Repeat'), T('How Often the Task Repeats')],
    ['startRule', T('What the Start Follows'), T('A prayer or another task the start time is based on')],
    ['reminders', T('Reminders'), T('When the Reminders Go Off')],
    ['fullScreen', T('Full-Screen Alert'), T('That a full-screen alert is on')],
    ['notes', T('Notes'), T('The First Line of the Notes')],
    ['continues', T('Continues into Next Zone'), T('When the task runs past the end of its zone')],
    ['backupStart', T('Backup Start Time Warning'), T('When the prayer time was not available and a backup time is used')],
  ];

  // A made-up task that has every detail, so the preview can show whichever ones are switched on.
  const sampleTaskRow = () => {
    const cat = (WW.state.categories || []).find((c) => c.id === 'cat-study');
    return {
      id: 'preview', taskId: '__sample__', dateKey: '2026-01-01', title: T('Study SQL'), notes: '',
      startLabel: `9:00 ${T('AM')}`, endLabel: `9:45 ${T('AM')}`, endsNextDay: false, afterMidnight: false,
      durationLabel: T('{m}m', { m: 45 }), categoryName: cat ? cat.name : T('Study'), categoryColor: cat ? cat.color : '#8b5cf6', priority: 'High',
      done: false, overdue: false, inProgress: true, overlaps: true, conflictWith: [T('Team Call')],
      extendsPastZoneEnd: true, startWarning: T('Backup Start Time'),
      repeatSummary: T('Every Day'),
      startRuleLabel: T('Starts {time} after {prayer}', { time: T('{m}m', { m: 10 }), prayer: T('Asr') }),
      reminderOffsets: [60, 10], hasFullScreen: true, notesLine: T('Open the exercises from yesterday.'),
    };
  };

  // The week, what counts as late, and what the Daily View shows.
  function daysSection() {
    const preview = h('div', { class: 'daily-preview', 'aria-label': T('Preview of a task in the Daily View') });
    preview.inert = true; // only a picture: it cannot be ticked or opened
    const current = () => WW.state.settings.taskInfo;
    const drawPreview = () => { clear(preview).appendChild(WW.taskRow(sampleTaskRow(), current())); };

    const setAll = async (patch) => {
      await save({ taskInfo: patch });
      const y = window.scrollY;
      WW.renderSettings();
      window.scrollTo(0, y);
    };
    const defaults = { time: true, endTime: false, duration: true, priority: true, category: true, status: true, conflicts: true, repeat: false, startRule: false, reminders: false, fullScreen: false, notes: false, continues: true, backupStart: true };
    const everything = Object.fromEntries(Object.keys(defaults).map((k) => [k, true]));
    const nothing = Object.fromEntries(Object.keys(defaults).map((k) => [k, false]));

    const boxes = h('div', { class: 'info-grid' }, TASK_INFO_DEF().map(([id, label, about]) =>
      h('label', { class: 'info-item', title: about },
        h('input', {
          type: 'checkbox', checked: Boolean(current()[id]), 'data-info': id,
          onchange: async (e) => { await save({ taskInfo: { [id]: e.target.checked } }); drawPreview(); },
        }),
        h('span', {},
          h('span', { class: 'info-name', text: label }),
          h('span', { class: 'info-about', text: about })))));

    const s = WW.state.settings;
    const weekStart = h('select', { class: 'sel-auto', 'aria-label': T('First Day of the Week'), onchange: (e) => save({ weekStart: Number(e.target.value) }) },
      [6, 0, 1].map((d) => [d, i18n.weekdayLong(d)]).map(([v, l]) => h('option', { value: v, text: l, selected: s.weekStart === v })));

    const lateHours = Math.floor(s.lateAfterMinutes / 60);
    const lateMins = s.lateAfterMinutes % 60;
    const commitLate = async (hours, minutes) => {
      await save({ lateAfterMinutes: hours * 60 + minutes });
      WW.renderSettings();
    };
    const lateAfter = h('span', { class: 'row' },
      numberField(lateHours, 0, 168, T('hours'), (n) => commitLate(n, lateMins), T('Late After, Hours')),
      numberField(lateMins, 0, 59, T('minutes'), (n) => commitLate(lateHours, n), T('Late After, Minutes')));

    const workingDays = h('span', { class: 'daytoggle' },
      dayLabels().map((label, i) => h('button', {
        type: 'button', class: s.workingDays.includes(i) ? 'on' : '', text: label, 'aria-pressed': String(s.workingDays.includes(i)),
        onclick: async () => {
          const next = s.workingDays.includes(i) ? s.workingDays.filter((d) => d !== i) : [...s.workingDays, i];
          await save({ workingDays: next });
          WW.renderSettings();
        },
      })));

    drawPreview();
    return section(T('Days & Tasks'),
      h('div', { class: 'settings-grid' },
        subheading(T('Week and Lateness')),
        row(T('First Day of the Week'), h('div', {}, weekStart, h('p', { class: 'hint', text: T('The day cards at the top of the Daily View and the weeks in Statistics start from this day.') }), h('p', { class: 'hint', text: T('Careful: tasks that repeat every 2 or more weeks also count their weeks from this day, so changing it can move them to other weeks.') }))),
        row(T('Working Days'), h('div', {}, workingDays, h('p', { class: 'hint', text: T('Used by "last working day" repeat rules.') }))),
        row(T('Late Tasks'), h('div', {}, lateAfter, h('p', { class: 'hint', text: T('A task counts as late when you tick it as done more than this long after its start time. Used by the lateness charts in Statistics.') }))),
        subheading(T('Daily View')),
        row(T('Task Details'), h('div', {},
          h('p', { class: 'hint first', text: T('Choose what is shown on each task in the Daily View. The task name and the done tick are always shown.') }),
          h('div', { class: 'row' },
            h('button', { class: 'btn small', type: 'button', id: 'info-all', text: T('Show Everything'), onclick: () => setAll(everything) }),
            h('button', { class: 'btn small', type: 'button', id: 'info-default', text: T('Standard'), onclick: () => setAll(defaults) }),
            h('button', { class: 'btn small', type: 'button', id: 'info-none', text: T('Name Only'), onclick: () => setAll(nothing) })),
          boxes)),
        row(T('Empty and Finished Zones'), h('div', {},
          h('select', { class: 'sel-auto', id: 'collapse-zones', 'aria-label': T('Empty and Finished Zones'), onchange: (e) => save({ collapseZones: e.target.value === 'collapse' }) },
            [['collapse', T('Collapse')], ['full', T('Show in Full')]].map(([v, l]) => h('option', { value: v, text: l, selected: (WW.state.settings.collapseZones ? 'collapse' : 'full') === v }))),
          h('p', { class: 'hint', text: T('A zone with no tasks, and on today a zone that is over with every task done, is shown as one line. Click the line to open it.') }))),
        row(T('Preview'), h('div', {}, preview, h('p', { class: 'hint', text: T('A sample task with every detail, shown the way your choices make it look.') })))));
  }

  // The themes: a picture of each one; a click changes the whole app at once. Light or dark is a separate choice, and every theme has both.
  function themesSection() {
    const s = WW.state.settings;
    const manual = s.theme === 'light' || s.theme === 'dark';
    // [the value, its name, whether it is the one in use]
    const choices = (label, options) => h('div', { class: 'segmented', role: 'group', 'aria-label': label }, options.map(([value, text, on]) => h('button', {
      type: 'button', class: on ? 'on' : '', text, 'aria-pressed': String(on), 'data-mode': value,
      onclick: async () => {
        if (on) return;
        await save({ theme: value === 'manual' ? WW.themeNow() : value }); // by hand starts with what is on the screen
        WW.renderSettings();
        const chosen = [...document.querySelectorAll('.segmented')].find((el) => el.getAttribute('aria-label') === label);
        if (chosen) chosen.querySelector('.on').focus({ preventScroll: true });
      },
    })));
    const { up, sunrise, sunset } = WW.state.daylight;
    const together = (time) => time.replace(' ', '\u00a0'); // 6:00 and PM stay on one line
    const place = { city: WW.state.city.custom ? WW.state.city.name : T(WW.state.city.name), sunrise: together(sunrise), sunset: together(sunset) };
    const explained = manual ? T('It stays as you choose it here, or with the sun and moon button at the top of the window.')
      : s.theme === 'system' ? T('Light or dark, as Windows is set.')
        : up === null ? T('The sun does not rise and set today in {city}, so Windows decides until it does.', place)
          : T('Light from sunrise to sunset, and dark at night. Today in {city}: from {sunrise} to {sunset}.', place);
    return section(T('Themes'),
      h('p', { class: 'dialog-message', text: T('A theme changes the look of every page and window. Your tasks and settings stay as they are.') }),
      h('div', { class: 'theme-cards', role: 'group', 'aria-label': T('Theme') }, WW.LOOKS().map((look) => {
        const on = s.look === look.id;
        return h('button', {
          type: 'button', class: `theme-card ${on ? 'on' : ''}`, 'data-look': look.id, 'aria-pressed': String(on),
          onclick: async () => {
            if (WW.state.settings.look === look.id) return;
            await save({ look: look.id });
            WW.renderSettings();
            const chosen = document.querySelector(`.theme-card[data-look="${look.id}"]`);
            if (chosen) chosen.focus({ preventScroll: true });
          },
        }, look.picture(),
        h('span', { class: 'theme-name' }, look.name, on ? h('span', { class: 'theme-on' }, WW.icon('check', 14, 3), T('In Use')) : null),
        h('span', { class: 'theme-about', text: look.about }));
      })),
      h('div', { class: 'settings-grid', id: 'settings-grid-mode' },
        row(T('Light or Dark'), h('div', {},
          choices(T('Light or Dark'), [['sun', T('Automatic'), s.theme === 'sun'], ['system', T('Follow Windows'), s.theme === 'system'], ['manual', T('Manual'), manual]]),
          manual ? h('div', { style: { marginTop: '10px' } }, choices(T('Manual'), [['light', T('Light'), s.theme === 'light'], ['dark', T('Dark'), s.theme === 'dark']])) : null,
          h('p', { class: 'hint', id: 'mode-hint', text: explained })))));
  }

  function prayersSection() {
    const s = WW.state.settings;
    const manual = s.useCustomCity && s.countryCode === null; // a city typed in by hand
    const customShown = manual || customPending;
    const country = pickerCountry || s.countryCode || 'EG';
    const egyptCurrent = !s.useCustomCity && (s.countryCode || 'EG') === 'EG';
    const cityChosen = async () => { pickerCountry = null; customPending = false; await WW.refreshCity(); };
    const city = h('select', {
      'aria-label': T('City'),
      onchange: async (e) => {
        if (e.target.value === '') return;
        if (e.target.value === CUSTOM_VALUE) {
          customPending = true;
          if (s.customCity) { await save({ useCustomCity: true, countryCode: null }); await WW.refreshCity(); } // the one typed in before
          WW.renderSettings();
          return;
        }
        await save({ useCustomCity: false, cityName: e.target.value, countryCode: 'EG' });
        await cityChosen();
        WW.renderSettings();
      },
    },
    [...(egyptCurrent || customShown ? [] : [h('option', { value: '', text: T('Choose a City…'), selected: true })]),
      ...WW.state.cities.map((name) => h('option', { value: name, text: T(name), selected: egyptCurrent && !customShown && s.cityName === name })),
      h('option', { value: CUSTOM_VALUE, text: T('Custom City…'), selected: customShown })]);
    const countrySel = WW.countrySelect({
      id: 'settings-country', value: country,
      onChange: (code) => { pickerCountry = code; WW.renderSettings(); },
    });
    const worldPart = () => {
      const here = s.useCustomCity && s.countryCode === country && s.customCity;
      const cityInfo = WW.state.city;
      return h('div', {},
        here ? h('p', { class: 'current-city' }, T('Current city: {city}', { city: s.customCity.name }), h('small', { text: ` · ${T('Time Zone')}: ${s.customCity.timeZone}` })) : null,
        here && cityInfo && cityInfo.custom && cityInfo.differs
          ? h('p', { class: 'hint', text: T("Prayer times (zone start and end) are shown in {zone} time. Your tasks keep using this computer's clock ({computer}).", { zone: cityInfo.timeZone, computer: cityInfo.computerTimeZone }) })
          : null,
        WW.worldCitySearch({
          country,
          onChosen: async (result) => {
            await cityChosen();
            WW.state.settings = await WW.call('getSettings');
            const method = (WW.state.methods.find((m) => m.key === result.method) || {}).label || result.method;
            WW.toast(T('City saved. Calculation method: {method} (you can change it below).', { method }));
            WW.renderSettings();
          },
        }),
        customPending ? null : h('button', { type: 'button', class: 'btn small', id: 'city-not-listed', text: T('My city is not in the list'), onclick: () => { customPending = true; WW.renderSettings(); } }));
    };
    const customPanel = customShown ? customCityPanel(s) : null;
    const method = h('select', { 'aria-label': T('Calculation Method'), onchange: (e) => save({ method: e.target.value }) },
      WW.state.methods.map((m) => h('option', { value: m.key, text: m.label, selected: s.method === m.key })));
    const adjustments = h('div', { class: 'row' },
      prayers().map(([key, label]) => h('span', { class: 'row tight' },
        h('span', { text: label }),
        numberField(s.adjustments[key], -120, 120, T('min'), (n) => save({ adjustments: { [key]: n } }), T('{label} adjustment in minutes', { label })))));
    const hijri = h('select', { 'aria-label': T('Hijri Date Adjustment'), class: 'sel-auto', onchange: (e) => save({ hijriAdjustment: Number(e.target.value) }) },
      [[-1, T('−1 day')], [0, T('No Adjustment')], [1, T('+1 day')]].map(([v, l]) => h('option', { value: v, text: l, selected: s.hijriAdjustment === v })));

    return section(T('Prayer Times'),
      h('div', { class: 'settings-grid' },
        row(T('Country'), countrySel),
        row(T('City'), h('div', {}, country === 'EG' ? city : worldPart(), customPanel)),
        row(T('Calculation Method'), method),
        row(T('Manual Adjustment'), h('div', {}, adjustments, h('p', { class: 'hint', text: T('Minutes added to the calculated time (negative = earlier).') }))),
        row(T('Hijri Date'), hijri)));
  }

  function remindersSection() {
    const s = WW.state.settings;
    return section(T('Reminders & Notifications'),
      h('div', { class: 'settings-grid' },
        row(T('Notifications'), onOffSwitch(T('Windows Notifications'), s.notificationsEnabled, (v) => save({ notificationsEnabled: v }), T('Reminder pop-ups from Windows. With this off, no pop-up appears (full-screen reminders have their own switch).'))),
        row(T('Sound'), toggle(T('Play a Sound'), s.soundEnabled, (v) => save({ soundEnabled: v }))),
        row(T('Default Reminder'), h('div', {}, numberField(s.defaultReminderOffsetMinutes, 0, 10080, T('minutes before the start'), (n) => save({ defaultReminderOffsetMinutes: n }), T('Default Reminder Minutes')),
          h('p', { class: 'hint', text: T('Used when a task has reminders turned on but no times added.') }))),
        row(T('Snooze'), numberField(s.snoozeMinutes, 1, 1440, T('minutes'), (n) => save({ snoozeMinutes: n }), T('Snooze Minutes'))),
        row(T('Zone Start'), toggle(T('Notify When Each Zone Begins'), s.zoneStartNotifications, (v) => save({ zoneStartNotifications: v }), T('A notification at each prayer time.'))),
        row(T('Test'), h('div', {},
          h('button', {
            class: 'btn', text: T('Send a Test Notification'),
            onclick: async () => {
              try {
                await window.api.testNotification();
                WW.toast(T('Test notification sent. Look at the bottom-right corner of the screen.'));
              } catch (error) {
                WW.toast(error.message, 'error');
              }
            },
          }),
          h('p', { class: 'hint', text: T('Checks that Windows shows notifications. Click the notification to open WaqtWise.') })))));
  }

  function updatesSection() {
    const s = WW.state.settings;
    return section(T('Updates'),
      h('div', { class: 'settings-grid' },
        row(T('Version'), h('div', { class: 'app-version', text: `WaqtWise ${WW.state.version || ''}` })),
        row(T('Updates'), h('div', {},
          WW.updateBox(),
          toggle(T('Check once a day'), s.autoUpdateCheck, (v) => save({ autoUpdateCheck: v }), T('Asks GitHub whether there is a newer version. With this off, WaqtWise uses the internet only when you press the buttons here.')))),
        row(T('If Something Goes Wrong'), h('div', {},
          h('button', {
            class: 'btn', type: 'button', id: 'open-logs', text: T('Open Log Folder'),
            onclick: async () => {
              try {
                const result = await window.api.openLogsFolder();
                if (!result || !result.ok) WW.toast(T('Could not open the log folder.'), 'error');
              } catch (error) {
                WW.toast(error.message, 'error');
              }
            },
          }),
          h('p', { class: 'hint', text: T('If the window ever stays empty, WaqtWise keeps a small log of what happened (no tasks or notes) that helps to find the cause.') })))));
  }

  // Saving a full backup, restoring one from a file, and under them the copies the app makes by itself.
  function dataSection() {
    const action = (id, title, about, button, onclick, kind) => h('div', { class: 'backup-row' },
      h('div', { class: 'backup-info' }, h('strong', { text: title }), h('span', { class: 'hint', text: about })),
      h('button', { class: `btn ${kind}`, type: 'button', id, text: button, onclick }));
    const copies = h('div', { class: 'backup-list', id: 'backup-copies' });
    const drawCopies = () => WW.backupRows(drawCopies).then((rows) => clear(copies).append(...rows), (error) => clear(copies).append(h('p', { class: 'hint', text: error.message })));
    drawCopies();
    return section(T('Backup'),
      h('p', { class: 'dialog-message', text: T('Your data is stored only on this computer. Save a backup now and then, and keep it somewhere else too.') }),
      h('div', { class: 'backup-list' },
        action('backup-save', T('Save a Full Backup'), T('One zip file with everything: tasks, routines, statistics, settings, and the sounds and pictures you added.'), T('Save Backup…'), () => WW.exportData(), 'primary'),
        action('backup-open', T('Restore from a File'), T('Choose a backup you saved yourself, from anywhere on your computer.'), T('Choose File…'), () => WW.importData(), 'primary')),
      subheading(T('Automatic Copies')),
      h('p', { class: 'hint', text: T('WaqtWise makes these by itself: one a day, which takes the place of the one before it, and one before you restore a backup or erase the history. They are not the files you saved.') }),
      copies,
      subheading(T('Start Again')),
      h('div', { class: 'backup-list' },
        action('history-reset', T('Erase the Completion History'), T('Erases what was done and not done on the days before today, and statistics start from today. Your tasks, routines and settings stay.'), T('Erase History…'), () => WW.askResetHistory(), 'danger')));
  }

  WW.renderSettings = function renderSettings() {
    const view = clear(document.getElementById('view'));
    const groups = PAGES();
    const pages = groups.flatMap(([, items]) => items);
    const [id, , build] = pages.find(([x]) => x === WW.state.settingsPage) || pages.find(([x]) => x === FIRST_PAGE);
    const page = build();
    page.id = `settings-${id}`;
    view.append(
      h('button', { class: 'back-link', text: WW.isRtl() ? `${T('Back to Daily View')} →` : `← ${T('Back to Daily View')}`, onclick: () => WW.showDaily() }),
      h('div', { class: 'day-head' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: T('Settings') }),
          h('div', { class: 'day-sub', text: T('Changes are saved as you make them.') }))),
      h('div', { class: 'settings-layout' }, pageList(groups, id), h('div', { class: 'settings-page' }, page)));
  };
})();
