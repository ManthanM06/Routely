import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';

const API_BASE = 'http://localhost:3000';

const lineData = [
  {
    id: 'Central',
    name: 'Central Line',
    zone: 'Central Railway',
    color: 'var(--line-central)',
    terminus: 'CSMT ↔ Kasara / Karjat / Khopoli',
    established: 1853,
  },
  {
    id: 'Western',
    name: 'Western Line',
    zone: 'Western Railway',
    color: 'var(--line-western)',
    terminus: 'Churchgate ↔ Dahanu Road',
    established: 1867,
  },
  {
    id: 'Harbour',
    name: 'Harbour Line',
    zone: 'Central Railway',
    color: 'var(--line-harbour)',
    terminus: 'CSMT ↔ Panvel',
    established: 1925,
  },
  {
    id: 'Trans-Harbour',
    name: 'Trans-Harbour Line',
    zone: 'Central Railway',
    color: 'var(--line-trans-harbour)',
    terminus: 'Thane ↔ Panvel',
    established: 2004,
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.5, ease: [0.4, 0, 0.2, 1] },
  }),
};

export default function Lines() {
  const [stations, setStations] = useState({});

  useEffect(() => {
    fetch(`${API_BASE}/api/stations`)
      .then((res) => res.json())
      .then(setStations)
      .catch(() => {});
  }, []);

  // Count stations per line
  const stationCounts = {};
  const fastCounts = {};
  Object.values(stations).forEach((st) => {
    for (const line of st.lines ?? [st.line]) {
      stationCounts[line] = (stationCounts[line] || 0) + 1;
      if (st.fast_train_stops === 'yes') fastCounts[line] = (fastCounts[line] || 0) + 1;
    }
  });

  return (
    <div className="lines-page">
      <motion.div
        className="lines-page-header"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1>
          MMR <span>Lifelines</span>
        </h1>
        <p>The arterial rail corridors powering Mumbai's daily pulse.</p>
      </motion.div>

      <div className="lines-grid">
        {lineData.map((line, i) => (
          <motion.div
            key={line.id}
            className="line-card glass-panel"
            custom={i}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
          >
            <div className="line-card-top">
              <div className="line-color-bar" style={{ background: line.color }} />
              <div>
                <div className="line-card-title">{line.name}</div>
                <div className="line-card-zone">{line.zone} · {line.terminus}</div>
              </div>
            </div>

            <div className="line-card-stats">
              <div className="line-stat">
                <div className="line-stat-value">{stationCounts[line.id] || '—'}</div>
                <div className="line-stat-label">Stations</div>
              </div>
              <div className="line-stat">
                <div className="line-stat-value">{fastCounts[line.id] ?? 0}</div>
                <div className="line-stat-label">Fast Halts</div>
              </div>
              <div className="line-stat">
                <div className="line-stat-value">{line.established}</div>
                <div className="line-stat-label">Since</div>
              </div>
            </div>

            <div className="line-card-status operational">
              <Activity size={12} />
              Operational
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
