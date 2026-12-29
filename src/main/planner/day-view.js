'use strict';

// The Daily View, the week strip, Statistics and the upcoming-reminders list.
// These methods are added to PlannerService (see ../service.js); `this` is the service.

const { t, tp, getLanguage, weekdayShort, weekdayLong, monthLong } = require('../../core/i18n');
const core = require('../../core');

const {
  localCategoryName, deriveZone, occurrencesForPlanningDay, getOccurrences, computeDayLayout, currentPlanningDayKey, remindersInWindow, reminderOffsets, computeStats, computeRoutineStats, computePrayerTrends, resolveCity, describeStart, describeRule, normalizeRule, addDaysToKey, dateKey, formatTime12, formatDuration, formatKeyShort, weekdayOfKey, parseDateKey, isValidKey,
} = core;

// The first non-empty line of a note, cut short for a task row.
function firstLine(text) {
  const line = String(text || '').split(/\r?\n/).map((x) => x.trim()).find(Boolean) || '';
  return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

class DayViewMethods {
  // ---- for the tray menu (main process only) ------------------------------------------------------------------------------

  // The next prayer and how long until it: { name, ms, inLabel } (inLabel such as "5h 12m"; never less than 1 minute).
  getNextPrayer() {
    const nowMs = this.now().getTime();
    const next = this.nextPrayerAfter(nowMs);
    if (!next) return null;
    return { name: next.name, ms: next.ms, inLabel: formatDuration(Math.max(1, Math.ceil((next.ms - nowMs) / 60000))) };
  }

  // The next prayer after `ms` (today or tomorrow): { ms, name }.
  nextPrayerAfter(ms) {
    const provider = this.provider();
    const today = dateKey(new Date(ms));
    let best = null;
    for (const key of [addDaysToKey(today, -1), today, addDaysToKey(today, 1)]) {
      const times = provider(key);
      for (const name of PRAYERS) {
        const at = times[name] && times[name].getTime();
        if (at > ms && (!best || at < best.ms)) best = { ms: at, name: t(PRAYER_NAMES[name]) };
      }
    }
    return best;
  }

  // The next Fajr after now (the end of the current Planning Day), in milliseconds.
  nextFajrMs() {
    const nowDate = this.now();
    const provider = this.provider();
    const today = dateKey(nowDate);
    const candidates = [provider(today).fajr, provider(addDaysToKey(today, 1)).fajr];
    const next = candidates.find((d) => d.getTime() > nowDate.getTime());
    return (next || candidates[1]).getTime();
  }

  // The start of the next prayer after now (Fajr, Dhuhr, Asr, Maghrib or Isha), in milliseconds.
  nextPrayerMs() {
    const nowMs = this.now().getTime();
    const provider = this.provider();
    const today = dateKey(this.now());
    let best = null;
    for (const key of [today, addDaysToKey(today, 1)]) {
      const times = provider(key);
      for (const name of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
        const ms = times[name] && times[name].getTime();
        if (ms > nowMs && (best === null || ms < best)) best = ms;
      }
    }
    return best === null ? this.nextFajrMs() : best;
  }

  // ---- the Daily View -----------------------------------------------------------------------------------

  hijriLabel(key) {
    try {
      const noon = parseDateKey(key);
      noon.setHours(12, 0, 0, 0);
      noon.setDate(noon.getDate() + this.settings.hijriAdjustment);
      return new Intl.DateTimeFormat(getLanguage() === 'ar' ? 'ar-u-ca-islamic-umalqura-nu-latn' : 'en-US-u-ca-islamic-umalqura-nu-latn', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(noon);
    } catch (error) {
      return '';
    }
  }

  viewOccurrence(o, planningKey, nowDate, conflictTitles) {
    const category = this.categoryOf(o.categoryId);
    return {
      id: o.id,
      taskId: o.taskId,
      dateKey: o.dateKey,
      title: o.title,
      notes: o.notes,
      priority: o.priority,
      categoryName: category ? localCategoryName(category) : '',
      categoryColor: category ? category.color : '',
      startLabel: formatTime12(o.start),
      endLabel: formatTime12(o.end),
      endsNextDay: dateKey(o.end) !== dateKey(o.start),
      afterMidnight: dateKey(o.start) !== planningKey,
      durationMinutes: o.durationMinutes,
      durationLabel: formatDuration(o.durationMinutes),
      isRecurring: o.isRecurring,
      hasReminders: reminderOffsets(o.reminders, this.settings).length > 0,
      hasFullScreen: Boolean(o.reminders && o.reminders.fullScreen),
      done: o.done,
      future: planningKey > currentPlanningDayKey(this.provider(), nowDate),
      overlaps: Boolean(o.overlaps),
      conflictWith: conflictTitles || [],
      inProgress: !o.done && o.start.getTime() <= nowDate.getTime() && nowDate.getTime() < o.end.getTime(),
      leftLabel: !o.done && o.start.getTime() <= nowDate.getTime() && nowDate.getTime() < o.end.getTime() ? formatDuration(Math.max(1, Math.ceil((o.end.getTime() - nowDate.getTime()) / 60000))) : '',
      extendsPastZoneEnd: Boolean(o.extendsPastZoneEnd),
      overdue: !o.done && o.end.getTime() <= nowDate.getTime() && planningKey >= (this.history().since || ''), // nothing is "not done" in an erased past
      followsTitle: this.followsTitle(o.startDefinition),
      startWarning: o.startWarning || null,
      // Extra details a row can show (Settings -> Daily View decides which)
      repeatSummary: this.repeatSummary(o.taskId),
      startRuleLabel: describeStart(o.startDefinition, this.followsTitle(o.startDefinition)),
      reminderOffsets: reminderOffsets(o.reminders, this.settings),
      notesLine: firstLine(o.notes),
    };
  }

  // "Every 2 weeks on Sunday": the repeat rule of a task, '' for a task that does not repeat.
  repeatSummary(taskId) {
    const task = this.data.tasks.find((x) => x.id === taskId);
    return task && task.recurrence ? describeRule(normalizeRule(task.recurrence)) : '';
  }

  // For a task that follows another task: the other task's title.
  followsTitle(startDefinition) {
    if (!startDefinition || startDefinition.mode !== 'task') return null;
    const other = this.data.tasks.find((t) => t.id === startDefinition.taskId);
    return other ? other.title : t('a deleted task');
  }

  // "You have 40 minutes free before Asr." Only when nothing is running now and the gap is long enough to be useful.
  freeTimeHint(occurrences, layout, zones, nowMs) {
    const MIN_GAP_MS = 10 * 60000;
    const zoneIndex = layout.zones.findIndex((z) => nowMs >= z.start.getTime() && nowMs < z.end.getTime());
    if (zoneIndex < 0) return '';
    const zoneEnd = layout.zones[zoneIndex].end.getTime();
    const running = occurrences.some((o) => o.start.getTime() <= nowMs && nowMs < o.end.getTime());
    if (running) return '';
    const next = occurrences
      .filter((o) => !o.done && o.start.getTime() > nowMs)
      .sort((a, b) => a.start - b.start)[0];
    const taskFirst = next && next.start.getTime() < zoneEnd;
    const until = taskFirst ? next.start.getTime() : zoneEnd;
    const gap = until - nowMs;
    if (gap < MIN_GAP_MS) return '';
    const time = formatDuration(Math.floor(gap / 60000));
    if (taskFirst) return t('You have {time} free before “{task}”.', { time, task: next.title });
    const following = zones[zoneIndex + 1];
    return following ? t('You have {time} free before {zone}.', { time, zone: following.name }) : '';
  }

  // The zone happening now, 1 to 5 (the Sky theme takes its colors from it).
  getNowZone() {
    return deriveZone(this.provider(), this.now()).zone.index;
  }

  getDay(planningKey) {
    if (!isValidKey(planningKey)) throw new Error(t('That date is not valid.'));
    const provider = this.provider();
    const nowDate = this.now();
    const nowMs = nowDate.getTime();
    const forDay = core.planningDayBatch(provider, this.data.tasks, addDaysToKey(planningKey, -3), addDaysToKey(planningKey, 3), this.recurrenceOptions());
    const occurrences = forDay(planningKey);
    const layout = computeDayLayout(provider, planningKey, occurrences);
    const currentKey = currentPlanningDayKey(provider, nowDate);
    const endKey = addDaysToKey(planningKey, 1);

    // Which tasks overlap which (titles for the "Conflict with ..." note) and the overlapping stretches.
    const conflictTitles = new Map();
    const conflictSpans = [];
    for (let i = 0; i < occurrences.length; i++) {
      for (let j = i + 1; j < occurrences.length; j++) {
        const a = occurrences[i];
        const b = occurrences[j];
        // Already ordered by start, so no later task can overlap a once b starts at its end.
        if (b.start >= a.end) break;
        if (a.start >= b.end) continue;
        for (const [x, y] of [[a, b], [b, a]]) {
          if (!conflictTitles.has(x.id)) conflictTitles.set(x.id, []);
          if (!conflictTitles.get(x.id).includes(y.title)) conflictTitles.get(x.id).push(y.title);
        }
        conflictSpans.push({
          from: Math.max(a.start.getTime(), b.start.getTime()),
          to: Math.min(a.end.getTime(), b.end.getTime()),
          a: a.title,
          b: b.title,
        });
      }
    }

    const zones = layout.zones.map((z) => {
      const span = z.end.getTime() - z.start.getTime();
      const isCurrent = planningKey === currentKey && nowMs >= z.start.getTime() && nowMs < z.end.getTime();
      const segments = [...z.tasks, ...z.continued].map((o) => {
        const from = Math.max(o.start.getTime(), z.start.getTime());
        const to = Math.min(o.end.getTime(), z.end.getTime());
        const category = this.categoryOf(o.categoryId);
        return {
          from: Math.round((from - z.start.getTime()) / 60000), // minutes from the start of the zone
          minutes: Math.round((to - from) / 60000),
          leftPct: ((from - z.start.getTime()) / span) * 100,
          widthPct: Math.max(((to - from) / span) * 100, 0.8),
          color: category ? category.color : '',
          title: `${o.title} · ${formatTime12(o.start)} – ${formatTime12(o.end)}`,
          done: o.done,
        };
      });
      const zoneConflicts = conflictSpans
        .map((c) => ({ ...c, from: Math.max(c.from, z.start.getTime()), to: Math.min(c.to, z.end.getTime()) }))
        .filter((c) => c.to > c.from);
      const confSegs = zoneConflicts.map((c) => ({
        leftPct: ((c.from - z.start.getTime()) / span) * 100,
        widthPct: Math.max(((c.to - c.from) / span) * 100, 0.8),
        title: t('Conflict: “{a}” and “{b}” overlap', { a: c.a, b: c.b }),
      }));
      return {
        index: z.index,
        name: t(z.name),
        minutes: z.totalMinutes,
        freeMinutes: z.freeMinutes,
        minutesLeftLabel: isCurrent ? formatDuration(Math.max(0, Math.ceil((z.end.getTime() - nowMs) / 60000))) : '',
        taskCount: z.tasks.length,
        doneCount: z.tasks.filter((o) => o.done).length,
        confSegs,
        conflictCount: zoneConflicts.length,
        startLabel: this.zoneTimeLabel(z.start),
        startMinute: this.zoneClockMinute(z.start),
        endLabel: this.zoneTimeLabel(z.end),
        totalLabel: z.totalLabel,
        scheduledLabel: z.scheduledLabel,
        freeLabel: z.freeLabel,
        isCurrent,
        isPast: planningKey === currentKey && nowMs >= z.end.getTime(),
        nowPct: isCurrent ? ((nowMs - z.start.getTime()) / span) * 100 : null,
        segments,
        tasks: z.tasks.map((o) => this.viewOccurrence(o, planningKey, nowDate, conflictTitles.get(o.id))),
        continued: z.continued.map((o) => ({
          taskId: o.taskId,
          dateKey: o.dateKey,
          title: o.title,
          endLabel: formatTime12(o.end),
          minutesLabel: formatDuration(o.minutesInZone),
        })),
      };
    });

    const listed = zones.reduce((n, z) => n + z.taskCount, 0);
    const listedDone = zones.reduce((n, z) => n + z.doneCount, 0);
    const currentZone = zones.find((z) => z.isCurrent) || null;
    const dayStart = layout.zones[0].start.getTime();
    const dayEnd = layout.zones[layout.zones.length - 1].end.getTime();
    const inProgress = zones.flatMap((z) => z.tasks.filter((t) => t.inProgress).map((t) => t.title));

    const freeHint = planningKey === currentKey && inProgress.length === 0 ? this.freeTimeHint(occurrences, layout, zones, nowMs) : '';

    return {
      taskCount: listed,
      doneCount: listedDone,
      nowLabel: this.zoneTimeLabel(nowDate),
      dayNowPct: planningKey === currentKey ? Math.min(100, Math.max(0, ((nowMs - dayStart) / (dayEnd - dayStart)) * 100)) : null,
      currentZone: currentZone
        ? { name: currentZone.name, timeLeftLabel: currentZone.minutesLeftLabel, freeLabel: currentZone.freeLabel, nextName: (zones[currentZone.index] || {}).name || '' }
        : null,
      inProgress,
      freeHint,
      planningDayKey: planningKey,
      prevKey: addDaysToKey(planningKey, -1),
      nextKey: endKey,
      isCurrentDay: planningKey === currentKey,
      currentPlanningDayKey: currentKey,
      dateTitle: t('{weekday}, {month} {day}, {year}', {
        weekday: weekdayLong(weekdayOfKey(planningKey)), month: monthLong(Number(planningKey.slice(5, 7)) - 1), day: Number(planningKey.slice(8, 10)), year: planningKey.slice(0, 4),
      }),
      hijri: this.hijriLabel(planningKey),
      planningLine: t('Planning Day: {from} → {to}', { from: formatKeyShort(planningKey), to: formatKeyShort(endKey) }),
      week: this.weekStrip(planningKey, currentKey, forDay, occurrences),
      zones,
    };
  }

  // Seven days with the chosen planning day in the middle (three before it, three after it), for the strip at the top of the Daily View.
  // The strip does not depend on the first day of the week: stepping a day moves all the cards and the chosen one stays in the middle.
  weekStrip(planningKey, currentKey, forDay, selected) {
    const first = addDaysToKey(planningKey, -3);
    const chipName = (wd) => (getLanguage() === 'en' ? weekdayShort(wd) : weekdayLong(wd));
    const days = [];
    for (let i = 0; i < 7; i++) {
      const key = addDaysToKey(first, i);
      const wd = weekdayOfKey(key);
      const list = key === planningKey && selected ? selected : forDay ? forDay(key) : occurrencesForPlanningDay(this.provider(), this.data.tasks, key, this.recurrenceOptions());
      const done = list.filter((o) => o.done).length;
      const pct = list.length ? Math.round((done / list.length) * 100) : 0;
      days.push({
        key,
        weekday: chipName(wd),
        day: parseDateKey(key).getDate(),
        total: list.length,
        done,
        pct,
        isToday: key === currentKey,
        isSelected: key === planningKey,
        label: `${key === currentKey ? t('Today, ') : ''}${weekdayLong(wd)} ${formatKeyShort(key)}${t(', ')}${list.length ? t('{done} of {total} done', { done, total: list.length }) : t('no tasks')}`,
      });
    }
    return { days };
  }

  // The Statistics screen. query: { range: 'day'|'week'|'month'|'year'|'custom', anchorKey, fromKey, toKey }.
  getStats(query) {
    this.freezePast();
    const stats = computeStats({
      frozen: this.history(),
      provider: this.provider(),
      tasks: this.data.tasks,
      categories: this.data.categories,
      options: this.recurrenceOptions(),
      now: this.now(),
      query: query || {},
      weekStart: this.weekStart(),
      lateAfterMinutes: this.settings.lateAfterMinutes,
    });
    // The routines card (kept apart from the task numbers): the same range, worked out from the routines' own ticks.
    stats.routineStats = computeRoutineStats(this.data.routines || [], { fromKey: stats.rangeStartKey, toKey: stats.rangeEndKey }, this.now(), this.history().since);
    const shown = this.settings.statsCharts || [];
    // Preserve the aggregate API for existing callers. The task screen opts out.
    if (query?.includePrayerTrends !== false && (shown.includes('prayertimes') || shown.includes('zonelength'))) {
      stats.prayerTrends = this.buildPrayerTrends(stats.rangeStartKey, stats.rangeEndKey, true);
    }
    return stats;
  }

  getPrayerTrends(query = {}) {
    const min = '1001-01-01';
    const max = '9998-12-31';
    const valid = (key) => isValidKey(key) && key >= min && key <= max;
    const anchorKey = valid(query.anchorKey) ? query.anchorKey : dateKey(this.now());
    const range = ['week', 'month', 'custom'].includes(query.range) ? query.range : 'year';
    const fromKey = valid(query.fromKey) ? query.fromKey : anchorKey;
    const toKey = valid(query.toKey) ? query.toKey : anchorKey;
    // Reuse calendar and week-start rules with a calendar ceiling independent of task history.
    const r = core.resolveRange({ range, anchorKey, fromKey, toKey }, max, this.weekStart());
    if (r.span > 800) throw new Error(t('Choose a range of up to 800 days.'));
    const { prev, next } = core.neighbours(r, max, min);
    return {
      range, anchorKey: range === 'custom' ? r.end : anchorKey, rangeStartKey: r.start, rangeEndKey: r.end,
      rangeLabel: core.rangeLabel(r, max), prevQuery: prev, nextQuery: next,
      prayerTrends: this.buildPrayerTrends(r.start, r.end, query.free === true),
    };
  }

  buildPrayerTrends(fromKey, toKey, free) {
    const provider = this.provider();
    const { timeZone } = resolveCity(this.settings);
    const clockParts = timeZone ? new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : null;
    const minutesOfDay = (date) => {
      if (!clockParts) return date.getHours() * 60 + date.getMinutes();
      const [h, m] = clockParts.format(date).split(':').map(Number);
      return h * 60 + m;
    };
    const options = free ? this.recurrenceOptions() : null;
    // Trend buckets visit dates in order. Keep just one seven-day batch alive.
    let first, last, forDay;
    const usageFor = (key) => {
      if (!forDay || key < first || key > last) {
        first = key;
        last = core.addDaysToKey(key, 6);
        if (last > toKey) last = toKey;
        forDay = core.planningDayBatch(provider, this.data.tasks, first, last, options);
      }
      const occurrences = forDay(key);
      const zones = core.getZones(core.getBoundaries(provider, key));
      for (const zone of zones) zone.freeMinutes = core.zoneUsage(zone, occurrences).freeMinutes;
      return { zones };
    };
    return computePrayerTrends({
      provider,
      fromKey,
      toKey,
      minutesOfDay,
      layoutFor: free ? usageFor : undefined,
    });
  }

  // Next reminders, for the bell.
  getUpcoming() {
    const nowDate = this.now();
    const from = nowDate.getTime();
    const list = remindersInWindow(this.provider(), this.data.tasks, from, from + 7 * 86400000, this.settings).slice(0, 12);
    const todayKey = dateKey(nowDate);
    const tomorrowKey = addDaysToKey(todayKey, 1);
    return list.map((r) => {
      const k = dateKey(r.notifyAt);
      const day = k === todayKey ? t('Today') : k === tomorrowKey ? t('Tomorrow') : formatKeyShort(k);
      return {
        taskId: r.taskId,
        dateKey: r.dateKey,
        title: r.title,
        whenLabel: `${day}${t(', ')}${formatTime12(r.notifyAt)}`,
        startLabel: formatTime12(r.start),
        zoneName: t(r.zoneName),
      };
    });
  }
}

module.exports = { DayViewMethods };
