type Campaign = { status: string; start_date?: string | null; end_date?: string | null };

export function phase(c: Campaign, now: number) {
  if (['active', 'approved', 'paused'].includes(c.status) &&
      c.end_date && Date.parse(c.end_date) < now) return 'expired';
  if (c.status !== 'active') return c.status;
  return c.start_date && Date.parse(c.start_date) > now ? 'scheduled' : 'running';
}

export function scheduleLabel(c: Campaign, now: number) {
  const state = phase(c, now);
  const label = state.replaceAll('_', ' ');
  const date = state === 'scheduled' ? c.start_date : c.end_date;
  if (!date || !['scheduled', 'running', 'paused'].includes(state)) return label;
  const minutes = Math.ceil((Date.parse(date) - now) / 60000);
  if (!Number.isFinite(minutes)) return label;
  const time = minutes >= 1440 ? Math.floor(minutes / 1440) + 'd ' + Math.floor(minutes % 1440 / 60) + 'h'
    : minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  return label + (state === 'scheduled' ? ' · starts in ' : ' · ends in ') + time;
}
