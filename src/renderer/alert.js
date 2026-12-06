'use strict';

// The full-screen reminder page. The main process tells it what to show; it reports button presses.

(function () {
  const WW = window.WW;
  const root = document.getElementById('alert-root');

  let state = null; // { items, appearance, snoozeMinutes, guardMs }
  let guardUntil = 0;
  let lastItemId = null;
  let guardTimer = null;
  let lastSoundSeq = 0;
  let ringing = null; // the sound that is playing now
  let languageShown = null; // the language the page is drawn in now

  let soundTimer = null; // stops a repeating sound after the minutes chosen in Settings (the alert stays)
  // The sound starts when the alert is on screen (drawn, picture included), not while the page is still busy loading, which made it
  // stutter (1.7.2). If that takes longer than SHOW_FALLBACK_MS after the arrival, it starts anyway.
  const SHOW_FALLBACK_MS = 2500;
  let pendingRing = null; // { sound } waiting for the first drawn picture
  let ringTimer = null;
  function stopSound() {
    if (soundTimer) clearTimeout(soundTimer);
    soundTimer = null;
    if (ringTimer) clearTimeout(ringTimer);
    ringTimer = null;
    pendingRing = null;
    if (ringing) ringing.stop();
    ringing = null;
  }

  function startSound(sound) {
    ringing = WW.sounds.play(sound.id, sound.volume, { repeat: sound.repeat, fallback: sound.fallbackId });
    const minutes = sound.stopAfterMinutes;
    if (sound.repeat && Number.isInteger(minutes) && minutes > 0) soundTimer = setTimeout(stopSound, minutes * 60000);
  }

  function startPendingSound() {
    if (ringTimer) clearTimeout(ringTimer);
    ringTimer = null;
    const sound = pendingRing;
    pendingRing = null;
    if (sound) startSound(sound);
  }

  // The alert (its text and buttons) is shown at once, in its solid color; the picture is decoded afterwards and fades in when it is
  // ready (1.7.2). A picture that was decoded in advance (the page is warned a little before the alert) is there from the first frame.
  let decodedUrl = null; // the picture that is decoded (the page keeps it, so drawing it is quick)
  let keepDecoded = null; // holds the decoded picture
  let fadePicture = false; // the next picture drawn fades in
  const pictureReady = () => Boolean(state && state.background && state.background.url === decodedUrl);

  function decodePicture(url) {
    if (url === decodedUrl) return Promise.resolve(true);
    const image = new Image();
    image.src = url;
    return Promise.race([image.decode().then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 4000))])
      .then((ok) => {
        if (ok) { decodedUrl = url; keepDecoded = image; }
        return ok;
      })
      .catch(() => false);
  }

  // Tells the main process the alert is drawn (so it shows the window), and starts the sound that was waiting.
  function reportPainted() {
    const detail = !state || !state.background ? 'none' : pictureReady() ? 'with' : 'later';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.alertApi.painted) window.alertApi.painted(detail);
      startPendingSound();
    }));
  }

  // A picture that is not decoded yet: decode it, then draw the alert again with it (it fades in).
  function pictureFollows() {
    const url = state && state.background && state.background.url;
    if (!url || url === decodedUrl) return;
    fadePicture = true;
    decodePicture(url).then(() => {
      if (state && state.background && state.background.url === url && url === decodedUrl) draw();
    });
  }

  window.alertApi.onWarm((message) => {
    document.body.getBoundingClientRect(); // touches the page: its memory comes back now, not when the alert is due
    if (message && typeof message.url === 'string') decodePicture(message.url);
  });

  function current() {
    return state && state.items.length > 0 ? state.items[0] : null;
  }

  function draw() {
    const item = current();
    if (!item) return;
    const guardActive = performance.now() < guardUntil;
    WW.AlertView.render(root, {
      item,
      remaining: state.items.length - 1,
      appearance: state.appearance,
      snoozeMinutes: state.snoozeMinutes,
      guardActive,
      background: pictureReady() ? state.background : null,
      fadePicture,
    }, {
      dismiss: () => { stopSound(); window.alertApi.action('dismiss', item.id); },
      snooze: (option) => { stopSound(); window.alertApi.action('snooze', item.id, option); },
      done: () => { stopSound(); window.alertApi.action('done', item.id); },
      open: () => { stopSound(); window.alertApi.action('open', item.id); },
      next: () => { stopSound(); window.alertApi.action('next', item.id); },
      stop: () => { stopSound(); window.alertApi.action('stop', item.id); },
      redraw: draw,
    });
    if (guardActive) {
      clearTimeout(guardTimer);
      guardTimer = setTimeout(draw, guardUntil - performance.now() + 20);
    } else {
      const primary = root.querySelector('button.primary');
      if (primary) primary.focus();
    }
  }

  window.alertApi.onRender((next) => {
    const first = !state;
    state = next;
    // The language (and with it the direction of the page, right to left for Arabic) follows the app's setting.
    if (WW.applyLanguage && next.language !== languageShown) { WW.applyLanguage(next.language || 'en'); languageShown = next.language; }
    const item = current();
    // Ring once for each arrival of tasks (and only on one screen, even when several are covered).
    if (next.soundSeq !== lastSoundSeq) {
      lastSoundSeq = next.soundSeq;
      stopSound();
      if (next.soundHere && next.sound && next.sound.id !== 'off') {
        pendingRing = next.sound;
        ringTimer = setTimeout(startPendingSound, Math.max(0, SHOW_FALLBACK_MS - (next.sinceArrivalMs || 0)));
      }
    }
    // A new task on screen (or the first one): ignore presses for a moment so nothing is dismissed by accident.
    if (item && (first || item.id !== lastItemId)) {
      guardUntil = performance.now() + next.guardMs;
      lastItemId = item.id;
      if (WW.AlertView.closeSnoozeChoices) WW.AlertView.closeSnoozeChoices(); // the row of other snooze lengths starts closed for each alert
    }
    draw();
    reportPainted();
    pictureFollows();
  });

  // Keyboard, once the short pause is over: Escape = "Got It". Enter presses the button that has the focus
  // ("Got It" has it when the alert appears).
  document.addEventListener('keydown', (event) => {
    const item = current();
    if (!item || performance.now() < guardUntil) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      stopSound();
      window.alertApi.action('dismiss', item.id);
    }
  });

  window.alertApi.ready();
})();
