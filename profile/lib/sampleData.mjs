function formatDate(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Deterministic sample dataset used ONLY when profile/data/github.json does not exist.
 * Cards displaying these numbers render a "Sample data" label.
 */
export function buildSampleData(username) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  // Align start to Sunday ~52 weeks ago
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 364);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const weeks = [];
  let cursor = new Date(start);
  let totalContributions = 0;
  let dayIdx = 0;

  while (cursor <= today) {
    const days = [];
    for (let w = 0; w < 7 && cursor <= today; w++) {
      // Deterministic pseudo-activity with a clear 18-day streak around week 34-36 and an active recent streak
      const weekNum = Math.floor(dayIdx / 7);
      let count = 0;
      if (dayIdx >= 238 && dayIdx <= 255) {
        count = ((dayIdx * 7) % 6) + 2;
      } else if (dayIdx >= 358) {
        count = ((dayIdx * 3) % 4) + 1;
      } else {
        const hash = ((dayIdx * 37 + weekNum * 13) % 19);
        if (hash >= 16) count = 6;
        else if (hash >= 13) count = 4;
        else if (hash >= 9) count = 2;
        else if (hash >= 6) count = 1;
      }

      const level = count === 0
        ? 'NONE'
        : count === 1
          ? 'FIRST_QUARTILE'
          : count <= 3
            ? 'SECOND_QUARTILE'
            : count <= 5
              ? 'THIRD_QUARTILE'
              : 'FOURTH_QUARTILE';

      totalContributions += count;
      days.push({
        date: formatDate(cursor),
        contributionCount: count,
        contributionLevel: level,
        weekday: cursor.getUTCDay()
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayIdx++;
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 142,
      prs: 18,
      issues: 9,
      stars: 14,
      repos: 16,
      followers: 12
    },
    languages: [
      { name: 'JavaScript', size: 480000, percent: 48 },
      { name: 'TypeScript', size: 280000, percent: 28 },
      { name: 'HTML', size: 110000, percent: 11 },
      { name: 'CSS', size: 80000, percent: 8 },
      { name: 'Python', size: 50000, percent: 5 }
    ],
    calendar: {
      totalContributions,
      weeks
    }
  };
}

export function computeCalendarMetrics(calendar) {
  const weeks = calendar?.weeks ?? [];
  const flatDays = [];
  for (let w = 0; w < weeks.length; w++) {
    const days = weeks[w]?.contributionDays ?? [];
    for (const day of days) {
      flatDays.push({ ...day, weekIdx: w });
    }
  }

  let longest = { count: 0, startDate: null, endDate: null, dates: new Set() };
  let runCount = 0;
  let runStart = null;
  let runDates = [];

  for (const d of flatDays) {
    if ((d.contributionCount ?? 0) > 0) {
      if (runCount === 0) runStart = d.date;
      runCount++;
      runDates.push(d.date);
      if (runCount > longest.count) {
        longest = {
          count: runCount,
          startDate: runStart,
          endDate: d.date,
          dates: new Set(runDates)
        };
      }
    } else {
      runCount = 0;
      runStart = null;
      runDates = [];
    }
  }

  // Current streak: walk backwards from latest day (allow today == 0 if yesterday > 0)
  let current = { count: 0, startDate: null, endDate: null };
  if (flatDays.length > 0) {
    let idx = flatDays.length - 1;
    if ((flatDays[idx].contributionCount ?? 0) === 0 && idx > 0 && (flatDays[idx - 1].contributionCount ?? 0) > 0) {
      idx--;
    }
    if ((flatDays[idx].contributionCount ?? 0) > 0) {
      current.endDate = flatDays[idx].date;
      while (idx >= 0 && (flatDays[idx].contributionCount ?? 0) > 0) {
        current.startDate = flatDays[idx].date;
        current.count++;
        idx--;
      }
    }
  }

  const totalContributions = calendar?.totalContributions ??
    flatDays.reduce((sum, d) => sum + (d.contributionCount ?? 0), 0);

  return {
    weeks,
    flatDays,
    totalContributions,
    longestStreak: longest,
    currentStreak: current,
    rangeStart: flatDays[0]?.date ?? '',
    rangeEnd: flatDays[flatDays.length - 1]?.date ?? ''
  };
}
