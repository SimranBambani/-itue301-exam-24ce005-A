import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function NavBar() {
  const { customer, token, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const isActive = (path) => (location.pathname === path ? 'nav-link active' : 'nav-link');

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-badge">SP</span>
          <span>SwiftParcel</span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <Link to="/" className={isActive('/')}>
            {token ? 'Home / Account' : 'Login'}
          </Link>
          {token && (
            <>
              <Link to="/book" className={isActive('/book')}>
                Book Parcel
              </Link>
              <Link to="/my-parcels" className={isActive('/my-parcels')}>
                My Parcels
              </Link>
            </>
          )}
          {token && role === 'agent' && (
            <Link to="/agent" className={isActive('/agent')}>
              Agent Panel
            </Link>
          )}
        </nav>

        {token && customer && (
          <div className="nav-user">
            <span style={{ fontSize: '0.88rem', color: '#e2e8f0' }}>{customer.name}</span>
            <span className="role-chip">{role}</span>
            <button type="button" className="btn btn-outline" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export default NavBar;
