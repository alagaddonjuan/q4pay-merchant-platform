const express = require('express');
const router = express.Router();
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');

// Fetches all customers for the logged-in merchant
router.get('/', protect, async (req, res) => {
    try {
        // Now also selecting the unique ID for each customer
        const [customers] = await dbPool.query(
            'SELECT id, customer_email, customer_name, last_transaction_date FROM customers WHERE merchant_user_id = ? ORDER BY last_transaction_date DESC',
            [req.user.userID]
        );
        res.json(customers);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// Fetches details for a single customer BY THEIR ID
router.get('/details/:id', protect, async (req, res) => {
    try {
        const customerId = req.params.id;

        const [customers] = await dbPool.query('SELECT * FROM customers WHERE id = ? AND merchant_user_id = ?', [customerId, req.user.userID]);
        if (customers.length === 0) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        // Fetch transactions using the direct customer_id link
        const [transactions] = await dbPool.query(
            'SELECT * FROM transactions WHERE customer_id = ? ORDER BY transaction_date DESC',
            [customerId]
        );

        res.json({
            customer: customers[0],
            transactions: transactions
        });
    } catch (error) {
        console.error("Error fetching customer details:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;