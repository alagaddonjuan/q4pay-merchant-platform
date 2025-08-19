const express = require('express');
const cors = require('cors');
const morgan = require('morgan'); // 1. Import morgan
require('dotenv').config();

const app = express();

// Middleware
app.use(morgan('dev')); // 2. Use morgan middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Route Imports
const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const profileRoutes = require('./routes/profile');
const paymentRoutes = require('./routes/payments');
const payoutRoutes = require('./routes/payouts');
const adminRoutes = require('./routes/admin');
const customerRoutes = require('./routes/customers'); 


// Use Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/payouts', payoutRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/customers', customerRoutes); 


// --- Start the Server ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});