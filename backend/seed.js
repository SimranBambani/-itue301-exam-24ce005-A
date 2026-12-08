require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('./models/Customer');
const Hub = require('./models/Hub');
const Parcel = require('./models/Parcel');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/swiftparcel';

async function seedData() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  await Promise.all([
    Customer.deleteMany({}),
    Hub.deleteMany({}),
    Parcel.deleteMany({}),
  ]);

  const users = await Customer.create([
    {
      name: 'Aarav Patel',
      email: 'customer@swiftparcel.in',
      password: 'Password123',
      phone: '9876543210',
      role: 'customer',
    },
    {
      name: 'Riya Sharma',
      email: 'agent@swiftparcel.in',
      password: 'Password123',
      phone: '9876543211',
      role: 'agent',
    },
    {
      name: 'Vikram Mehta',
      email: 'admin@swiftparcel.in',
      password: 'Password123',
      phone: '9876543212',
      role: 'admin',
    },
  ]);

  const [customer, agent] = users;

  const hubs = await Hub.create([
    { name: 'Ahmedabad Central Hub', city: 'Ahmedabad', pincode: '380001', isOperational: true },
    { name: 'Vadodara Express Hub', city: 'Vadodara', pincode: '390001', isOperational: true },
    { name: 'Surat Textile Hub', city: 'Surat', pincode: '395003', isOperational: true },
    { name: 'Rajkot Regional Hub', city: 'Rajkot', pincode: '360001', isOperational: true },
    { name: 'Anand University Hub', city: 'Anand', pincode: '388001', isOperational: true },
    { name: 'Bhavnagar Maintenance Hub', city: 'Bhavnagar', pincode: '364001', isOperational: false },
  ]);

  await Parcel.create([
    {
      trackingId: 'SP-100001-AX91',
      customerId: customer._id,
      originHubId: hubs[0]._id,
      destinationCity: 'Mumbai',
      weightKg: 2,
      serviceType: 'express',
      charge: Parcel.calculateCharge(2, 'express'),
      status: 'booked',
      lastUpdatedBy: customer._id,
    },
    {
      trackingId: 'SP-100002-BK42',
      customerId: customer._id,
      originHubId: hubs[1]._id,
      destinationCity: 'Pune',
      weightKg: 3.5,
      serviceType: 'standard',
      charge: Parcel.calculateCharge(3.5, 'standard'),
      status: 'in-transit',
      lastUpdatedBy: agent._id,
    },
    {
      trackingId: 'SP-100003-CT19',
      customerId: customer._id,
      originHubId: hubs[2]._id,
      destinationCity: 'Jaipur',
      weightKg: 1.5,
      serviceType: 'express',
      charge: Parcel.calculateCharge(1.5, 'express'),
      status: 'out-for-delivery',
      lastUpdatedBy: agent._id,
    },
    {
      trackingId: 'SP-100004-DL77',
      customerId: customer._id,
      originHubId: hubs[4]._id,
      destinationCity: 'Bengaluru',
      weightKg: 5,
      serviceType: 'standard',
      charge: Parcel.calculateCharge(5, 'standard'),
      status: 'delivered',
      lastUpdatedBy: agent._id,
    },
    {
      trackingId: 'SP-100005-CN08',
      customerId: customer._id,
      originHubId: hubs[3]._id,
      destinationCity: 'Delhi',
      weightKg: 1,
      serviceType: 'standard',
      charge: Parcel.calculateCharge(1, 'standard'),
      status: 'cancelled',
      lastUpdatedBy: customer._id,
    },
  ]);

  console.log('Seeded 3 users (customer, agent, admin), 6 hubs, and 5 parcels.');
  await mongoose.disconnect();
}

seedData().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
