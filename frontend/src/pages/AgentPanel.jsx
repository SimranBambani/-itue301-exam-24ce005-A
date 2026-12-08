import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

const FLOW = ['booked', 'in-transit', 'out-for-delivery', 'delivered'];

function AgentPanel() {
  const { token } = useAuth();
  const [parcels, setParcels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [metrics, setMetrics] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const [parcelsRes, metricsRes] = await Promise.all([
        apiRequest(`/parcels?${params.toString()}`, { token }),
        apiRequest('/system/metrics', { token }),
      ]);
      setParcels(parcelsRes.data || []);
      setMetrics(metricsRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (parcel, newStatus) => {
    if (newStatus === parcel.status) return;
    setError('');
    setNotice('');
    setUpdatingId(parcel.trackingId);
    try {
      const res = await apiRequest(`/parcels/${encodeURIComponent(parcel.trackingId)}/status`, {
        method: 'PATCH',
        token,
        body: {
          status: newStatus,
          version: parcel.__v,
        },
      });
      setParcels((prev) =>
        prev.map((p) => (p.trackingId === parcel.trackingId ? res.data : p))
      );
      setNotice(`Updated ${parcel.trackingId} to "${newStatus}".`);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) {
        loadData();
      }
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Delivery Agent Panel</h1>
          <p className="page-subtitle">
            Lazy-loaded operations console with optimistic concurrency protection.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadData}>
          Refresh Queue
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            className="form-control"
            style={{ maxWidth: '280px' }}
            placeholder="Search tracking ID or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="form-control"
            style={{ maxWidth: '200px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="booked">Booked</option>
            <option value="in-transit">In Transit</option>
            <option value="out-for-delivery">Out for Delivery</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        {loading ? (
          <div className="loading-box">
            <span className="spinner" />
            <span>Loading parcel queue...</span>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking ID</th>
                  <th>Customer</th>
                  <th>Origin → Destination</th>
                  <th>Service</th>
                  <th>Charge</th>
                  <th>Status</th>
                  <th>Update Status</th>
                </tr>
              </thead>
              <tbody>
                {parcels.map((parcel) => {
                  const currentIndex = FLOW.indexOf(parcel.status);
                  const nextStatus =
                    currentIndex !== -1 && currentIndex < FLOW.length - 1
                      ? FLOW[currentIndex + 1]
                      : null;
                  return (
                    <tr key={parcel._id}>
                      <td className="tracking-id">{parcel.trackingId}</td>
                      <td>
                        <div>{parcel.customerId?.name || 'Customer'}</div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          {parcel.customerId?.phone}
                        </div>
                      </td>
                      <td>
                        {parcel.originHubId?.city || 'Hub'} → {parcel.destinationCity}
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>
                        {parcel.serviceType} ({parcel.weightKg} kg)
                      </td>
                      <td>₹{parcel.charge}</td>
                      <td>
                        <strong>{parcel.status}</strong> (v{parcel.__v})
                      </td>
                      <td>
                        {!nextStatus ? (
                          <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                            Finalized
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '0.38rem 0.75rem', fontSize: '0.82rem' }}
                            disabled={updatingId === parcel.trackingId}
                            onClick={() => handleStatusChange(parcel, nextStatus)}
                          >
                            {updatingId === parcel.trackingId
                              ? 'Updating...'
                              : `Move to ${nextStatus}`}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {metrics && (
        <div className="card">
          <h2 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>
            Live Cache & Async EventEmitter Telemetry
          </h2>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <span className="metric-pill">Cache Hits: {metrics.cacheStats?.hits ?? 0}</span>
            <span className="metric-pill">Cache Misses: {metrics.cacheStats?.misses ?? 0}</span>
            <span className="metric-pill">Cached Keys: {metrics.cacheKeys?.length ?? 0}</span>
          </div>
          {metrics.recentAsyncEvents?.length > 0 && (
            <div style={{ fontSize: '0.84rem', color: '#475569' }}>
              <strong>Recent Background Events:</strong>
              <ul style={{ marginTop: '0.4rem', paddingLeft: '1.2rem' }}>
                {metrics.recentAsyncEvents.slice(0, 5).map((ev, idx) => (
                  <li key={idx}>
                    <code>{ev.event}</code> — {ev.action} ({ev.backgroundDurationMs} ms async)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AgentPanel;
