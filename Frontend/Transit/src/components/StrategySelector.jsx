import { motion } from 'framer-motion';
import { Zap, IndianRupee, Armchair, Footprints } from 'lucide-react';

const strategies = [
  { id: 'Fastest', label: 'Fastest', desc: 'Minimum travel time', icon: Zap, color: 'var(--strategy-fastest)' },
  { id: 'Cheapest', label: 'Cheapest', desc: 'Lowest total fare', icon: IndianRupee, color: 'var(--strategy-cheapest)' },
  { id: 'Comfort', label: 'Comfort', desc: 'Fewer transfers', icon: Armchair, color: 'var(--strategy-comfort)' },
  { id: 'MinWalking', label: 'Min Walk', desc: 'Least walking', icon: Footprints, color: 'var(--strategy-minwalk)' },
];

export default function StrategySelector({ selected, onChange }) {
  return (
    <div className="strategy-selector">
      <div className="strategy-selector-label">Strategy Profile</div>
      <div className="strategy-grid">
        {strategies.map((s) => {
          const Icon = s.icon;
          const isActive = selected === s.id;
          return (
            <motion.div
              key={s.id}
              className={`strategy-card ${isActive ? 'active' : ''}`}
              onClick={() => onChange(s.id)}
              whileTap={{ scale: 0.97 }}
            >
              {isActive && (
                <motion.div
                  className="strategy-glow"
                  layoutId="strategy-glow"
                  style={{
                    inset: -1,
                    borderColor: s.color,
                    boxShadow: `0 0 20px ${s.color}30`,
                  }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon size={14} style={{ color: isActive ? s.color : 'var(--text-muted)' }} />
                <span className="strategy-card-name">{s.label}</span>
              </div>
              <span className="strategy-card-desc">{s.desc}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
