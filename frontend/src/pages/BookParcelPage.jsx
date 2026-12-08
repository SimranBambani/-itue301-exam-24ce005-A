import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

function BookParcelPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [hubs, setHubs] = useState([]);
  const [hubsLoading, setHubsLoading] = useState(true);
  const [hubsCacheMeta, setHubsCacheMeta] = useState(null);

  const [originHubId, setOriginHubId] = useState('');
  const [destinationCity, setDestinationCity] = useState('');
  const [weightKg, setWeightKg] = useState('2');
  const [serviceType, setServiceType] = useState('standard');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookedParcel, setBookedParcel] = useState(null);

  // Derived directly during render (not stored in separate useState)
  const parsedWeight = parseFloat(weightKg);
  const estimatedCharge =
    !Number.isNaN(parsedWeight) && parsedWeight > 0
      ? Math.round((50 + 20 * parsedWeight) * (serviceType === 'express' ? 1.5 : 1))
      : 0;

  useEffect(() => {
    let active = true;
    async function loadHubs() {
      setHubsLoading(true);
      try {
        const res = await apiRequest('/hubs?operational=true');
        if (!active) return;
        setHubs(res.data || []);
        setHubsCacheMeta({ status: res.cacheStatus, lookupMs: res.lookupMs });
        if (res.data?.length > 0) {
          setOriginHubId(res.data[0]._id);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setHubsLoading(false);
      }
    }
    loadHubs();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBookedParcel(null);

    if (!originHubId) {
      setError('Please select an origin hub.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/parcels', {
        method: 'POST',
        token,
        body: {
          originHubId,
          destinationCity,
          weightKg: Number(weightKg),
          serviceType,
        },
      });
      setBookedParcel(res.data);
      setDestinationCity('');
      setWeightKg('1');
      setServiceType('standard');
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Book a Parcel</h1>
          <p className="page-subtitle">
            Schedule a pickup from an operational SwiftParcel hub with instant pricing.
          </p>
        </div>
        {hubsCacheMeta && (
          <span className="metric-pill">
            Hubs Cache: {hubsCacheMeta.status} ({hubsCacheMeta.lookupMs} ms)
          </span>
        )}
      </div>

      <div className="card">
        {error && <div className="alert alert-error">{error}</div>}

        {bookedParcel && (
          <div className="alert alert-success">
            Parcel booked successfully! Tracking ID: <strong>{bookedParcel.trackingId}</strong> —
            Final Charge: <strong>₹{bookedParcel.charge}</strong>.{' '}
            <Link to="/my-parcels" style={{ textDecoration: 'underline', fontWeight: 700 }}>
              View in My Parcels
            </Link>
          </div>
        )}

        {hubsLoading ? (
          <div className="loading-box">
            <span className="spinner" />
            <span>Loading operational hubs...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="originHub">
                Origin Hub
              </label>
              <select
                id="originHub"
                className="form-control"
                value={originHubId}
                onChange={(e) => setOriginHubId(e.target.value)}
                required
              >
                {hubs.map((hub) => (
                  <option key={hub._id} value={hub._id}>
                    {hub.name} — {hub.city} ({hub.pincode})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="destinationCity">
                Destination City
              </label>
              <input
                id="destinationCity"
                className="form-control"
                type="text"
                value={destinationCity}
                onChange={(e) => setDestinationCity(e.target.value)}
                placeholder="e.g. Mumbai"
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="weightKg">
                  Weight (kg)
                </label>
                <input
                  id="weightKg"
                  className="form-control"
                  type="number"
                  min="0.1"
                  max="500"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="serviceType">
                  Service Type
                </label>
                <select
                  id="serviceType"
                  className="form-control"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                >
                  <option value="standard">Standard (1x)</option>
                  <option value="express">Express (1.5x)</option>
                </select>
              </div>
            </div>

            <div className="estimate-box">
              <div>
                <div style={{ fontWeight: 700, color: '#1e3a8a' }}>
                  Estimated charge: ₹{estimatedCharge}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#3b82f6' }}>
                  Formula: (₹50 + ₹20 × weight) × {serviceType === 'express' ? '1.5 (Express)' : '1 (Standard)'}
                </div>
              </div>
              <span className="estimate-amount">₹{estimatedCharge}</span>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Booking Parcel...' : 'Confirm Booking'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default BookParcelPage;
