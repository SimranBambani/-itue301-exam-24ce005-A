const mongoose = require('mongoose');

const parcelSchema = new mongoose.Schema(
  {
    trackingId: {
      type: String,
      required: [true, 'Tracking ID is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [/^SP-[A-Z0-9-]+$/, 'Tracking ID must follow format SP-XXXX'],
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer ID is required'],
    },
    originHubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Origin hub ID is required'],
    },
    destinationCity: {
      type: String,
      required: [true, 'Destination city is required'],
      trim: true,
      minlength: [2, 'Destination city must be at least 2 characters'],
      maxlength: [80, 'Destination city cannot exceed 80 characters'],
    },
    weightKg: {
      type: Number,
      required: [true, 'Weight is required'],
      min: [0.1, 'Weight must be at least 0.1 kg'],
      max: [500, 'Weight cannot exceed 500 kg'],
    },
    serviceType: {
      type: String,
      required: [true, 'Service type is required'],
      enum: {
        values: ['standard', 'express'],
        message: 'Service type must be standard or express',
      },
    },
    charge: {
      type: Number,
      required: [true, 'Charge is required'],
      min: [50, 'Minimum charge is ₹50'],
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: ['booked', 'in-transit', 'out-for-delivery', 'delivered', 'cancelled'],
        message: 'Invalid parcel status',
      },
      default: 'booked',
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

/**
 * Charge rule: ₹50 + ₹20 × weightKg; multiply by 1.5 for express; round to nearest rupee.
 */
parcelSchema.statics.calculateCharge = function calculateCharge(weightKg, serviceType) {
  const base = 50 + 20 * Number(weightKg);
  const multiplier = serviceType === 'express' ? 1.5 : 1;
  return Math.round(base * multiplier);
};

module.exports = mongoose.model('Parcel', parcelSchema, 'Parcel');
