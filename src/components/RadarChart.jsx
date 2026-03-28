import React from 'react';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';

ChartJS.register(
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

export default function RadarChart({ userSkills, jobRequirements = null }) {
  // Guard: only render when userSkills is a valid 8-key object with values 1–10
  const isValidProfile = userSkills &&
    Object.values(userSkills).length === 8 &&
    Object.values(userSkills).every(v => typeof v === 'number' && v >= 1 && v <= 10);

  if (!isValidProfile) return null;

  // Ensure the dimensions match the object keys (always 8)
  const labels = Object.keys(userSkills);

  
  const datasets = [
    {
      label: 'Your Profile',
      data: labels.map(label => userSkills?.[label] || 0),
      backgroundColor: 'rgba(88, 166, 255, 0.15)',
      borderColor: '#58a6ff',
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: '#58a6ff',
      pointBorderColor: '#fff',
      pointHoverBackgroundColor: '#fff',
      pointHoverBorderColor: '#58a6ff'
    }
  ];

  if (jobRequirements) {
    datasets.push({
      label: 'Job Requirements',
      data: labels.map(label => jobRequirements?.[label] || 0),
      backgroundColor: 'rgba(210, 153, 34, 0.05)',
      borderColor: '#d29922',
      borderWidth: 2,
      borderDash: [4, 3],
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: '#d29922',
      pointBorderColor: '#161B22',
      pointHoverBackgroundColor: '#161B22',
      pointHoverBorderColor: '#d29922'
    });
  }

  const data = {
    labels,
    datasets,
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        angleLines: {
          color: 'rgba(48, 54, 61, 0.8)'
        },
        grid: {
          color: 'rgba(48, 54, 61, 0.8)'
        },
        pointLabels: {
          color: '#8b949e',
          font: {
            size: 11,
            family: "'Inter', sans-serif"
          }
        },
        ticks: {
          display: false
        },
        min: 0,
        max: 10
      }
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          color: '#8b949e',
          padding: 20,
          font: {
            family: "'Inter', sans-serif"
          }
        }
      },
      tooltip: {
        backgroundColor: '#161B22',
        titleFont: { family: "'Inter', sans-serif" },
        bodyFont: { family: "'Inter', sans-serif" },
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        callbacks: {
          label: (context) => {
            return `${context.dataset.label}: ${context.raw}/10`;
          }
        }
      }
    }
  };

  return (
    <div style={{ height: '420px', width: '100%' }}>
      <Radar data={data} options={options} />
    </div>
  );
}
