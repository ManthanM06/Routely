import { useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Coffee } from 'lucide-react';

export default function About() {
  const [autoBase, setAutoBase] = useState(26);
  const [autoPerKm, setAutoPerKm] = useState(18.66);
  const [cabBase, setCabBase] = useState(45);
  const [cabPerKm, setCabPerKm] = useState(10);

  return (
    <div className="about-page">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1>
          About <span>TranzMetMMR</span>
        </h1>
      </motion.div>

      <motion.div
        className="about-section"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.5 }}
      >
        <h2>Project Overview</h2>
        <div className="about-card">
          <p>
            TranzMetMMR is a multi-modal transit routing engine for the Mumbai Metropolitan Region.
            It combines an in-memory graph representation of the MMR suburban rail network with
            real-time street routing to compute optimal journeys across train, auto-rickshaw, cab,
            and walking segments.
          </p>
          <p style={{ marginTop: 12 }}>
            The system uses a multi-criteria Dijkstra algorithm that tracks train IDs, line
            transitions, and fast/slow halt validations to produce realistic, end-to-end travel
            plans with accurate fare estimates.
          </p>
        </div>
      </motion.div>

      <motion.div
        className="about-section"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
      >
        <h2>Fare Parameter Tuning</h2>
        <div className="about-card">
          <div className="param-slider-group">
            <div className="param-slider-header">
              <span className="param-slider-label">Auto-Rickshaw Base Fare</span>
              <span className="param-slider-value">₹{autoBase}</span>
            </div>
            <input
              type="range"
              className="param-slider"
              min="15"
              max="40"
              step="1"
              value={autoBase}
              onChange={(e) => setAutoBase(Number(e.target.value))}
            />
          </div>

          <div className="param-slider-group">
            <div className="param-slider-header">
              <span className="param-slider-label">Auto-Rickshaw Rate (₹/km)</span>
              <span className="param-slider-value">₹{autoPerKm.toFixed(2)}</span>
            </div>
            <input
              type="range"
              className="param-slider"
              min="10"
              max="30"
              step="0.5"
              value={autoPerKm}
              onChange={(e) => setAutoPerKm(Number(e.target.value))}
            />
          </div>

          <div className="param-slider-group">
            <div className="param-slider-header">
              <span className="param-slider-label">Cab Base Fare</span>
              <span className="param-slider-value">₹{cabBase}</span>
            </div>
            <input
              type="range"
              className="param-slider"
              min="30"
              max="80"
              step="5"
              value={cabBase}
              onChange={(e) => setCabBase(Number(e.target.value))}
            />
          </div>

          <div className="param-slider-group">
            <div className="param-slider-header">
              <span className="param-slider-label">Cab Rate (₹/km)</span>
              <span className="param-slider-value">₹{cabPerKm}</span>
            </div>
            <input
              type="range"
              className="param-slider"
              min="5"
              max="20"
              step="1"
              value={cabPerKm}
              onChange={(e) => setCabPerKm(Number(e.target.value))}
            />
          </div>
        </div>
      </motion.div>

      <motion.div
        className="about-section"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
      >
        <h2>Credits</h2>
        <div className="about-card">
          <p>
            Built with <Heart size={13} style={{ color: '#e74c3c', verticalAlign: 'middle' }} /> using
            React, Leaflet, Framer Motion, Express.js, and a custom Dijkstra implementation
            for the Mumbai suburban rail graph.
          </p>
          <p style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Coffee size={14} style={{ color: 'var(--text-muted)' }} />
            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              Map tiles by CARTO · Station data from Indian Railways
            </span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
