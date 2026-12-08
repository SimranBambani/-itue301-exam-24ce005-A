const STATUS_COLOR_MAP = {
  booked: {
    background: '#dbeafe',
    color: '#1d4ed8',
    border: '#93c5fd',
    label: 'Booked',
  },
  'in-transit': {
    background: '#ffedd5',
    color: '#c2410c',
    border: '#fdba74',
    label: 'In Transit',
  },
  'out-for-delivery': {
    background: '#f3e8ff',
    color: '#7e22ce',
    border: '#d8b4fe',
    label: 'Out for Delivery',
  },
  delivered: {
    background: '#dcfce7',
    color: '#15803d',
    border: '#86efac',
    label: 'Delivered',
  },
  cancelled: {
    background: '#f1f5f9',
    color: '#475569',
    border: '#cbd5e1',
    label: 'Cancelled',
  },
};

function ParcelCard({
  trackingId,
  destinationCity,
  weightKg,
  serviceType,
  status,
  charge,
  onCancel,
}) {
  const badgeStyle = STATUS_COLOR_MAP[status] || {
    background: '#f1f5f9',
    color: '#334155',
    border: '#cbd5e1',
    label: status,
  };

  return (
    <article className="parcel-card" data-testid={`parcel-card-${trackingId}`}>
      <div className="parcel-card-header">
        <span className="tracking-id">{trackingId}</span>
        <div className="badge-group">
          {serviceType === 'express' && <span className="express-tag">EXPRESS</span>}
          <span
            className="status-pill"
            style={{
              backgroundColor: badgeStyle.background,
              color: badgeStyle.color,
              border: `1px solid ${badgeStyle.border}`,
            }}
          >
            {badgeStyle.label}
          </span>
        </div>
      </div>

      <div className="parcel-meta">
        <div>
          <div className="meta-label">Destination City</div>
          <div className="meta-value">{destinationCity}</div>
        </div>
        <div>
          <div className="meta-label">Weight</div>
          <div className="meta-value">{weightKg} kg</div>
        </div>
        <div>
          <div className="meta-label">Service Type</div>
          <div className="meta-value" style={{ textTransform: 'capitalize' }}>
            {serviceType}
          </div>
        </div>
        <div>
          <div className="meta-label">Charge</div>
          <div className="meta-value">₹{charge}</div>
        </div>
      </div>

      <div className="parcel-card-footer">
        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
          Status: <strong>{status}</strong>
        </span>
        {status === 'booked' && typeof onCancel === 'function' && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onCancel(trackingId)}
          >
            Cancel
          </button>
        )}
      </div>
    </article>
  );
}

export default ParcelCard;
