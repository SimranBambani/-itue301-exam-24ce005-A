import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

function LoginPage() {
  const { customer, token, role, login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Public parcel tracker state
  const [trackInput, setTrackInput] = useState('');
  const [trackResult, setTrackResult] = useState(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, phone };

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: payload,
      });

      login({ customer: data.customer, token: data.token });
      navigate(data.customer.role === 'agent' ? '/agent' : '/book');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemoUser = (demoEmail) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('Password123');
    setError('');
  };

  const handleTrackParcel = async (e) => {
    e.preventDefault();
    if (!trackInput.trim()) return;
    setTrackError('');
    setTrackResult(null);
    setTrackLoading(true);
    try {
      const res = await apiRequest(`/parcels/track/${encodeURIComponent(trackInput.trim())}`);
      setTrackResult({ ...res.data, cacheStatus: res.cacheStatus, lookupMs: res.lookupMs });
    } catch (err) {
      setTrackError(err.message);
    } finally {
      setTrackLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">SwiftParcel Courier Platform</h1>
          <p className="page-subtitle">
            Book parcels online, calculate instant rates, and track live delivery status.
          </p>
        </div>
      </div>

      <div className="auth-layout">
        <div className="card">
          {token && customer ? (
            <div>
              <h2 style={{ marginBottom: '0.5rem' }}>Welcome back, {customer.name}</h2>
              <p style={{ color: '#475569', marginBottom: '1.25rem' }}>
                Signed in as <strong>{customer.email}</strong> ({role}).
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link to="/book" className="btn btn-primary">
                  Book a Parcel
                </Link>
                <Link to="/my-parcels" className="btn btn-secondary">
                  View My Parcels
                </Link>
                {role === 'agent' && (
                  <Link to="/agent" className="btn btn-primary">
                    Open Agent Panel
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                >
                  Login
                </button>
                <button
                  type="button"
                  className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                >
                  Register Customer
                </button>
              </div>

              {error && <div className="alert alert-error">{error}</div>}

              <form onSubmit={handleSubmit} className="form-grid">
                {mode === 'register' && (
                  <>
                    <div className="form-group">
                      <label className="form-label" htmlFor="name">
                        Full Name
                      </label>
                      <input
                        id="name"
                        className="form-control"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Patel"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="phone">
                        Mobile Number (10 digits)
                      </label>
                      <input
                        id="phone"
                        className="form-control"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="9876543210"
                        required
                      />
                    </div>
                  </>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="email">
                    Email Address
                  </label>
                  <input
                    id="email"
                    className="form-control"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@swiftparcel.in"
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="password">
                    Password
                  </label>
                  <input
                    id="password"
                    className="form-control"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>

              <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>
                  Quick Demo Accounts (Password: Password123)
                </div>
                <div className="demo-btn-grid">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => fillDemoUser('customer@swiftparcel.in')}
                  >
                    Fill Customer (customer@swiftparcel.in)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => fillDemoUser('agent@swiftparcel.in')}
                  >
                    Fill Delivery Agent (agent@swiftparcel.in)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => fillDemoUser('admin@swiftparcel.in')}
                  >
                    Fill Admin (admin@swiftparcel.in)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>Quick Parcel Tracker</h2>
          <p style={{ fontSize: '0.88rem', color: '#475569', marginBottom: '1rem' }}>
            Enter a tracking ID (e.g. <code>SP-100001-AX91</code>) for cached live lookup.
          </p>

          <form onSubmit={handleTrackParcel} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              className="form-control"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="SP-100001-AX91"
            />
            <button type="submit" className="btn btn-primary" disabled={trackLoading}>
              {trackLoading ? 'Checking...' : 'Track'}
            </button>
          </form>

          {trackError && (
            <div className="alert alert-error" style={{ marginTop: '1rem', marginBottom: 0 }}>
              {trackError}
            </div>
          )}

          {trackResult && (
            <div
              style={{
                marginTop: '1rem',
                padding: '1rem',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong>{trackResult.trackingId}</strong>
                <span className="metric-pill">
                  Cache: {trackResult.cacheStatus} ({trackResult.lookupMs} ms)
                </span>
              </div>
              <div style={{ fontSize: '0.9rem', color: '#334155', display: 'grid', gap: '0.25rem' }}>
                <div>Status: <strong style={{ textTransform: 'uppercase' }}>{trackResult.status}</strong></div>
                <div>Origin Hub: {trackResult.originHubId?.name || 'N/A'}</div>
                <div>Destination: {trackResult.destinationCity}</div>
                <div>
                  Weight & Service: {trackResult.weightKg} kg ({trackResult.serviceType}) — ₹{trackResult.charge}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
