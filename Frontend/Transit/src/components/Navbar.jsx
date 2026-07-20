import { NavLink } from 'react-router-dom';
import { Train, Map, Layers, Info } from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="navbar">
      <NavLink to="/" className="navbar-brand">
        <span className="brand-dot" />
        TranzMetMMR
      </NavLink>

      <div className="navbar-links">
        <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <Train size={15} />
          Home
        </NavLink>
        <NavLink to="/explore" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <Map size={15} />
          Explore
        </NavLink>
        <NavLink to="/lines" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <Layers size={15} />
          Lines
        </NavLink>
        <NavLink to="/about" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          <Info size={15} />
          About
        </NavLink>
      </div>
    </nav>
  );
}
