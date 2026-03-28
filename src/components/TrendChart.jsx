import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

export default function TrendChart({ scoreHistory }) {
  if (!scoreHistory || scoreHistory.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-center">
        <p className="text-gray-500 text-sm">
          Upload a new resume version after upskilling to see your growth trend.
        </p>
        <p className="text-gray-600 text-xs mt-1">
          {scoreHistory?.length === 1 ? '1 data point recorded — need at least 2 to chart.' : 'No data yet.'}
        </p>
      </div>
    );
  }

  const labels = scoreHistory.map((s, i) => {
    const d = new Date(s.timestamp);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  });

  const data = {
    labels,
    datasets: [
      {
        label: 'Avg Skill Score',
        data: scoreHistory.map(s => s.averageScore),
        borderColor: '#6366F1',
        backgroundColor: 'rgba(99,102,241,0.12)',
        pointBackgroundColor: '#6366F1',
        pointBorderColor: '#0D1117',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        borderWidth: 2.5,
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 1,
        max: 10,
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: '#8B949E',
          font: { size: 11, family: "'Inter', sans-serif" },
          stepSize: 2,
        },
      },
      x: {
        grid: { display: false },
        ticks: {
          color: '#8B949E',
          font: { size: 11, family: "'Inter', sans-serif" },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#161B22',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#E6EDF3',
        bodyColor: '#8B949E',
        callbacks: {
          label: ctx => ` Avg score: ${ctx.raw}/10`,
        },
      },
    },
  };

  return <Line data={data} options={options} />;
}
