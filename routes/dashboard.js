const express = require('express');
const router = express.Router();
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');

// Path: GET /api/dashboard/summary
// Fetches all summary data for the dashboard overview
router.get('/summary', protect, async (req, res) => {
    try {
        const [users] = await dbPool.query('SELECT first_name, virtual_account_number, business_name, is_approved FROM merchants WHERE id = ?', [req.user.id]);
        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        const user = users[0];

        const [transactionCountResult] = await dbPool.query("SELECT COUNT(*) as transactionCount FROM transactions WHERE user_id = ?", [req.user.userID]);
        const transactionCount = transactionCountResult[0].transactionCount;

        // 1. Get the total balance of all successful transactions
        const [settlementResult] = await dbPool.query("SELECT SUM(merchant_settlement) as totalBalance FROM transactions WHERE user_id = ? AND status = 'successful'", [req.user.userID]);
        const totalBalance = settlementResult[0].totalBalance || 0;

        // 2. Get the total amount of pending payouts
        const [pendingResult] = await dbPool.query("SELECT SUM(amount) as pendingPayout FROM payout_requests WHERE user_id = ? AND status = 'pending'", [req.user.userID]);
        const pendingPayout = pendingResult[0].pendingPayout || 0;

        // 3. Get the total amount of completed payouts
        const [paidResult] = await dbPool.query("SELECT SUM(amount) as totalPaid FROM payout_requests WHERE user_id = ? AND status = 'paid'", [req.user.userID]);
        const totalPayouts = paidResult[0].totalPaid || 0;
        
        // 4. Calculate the available balance
        const availableBalance = totalBalance - pendingPayout - totalPayouts;

        res.json({
            firstName: user.first_name,
            virtualAccountNumber: user.virtual_account_number,
            isProfileComplete: !!user.business_name,
            isApproved: user.is_approved,
            transactionCount: transactionCount,
            currentBalance: availableBalance, // This is now the "Available for Payout" balance
            pendingPayout: pendingPayout,
            totalPayouts: totalPayouts
        });

    } catch (error) {
        console.error("Dashboard data error:", error);
        res.status(500).json({ message: "Server error" });
    }
});


// Path: GET /api/dashboard/transactions
// Fetches all transactions for the logged-in user
router.get('/transactions', protect, async (req, res) => {
    try {
        const [transactions] = await dbPool.query(
            'SELECT transaction_reference, amount, status, transaction_date FROM transactions WHERE user_id = ? ORDER BY transaction_date DESC',
            [req.user.userID]
        );
        res.json(transactions);
    } catch (error) {
        console.error("Error fetching transactions:", error);
        res.status(500).json({ message: "Server error" });
    }
});

module.exports = router;