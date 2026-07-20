import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Zap, Route, IndianRupee } from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.12, duration: 0.6, ease: [0.4, 0, 0.2, 1] },
  }),
};

const features = [
  {
    icon: Route,
    title: 'Multi-Modal Routing',
    desc: 'Seamlessly combine local trains, auto-rickshaws, cabs, and walking into one optimal journey.',
  },
  {
    icon: Zap,
    title: 'Strategy Profiles',
    desc: 'Choose Fastest, Cheapest, Comfort, or Minimum Walking to match your priorities.',
  },
  {
    icon: IndianRupee,
    title: 'Real-World Fares',
    desc: 'Accurate Mumbai auto-meter math, shared auto pricing, and dynamic cab fare estimates.',
  },
];

export default function Home() {
  const navigate = useNavigate();

  return (
    <div className="home-page">
      <motion.div
        className="home-hero"
        initial="hidden"
        animate="visible"
      >
        <motion.div className="home-hero-label" custom={0} variants={fadeUp}>
          <MapPin size={12} />
          Mumbai Metropolitan Region
        </motion.div>

        <motion.h1 custom={1} variants={fadeUp}>
          The Intelligent Pulse of <span>Mumbai Transit</span>
        </motion.h1>

        <motion.p custom={2} variants={fadeUp}>
          Navigate the sprawling Mumbai rail network with precision. Real-time multi-modal
          route planning across Central, Western, Harbour, and Trans-Harbour lines.
        </motion.p>

        <motion.div className="home-cta-group" custom={3} variants={fadeUp}>
          <button className="btn-primary" onClick={() => navigate('/explore')}>
            Open Explorer
            <ArrowRight size={16} />
          </button>
          <button className="btn-secondary" onClick={() => navigate('/lines')}>
            View Lines
          </button>
        </motion.div>
      </motion.div>

      <motion.div
        className="home-features"
        initial="hidden"
        animate="visible"
      >
        {features.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div key={i} className="feature-card" custom={i + 4} variants={fadeUp}>
              <div className="feature-card-icon">
                <Icon size={20} />
              </div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
