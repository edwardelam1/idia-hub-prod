/** Buyer-facing copy derives only from recorded stream names and counts. */
export const measurementLabels: Record<string, string> = {
  calories: 'Calories Burned', basalEnergy: 'Resting Energy', activeEnergy: 'Active Energy',
  steps: 'Step Counts', walkingSpeed: 'Walking Speed', stepLength: 'Step Length',
  doubleSupport: 'Walking Balance', walkingAsymmetry: 'Walking Asymmetry', walkingSteadiness: 'Walking Stability',
  heartRate: 'Heart Rate', hrv: 'Heart Rate Variability', restingHeartRate: 'Resting Heart Rate',
  bloodOxygen: 'Blood Oxygen', respiratoryRate: 'Breathing Rate', bloodPressure: 'Blood Pressure',
  vo2max: 'Aerobic Capacity', noiseLevel: 'Noise Exposure', uvExposure: 'UV Exposure',
  bodyTemperature: 'Body Temperature', sleep: 'Sleep', sleepAnalysis: 'Sleep Stages', lifestyle: 'Lifestyle Activity',
};
export function friendlyLabel(value: string): string {
  return measurementLabels[value] ?? value.replace(/^(health|business|lifestyle|vehicle|ford)\./i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[._-]+/g, ' ').replace(/\b\w/g, s => s.toUpperCase());
}
export function bundlePresentation(row: { category?: string; window_key?: string; participant_count?: number; data_json?: any }) {
  const mix = row.data_json?.activity_mix ?? {};
  const streams = Object.entries(mix).filter(([, count]) => Number(count) > 0).map(([key]) => key).sort();
  const labels = streams.map(friendlyLabel);
  const subject = labels.length ? labels.slice(0, 3).join(' & ') + (labels.length > 3 ? ' & More' : '') : friendlyLabel(row.category ?? 'Measurements');
  const window = ({ '24h': 'Last 24 Hours', '7d': 'Last 7 Days', '30d': 'Last 30 Days', all: 'All Time' } as Record<string, string>)[row.window_key ?? 'all'] ?? 'All Time';
  const count = Number(row.data_json?.record_count ?? 0);
  const contributors = Number(row.participant_count ?? row.data_json?.unique_users ?? row.data_json?.unique_contributors ?? 0);
  return {
    title: `${subject} — ${window}`,
    description: `${count.toLocaleString('en-US')} records covering ${labels.join(', ') || subject} in the ${window.toLowerCase()} snapshot.${contributors > 0 ? ` From ${contributors.toLocaleString('en-US')} contributor${contributors === 1 ? '' : 's'}.` : ''}${contributors === 1 ? ' This is a single-contributor dataset, not a population sample.' : ''}`,
    dataPoints: labels,
    categoryLabel: friendlyLabel(row.category ?? ''),
  };
}